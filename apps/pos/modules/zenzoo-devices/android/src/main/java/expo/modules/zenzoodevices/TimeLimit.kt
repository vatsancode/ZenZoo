package expo.modules.zenzoodevices

import java.io.IOException
import java.io.OutputStream
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** The printer took too long, and its connection was closed to get free of it. */
class StuckException(cause: Throwable) : IOException("The printer took too long", cause)

// Two threads, so one connection that is slow to close doesn't hold up another's limit.
private val timers = ScheduledThreadPoolExecutor(2) { task ->
  Thread(task, "zenzoo-printer-limit").apply { isDaemon = true }
}.apply { removeOnCancelPolicy = true }

/**
 * Runs `work`, and calls `close` if it isn't done within `limitMs`. Writing to a printer (and
 * connecting over Bluetooth) has no limit of its own; closing the connection from another thread is
 * what makes the stuck call fail.
 */
fun <T> withTimeLimit(limitMs: Long, close: () -> Unit, work: () -> T): T {
  val late = AtomicBoolean(false)
  val timer = timers.schedule({
    late.set(true)
    runCatching(close)
  }, limitMs, TimeUnit.MILLISECONDS)
  try {
    return work()
  } catch (error: IOException) {
    throw if (late.get()) StuckException(error) else error
  } finally {
    timer.cancel(false)
  }
}

private const val MAX_PIECE = 4096

/**
 * Sends bytes piece by piece, with the limit on each piece: a long receipt on a slow printer is fine
 * as long as it keeps moving. `sent[0]` counts what the printer has taken.
 */
fun sendInPieces(
  output: OutputStream,
  close: () -> Unit,
  bytes: ByteArray,
  chunkSize: Int,
  chunkDelayMs: Int,
  limitMs: Long,
  sent: IntArray,
) {
  val size = if (chunkSize > 0) chunkSize else MAX_PIECE
  var offset = 0
  while (offset < bytes.size) {
    val end = minOf(offset + size, bytes.size)
    withTimeLimit(limitMs, close) {
      output.write(bytes, offset, end - offset)
      output.flush()
    }
    sent[0] += end - offset
    offset = end
    if (offset < bytes.size && chunkDelayMs > 0) Thread.sleep(chunkDelayMs.toLong())
  }
}
