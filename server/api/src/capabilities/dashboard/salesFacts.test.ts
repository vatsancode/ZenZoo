import assert from "node:assert/strict";
import { test } from "node:test";
import { shopDayOf } from "../sales/salesFilter";
import { addDays } from "./metrics";
import { shopDayStarts } from "./salesFacts";

/** Every start must be the first moment of its day, by the shop's own calendar. */
function checkStarts(from: string, to: string, timeZone: string) {
  const dayOf = shopDayOf(timeZone);
  const starts = shopDayStarts(from, to, timeZone);
  let day = from;
  for (const start of starts) {
    assert.equal(dayOf(start), day, `${timeZone} ${day}`);
    assert.ok(dayOf(new Date(start.getTime() - 1)) < day, `${timeZone} ${day} starts earlier`);
    day = addDays(day, 1);
  }
  assert.equal(day, addDays(to, 2), "one start per day, plus the end of the last day");
}

test("a day in India starts at 18:30 UTC the evening before", () => {
  assert.deepEqual(
    shopDayStarts("2026-12-22", "2026-12-23", "Asia/Kolkata").map((at) => at.toISOString()),
    ["2026-12-21T18:30:00.000Z", "2026-12-22T18:30:00.000Z", "2026-12-23T18:30:00.000Z"],
  );
});

test("every day of a year starts on its first moment, clock changes included", () => {
  // Santiago, Cairo and Havana change their clocks at or around midnight; Lord Howe by 30 minutes.
  for (const zone of [
    "UTC",
    "Asia/Kolkata",
    "Asia/Kathmandu",
    "America/New_York",
    "America/Santiago",
    "America/Havana",
    "Africa/Cairo",
    "Australia/Lord_Howe",
    "Pacific/Kiritimati",
    "Pacific/Pago_Pago",
  ]) {
    checkStarts("2025-12-31", "2027-01-01", zone);
  }
});

test("a single day works, and so does a leap day", () => {
  checkStarts("2028-02-29", "2028-02-29", "Asia/Kolkata");
  checkStarts("2026-12-31", "2026-12-31", "America/New_York");
});

test("an unknown time zone is refused", () => {
  assert.throws(() => shopDayStarts("2026-12-01", "2026-12-02", "Mars/Base"), /time zone/);
});
