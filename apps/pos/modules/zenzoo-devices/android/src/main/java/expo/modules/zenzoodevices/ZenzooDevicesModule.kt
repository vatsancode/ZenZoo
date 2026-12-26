package expo.modules.zenzoodevices

import android.Manifest
import android.app.PendingIntent
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbDeviceConnection
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.net.ConnectivityManager
import android.os.Build
import android.util.Base64
import androidx.core.content.ContextCompat
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.Socket
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** A failure the till can explain to the cashier. `code` tells the JavaScript side which one. */
class DeviceException(code: String, message: String, cause: Throwable? = null) :
  CodedException(code, message, cause)

/**
 * The till's link to receipt printers (docs/pos-app-build-and-devices.md): raw bytes to a network
 * printer on port 9100, a classic Bluetooth printer, or a USB printer. Connections are kept open
 * between receipts, so a receipt goes out without waiting to connect. Everything here only moves
 * bytes; what to print is built on the JavaScript side.
 *
 * Anything that waits for a device runs on `Dispatchers.IO`. Expo runs the plain functions of every
 * module on one shared thread, the one that also saves sales, so waiting there would stop the till.
 */
class ZenzooDevicesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw DeviceException("NO_CONTEXT", "The app isn't ready yet.")

  /** One open link per printer. All access to a link happens while holding the link itself. */
  private interface Link {
    val output: OutputStream
    val input: InputStream?
    fun close()
  }

  private class TcpLink(val socket: Socket) : Link {
    override val output: OutputStream = socket.getOutputStream()
    override val input: InputStream = socket.getInputStream()
    /** When the link was last used. A printer switched off at the plug never says goodbye. */
    var lastUsed: Long = System.currentTimeMillis()
    override fun close() = runCatching { socket.close() }.let { }

    /**
     * Whether the printer still holds this connection. Writing into a connection the printer has
     * dropped can "succeed" and lose the receipt, so a link idle too long is never reused, and a
     * closed one is noticed by a 1 ms read (-1 means the printer hung up).
     */
    fun usable(maxIdleMs: Long): Boolean {
      if (!socket.isConnected || socket.isClosed || socket.isInputShutdown || socket.isOutputShutdown) return false
      if (System.currentTimeMillis() - lastUsed > maxIdleMs) return false
      val before = socket.soTimeout
      return try {
        while (input.available() > 0) input.read()
        socket.soTimeout = 1
        input.read() != -1
      } catch (timeout: java.net.SocketTimeoutException) {
        true
      } catch (error: IOException) {
        false
      } finally {
        runCatching { socket.soTimeout = before }
      }
    }
  }

  private class BluetoothLink(val socket: BluetoothSocket) : Link {
    override val output: OutputStream = socket.outputStream
    override val input: InputStream = socket.inputStream
    override fun close() = runCatching { socket.close() }.let { }
  }

  private class UsbLink(
    val connection: UsbDeviceConnection,
    val iface: UsbInterface,
    val out: UsbEndpoint,
  ) : Link {
    override val output: OutputStream = object : OutputStream() {
      override fun write(b: Int) = write(byteArrayOf(b.toByte()), 0, 1)
      override fun write(b: ByteArray, off: Int, len: Int) {
        var sent = 0
        while (sent < len) {
          val size = minOf(out.maxPacketSize.coerceAtLeast(64) * 64, len - sent)
          val chunk = b.copyOfRange(off + sent, off + sent + size)
          val written = connection.bulkTransfer(out, chunk, size, 5000)
          if (written <= 0) throw IOException("USB write failed")
          sent += written
        }
      }
    }
    override val input: InputStream? = null
    override fun close() {
      runCatching { connection.releaseInterface(iface) }
      runCatching { connection.close() }
    }
  }

  private val links = ConcurrentHashMap<String, Link>()
  private val locks = ConcurrentHashMap<String, Any>()
  private fun lockFor(key: String): Any = locks.getOrPut(key) { Any() }

  /** A Wi-Fi link idle longer than this is opened afresh (it costs a few ms on a shop network). */
  private val TCP_MAX_IDLE_MS = 20_000L

  /** A printer that takes no data for this long is stuck. */
  private val STUCK_MS = 10_000L
  private val BLUETOOTH_CONNECT_MS = 10_000L

  private val sppUuid: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
  private val usbPermissionAction = "com.zenzoo.pos.USB_PERMISSION"

  override fun definition() = ModuleDefinition {
    Name("ZenzooDevices")

    /** Addresses on this tablet's network that answer on the printer port (usually 9100). */
    AsyncFunction("networkScan") Coroutine { port: Int, timeoutMs: Int ->
      withContext(Dispatchers.IO) { scanNetwork(port, timeoutMs.coerceIn(100, 3000)) }
    }

    /** Paired Bluetooth devices, as { id: address, name }. Printers must be paired in Android first. */
    AsyncFunction("bondedBluetooth") {
      val adapter = bluetoothAdapter()
      requireBluetoothPermission()
      adapter.bondedDevices.map { device ->
        mapOf("id" to device.address, "name" to (device.name ?: device.address))
      }
    }

    AsyncFunction("hasBluetoothPermission") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.S || granted(Manifest.permission.BLUETOOTH_CONNECT)
    }

    /** Asks for the Bluetooth permission (Android 12 and later); resolves with the answer. */
    AsyncFunction("requestBluetoothPermission") { promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        promise.resolve(true)
        return@AsyncFunction
      }
      val permissions = appContext.permissions
      if (permissions == null) {
        promise.resolve(granted(Manifest.permission.BLUETOOTH_CONNECT))
        return@AsyncFunction
      }
      permissions.askForPermissions(
        { result -> promise.resolve(result[Manifest.permission.BLUETOOTH_CONNECT]?.status?.name == "GRANTED") },
        Manifest.permission.BLUETOOTH_CONNECT,
      )
    }

    /** USB devices that look like printers, as { id: deviceName, name }. */
    AsyncFunction("usbDevices") {
      val manager = context.getSystemService(Context.USB_SERVICE) as UsbManager
      manager.deviceList.values.filter { printerInterface(it) != null }.map { device ->
        mapOf(
          "id" to device.deviceName,
          "name" to (device.productName ?: device.manufacturerName ?: "USB printer"),
        )
      }
    }

    /**
     * Sends bytes to a printer. `kind` is tcp, bluetooth or usb; `address` is the IP, the Bluetooth
     * address or the USB device name. Bluetooth is sent in chunks with a short pause, so slow
     * printers don't drop data. A broken kept-open link is reopened once and the send repeated.
     */
    AsyncFunction("send") Coroutine { kind: String, address: String, port: Int, data: String, chunkSize: Int, chunkDelayMs: Int, timeoutMs: Int ->
      withContext(Dispatchers.IO) { send(kind, address, port, data, chunkSize, chunkDelayMs, timeoutMs) }
    }

    /**
     * Asks an ESC/POS printer for its state. Resolves to null when it doesn't answer in time (many
     * printers don't support this, or USB has no way back), so the caller just prints.
     */
    AsyncFunction("status") Coroutine { kind: String, address: String, port: Int, timeoutMs: Int ->
      withContext(Dispatchers.IO) { status(kind, address, port, timeoutMs) }
    }

    /** Closes every kept-open link, e.g. when the printer is changed in Settings. */
    AsyncFunction("disconnectAll") Coroutine { ->
      withContext(Dispatchers.IO) {
        // Each waits for a receipt still printing, so none is cut off or sent twice.
        for (key in links.keys.toList()) synchronized(lockFor(key)) { drop(key) }
      }
    }

    OnDestroy {
      for (key in links.keys.toList()) drop(key)
    }
  }

  // --- printing --------------------------------------------------------------------------------

  private fun send(kind: String, address: String, port: Int, data: String, chunkSize: Int, chunkDelayMs: Int, timeoutMs: Int) {
    val bytes = Base64.decode(data, Base64.DEFAULT)
    val key = keyOf(kind, address, port)
    synchronized(lockFor(key)) {
      // Bytes the printer has taken. A link that breaks before taking any is reopened once and
      // the receipt sent again; one that breaks part-way is not, so half a receipt is never
      // followed by a second copy.
      val sent = IntArray(1)
      try {
        write(link(kind, address, port, timeoutMs), bytes, chunkSize, chunkDelayMs, sent)
      } catch (stuck: StuckException) {
        // It may have taken part of a piece, so this is never sent again by itself.
        drop(key)
        throw stopped(stuck)
      } catch (first: IOException) {
        drop(key)
        if (sent[0] > 0) {
          throw DeviceException("WRITE_FAILED", "The printer stopped part-way. Check it, then print again.", first)
        }
        try {
          write(link(kind, address, port, timeoutMs), bytes, chunkSize, chunkDelayMs, sent)
        } catch (second: IOException) {
          drop(key)
          throw stopped(second)
        }
      }
      (links[key] as? TcpLink)?.lastUsed = System.currentTimeMillis()
    }
  }

  private fun stopped(cause: IOException) =
    DeviceException("WRITE_FAILED", "The printer stopped answering while printing. Check it, then print again.", cause)

  private fun status(kind: String, address: String, port: Int, timeoutMs: Int): Map<String, Boolean>? {
    if (kind == "usb") return null
    val key = keyOf(kind, address, port)
    synchronized(lockFor(key)) {
      // Connecting over Bluetooth can take many seconds: not worth it only to ask.
      if (kind == "bluetooth" && links[key] == null) return null
      try {
        val link = link(kind, address, port, timeoutMs)
        val offline = ask(link, 2, timeoutMs) ?: return null
        val paper = ask(link, 4, timeoutMs)
        return mapOf(
          "coverOpen" to (offline and 0x04 != 0),
          "paperOut" to ((offline and 0x20 != 0) || (paper != null && paper and 0x60 != 0)),
          "paperLow" to (paper != null && paper and 0x0C != 0),
          "error" to (offline and 0x40 != 0),
        )
      } catch (error: IOException) {
        drop(key)
        return null
      }
    }
  }

  // --- links ---------------------------------------------------------------------------------

  private fun keyOf(kind: String, address: String, port: Int) = "$kind:$address:$port"

  private fun drop(key: String) {
    links.remove(key)?.close()
  }

  private fun link(kind: String, address: String, port: Int, timeoutMs: Int): Link {
    val key = keyOf(kind, address, port)
    links[key]?.let { existing ->
      if (existing !is TcpLink) return existing
      if (existing.usable(TCP_MAX_IDLE_MS)) {
        existing.lastUsed = System.currentTimeMillis()
        return existing
      }
      drop(key)
    }
    val opened = when (kind) {
      "tcp" -> openTcp(address, port, timeoutMs)
      "bluetooth" -> openBluetooth(address)
      "usb" -> openUsb(address)
      else -> throw DeviceException("BAD_KIND", "Unknown printer connection: $kind")
    }
    links[key] = opened
    return opened
  }

  private fun openTcp(host: String, port: Int, timeoutMs: Int): TcpLink {
    val socket = Socket()
    try {
      socket.tcpNoDelay = true
      socket.keepAlive = true
      socket.connect(InetSocketAddress(host, port), timeoutMs.coerceIn(500, 10000))
      socket.soTimeout = timeoutMs.coerceIn(500, 10000)
    } catch (error: IOException) {
      runCatching { socket.close() }
      throw DeviceException(
        "UNREACHABLE",
        "Couldn't reach the printer at $host. Check it is on and on the same Wi-Fi.",
        error,
      )
    }
    return TcpLink(socket)
  }

  private fun bluetoothAdapter() =
    (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter
      ?: throw DeviceException("NO_BLUETOOTH", "This tablet has no Bluetooth.")

  private fun granted(permission: String) =
    ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

  private fun requireBluetoothPermission() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !granted(Manifest.permission.BLUETOOTH_CONNECT)) {
      throw DeviceException("BLUETOOTH_PERMISSION", "Allow ZenZoo POS to use Bluetooth to reach the printer.")
    }
  }

  @Suppress("MissingPermission")
  private fun openBluetooth(address: String): Link {
    val adapter = bluetoothAdapter()
    requireBluetoothPermission()
    if (!adapter.isEnabled) throw DeviceException("BLUETOOTH_OFF", "Bluetooth is off. Turn it on to print.")
    val device = adapter.bondedDevices.firstOrNull { it.address == address }
      ?: throw DeviceException("NOT_PAIRED", "This printer isn't paired. Pair it in Android's Bluetooth settings.")
    runCatching { adapter.cancelDiscovery() }
    // The secure socket first; some cheap printers only accept the insecure one.
    val attempts = listOf<() -> BluetoothSocket>(
      { device.createRfcommSocketToServiceRecord(sppUuid) },
      { device.createInsecureRfcommSocketToServiceRecord(sppUuid) },
    )
    var last: IOException? = null
    for (make in attempts) {
      val socket = make()
      try {
        withTimeLimit(BLUETOOTH_CONNECT_MS, { socket.close() }) { socket.connect() }
        return BluetoothLink(socket)
      } catch (stuck: StuckException) {
        // It isn't there: the other kind of socket would only wait as long again.
        last = stuck
        break
      } catch (error: IOException) {
        last = error
        runCatching { socket.close() }
      }
    }
    throw DeviceException(
      "UNREACHABLE",
      "Couldn't connect to the Bluetooth printer. Check it is on and nearby.",
      last,
    )
  }

  /** The interface to print through: a printer-class one, or any with a bulk OUT endpoint. */
  private fun printerInterface(device: UsbDevice): Pair<UsbInterface, UsbEndpoint>? {
    var fallback: Pair<UsbInterface, UsbEndpoint>? = null
    for (i in 0 until device.interfaceCount) {
      val iface = device.getInterface(i)
      for (e in 0 until iface.endpointCount) {
        val endpoint = iface.getEndpoint(e)
        if (endpoint.type == UsbConstants.USB_ENDPOINT_XFER_BULK && endpoint.direction == UsbConstants.USB_DIR_OUT) {
          if (iface.interfaceClass == UsbConstants.USB_CLASS_PRINTER) return iface to endpoint
          if (fallback == null) fallback = iface to endpoint
        }
      }
    }
    return fallback
  }

  private fun openUsb(deviceName: String): Link {
    val manager = context.getSystemService(Context.USB_SERVICE) as UsbManager
    val device = manager.deviceList[deviceName]
      ?: throw DeviceException("USB_NOT_FOUND", "The USB printer isn't plugged in.")
    val (iface, out) = printerInterface(device)
      ?: throw DeviceException("USB_NOT_FOUND", "That USB device isn't a printer.")
    if (!manager.hasPermission(device) && !askUsbPermission(manager, device)) {
      throw DeviceException("USB_PERMISSION", "Allow ZenZoo POS to use the USB printer, then print again.")
    }
    val connection = manager.openDevice(device)
      ?: throw DeviceException("UNREACHABLE", "Couldn't open the USB printer.")
    if (!connection.claimInterface(iface, true)) {
      connection.close()
      throw DeviceException("UNREACHABLE", "The USB printer is busy.")
    }
    return UsbLink(connection, iface, out)
  }

  /** Shows Android's "allow USB device" prompt and waits for the answer (up to a minute). */
  private fun askUsbPermission(manager: UsbManager, device: UsbDevice): Boolean {
    val latch = CountDownLatch(1)
    var allowed = false
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context, intent: Intent) {
        allowed = intent.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false)
        latch.countDown()
      }
    }
    val filter = IntentFilter(usbPermissionAction)
    ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    try {
      val intent = Intent(usbPermissionAction).setPackage(context.packageName)
      val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
      manager.requestPermission(device, PendingIntent.getBroadcast(context, 0, intent, flags))
      latch.await(60, TimeUnit.SECONDS)
    } finally {
      runCatching { context.unregisterReceiver(receiver) }
    }
    return allowed
  }

  // --- moving bytes ----------------------------------------------------------------------------

  private fun write(link: Link, bytes: ByteArray, chunkSize: Int, chunkDelayMs: Int, sent: IntArray) =
    sendInPieces(link.output, link::close, bytes, chunkSize, chunkDelayMs, STUCK_MS, sent)

  /** DLE EOT n: one status byte back, or null if the printer doesn't answer in time. */
  private fun ask(link: Link, n: Int, timeoutMs: Int): Int? {
    val input = link.input ?: return null
    while (input.available() > 0) input.read()
    // Not timeoutMs: a slow printer may still be busy with the receipt, and closing would cut it off.
    withTimeLimit(STUCK_MS, link::close) {
      link.output.write(byteArrayOf(0x10, 0x04, n.toByte()))
      link.output.flush()
    }
    val until = System.currentTimeMillis() + timeoutMs.coerceIn(100, 2000)
    while (System.currentTimeMillis() < until) {
      if (input.available() > 0) {
        val value = input.read()
        // A real status byte always has bit 4 set and bit 7 clear.
        return if (value >= 0 && value and 0x90 == 0x10) value else null
      }
      Thread.sleep(10)
    }
    return null
  }

  // --- finding network printers ------------------------------------------------------------------

  private fun scanNetwork(port: Int, timeoutMs: Int): List<String> {
    val connectivity = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
    val properties = connectivity.getLinkProperties(connectivity.activeNetwork)
      ?: throw DeviceException("NO_NETWORK", "This tablet isn't on a network.")
    val own = properties.linkAddresses.firstOrNull { it.address is Inet4Address }
      ?: throw DeviceException("NO_NETWORK", "This tablet has no network address.")
    val ownBytes = own.address.address
    // Only the 254 neighbours of a /24, even on a larger network, so the scan stays quick.
    val base = "${ownBytes[0].toInt() and 0xff}.${ownBytes[1].toInt() and 0xff}.${ownBytes[2].toInt() and 0xff}"
    val ownLast = ownBytes[3].toInt() and 0xff
    val pool = Executors.newFixedThreadPool(64)
    try {
      val found = (1..254).filter { it != ownLast }.map { last ->
        pool.submit<String?> {
          val host = "$base.$last"
          Socket().use { socket ->
            try {
              socket.connect(InetSocketAddress(host, port), timeoutMs)
              host
            } catch (error: IOException) {
              null
            }
          }
        }
      }
      return found.mapNotNull { runCatching { it.get(timeoutMs + 2000L, TimeUnit.MILLISECONDS) }.getOrNull() }
    } finally {
      pool.shutdownNow()
    }
  }
}
