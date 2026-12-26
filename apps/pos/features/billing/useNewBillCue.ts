import { useToast } from "@zenzoo/ui-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { PULSE_MS } from "./usePulse";

const MESSAGE_MS = 2000;

/** Which bill's tab to pulse. `count` goes up with every tap, so the same tab can pulse again. */
export interface BillPulse {
  billId: string;
  count: number;
}

/**
 * Answers a tap on "New bill" that opened no new one: the empty bill's tab pulses, then a message
 * says why. The message waits because it covers the tabs, and more taps don't pile up more of them.
 */
export function useNewBillCue() {
  const toast = useToast();
  const [pulse, setPulse] = useState<BillPulse | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const quietUntil = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cue = useCallback(
    (billId: string, message: string) => {
      setPulse((last) => ({ billId, count: (last?.count ?? 0) + 1 }));
      const now = Date.now();
      if (now < quietUntil.current) return;
      quietUntil.current = now + PULSE_MS + MESSAGE_MS;
      timer.current = setTimeout(() => toast.show(message, { durationMs: MESSAGE_MS }), PULSE_MS);
    },
    [toast],
  );
  return { pulse, cue };
}
