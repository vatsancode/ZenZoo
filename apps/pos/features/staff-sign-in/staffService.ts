// UI-stage mock. Replaced by the real staff list for the paired store and a
// PIN check (hashed PIN cached on the till so it also works offline).

export interface StaffMember {
  id: string;
  name: string;
  role: string;
}

export const PIN_LENGTH = 4;
export const MAX_PIN_ATTEMPTS = 5;

const MOCK_STAFF: StaffMember[] = [
  { id: "s1", name: "Asha", role: "Manager" },
  { id: "s2", name: "Ravi", role: "Cashier" },
  { id: "s3", name: "Meena", role: "Cashier" },
];

// Mock rule: the PIN for every staff member is 1234.
const MOCK_PIN = "1234";

export async function listStaff(): Promise<StaffMember[]> {
  return MOCK_STAFF;
}

export type PinResult = { ok: true } | { ok: false; error: string };

export async function verifyPin(_staffId: string, pin: string): Promise<PinResult> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  return pin === MOCK_PIN ? { ok: true } : { ok: false, error: "Wrong PIN. Try again." };
}
