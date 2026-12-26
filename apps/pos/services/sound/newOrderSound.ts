import type { AudioPlayer } from "expo-audio";
import chime from "../../assets/new-order.wav";

/** The two-note chime a kitchen screen plays when an order arrives. Follows the media volume. */

/** The player reports its position this often, which nothing here reads. */
const REPORT_EVERY_MS = 60 * 60_000;

let player: Promise<AudioPlayer> | null = null;

async function load(): Promise<AudioPlayer> {
  // Imported here and not at the top: an app installed before expo-audio was added has no such part,
  // and an update sent to it would then fail to open instead of just staying quiet.
  const { createAudioPlayer } = await import("expo-audio");
  const { Asset } = await import("expo-asset");
  const asset = await Asset.fromModule(chime).downloadAsync();
  // This version of expo-audio finds a file on Android by its plain path only: neither the name of a
  // sound packed in the app nor a file:// address works there, and it fails without a word.
  const uri = (asset.localUri ?? asset.uri).replace(/^file:\/*/, "/");
  return createAudioPlayer({ uri }, REPORT_EVERY_MS);
}

/** Gets the sound ready, so that the first order isn't late. Tried again next time if it fails. */
export function prepareNewOrderSound(): Promise<AudioPlayer> {
  player ??= load().catch((error) => {
    player = null;
    throw error;
  });
  return player;
}

/** Plays it from the start, also while it is still playing. Never throws: the order is on screen. */
export async function playNewOrderSound(): Promise<void> {
  try {
    const ready = await prepareNewOrderSound();
    await ready.seekTo(0);
    ready.play();
  } catch (error) {
    console.warn("[kitchen] could not play the new order sound:", error);
  }
}
