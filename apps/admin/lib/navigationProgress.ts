/**
 * Tiny shared "a page change is under way" signal. The top progress bar listens to it; link
 * clicks and `useNavigate` switch it on, and a new page opening (or a safety timeout) switches
 * it off. Plain module state, so it needs no provider.
 */
type Listener = (running: boolean) => void;

const listeners = new Set<Listener>();
let running = false;
let safetyTimer: ReturnType<typeof setTimeout> | undefined;

// If a page never arrives (offline, error), don't leave the bar crawling forever.
const GIVE_UP_AFTER_MS = 20_000;

function emit() {
  listeners.forEach((listener) => listener(running));
}

export function startProgress(): void {
  running = true;
  clearTimeout(safetyTimer);
  safetyTimer = setTimeout(finishProgress, GIVE_UP_AFTER_MS);
  emit();
}

export function finishProgress(): void {
  clearTimeout(safetyTimer);
  if (!running) return;
  running = false;
  emit();
}

export function subscribeProgress(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
