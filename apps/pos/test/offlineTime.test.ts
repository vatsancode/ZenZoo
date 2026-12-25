import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceClock,
  offlineMs,
  stageAfter,
  startClock,
  timeLeft,
} from "../services/connection/offlineTime";

const HOUR = 3_600_000;
const T = Date.parse("2026-12-25T09:00:00Z");
const run = (...times: number[]) =>
  offlineMs(times.reduce((clock, at) => advanceClock(clock, T + at * HOUR), startClock(T))) / HOUR;

test("warns from 24 hours and stops from 72", () => {
  assert.equal(stageAfter(24 * HOUR - 1), "ok");
  assert.equal(stageAfter(24 * HOUR), "warn");
  assert.equal(stageAfter(72 * HOUR - 1), "warn");
  assert.equal(stageAfter(72 * HOUR), "stop");
});

test("counts the time passed, with the app open or closed", () => {
  assert.equal(run(1, 2, 3), 3);
  assert.equal(run(71), 71);
});

test("setting the clock back wins no time", () => {
  assert.equal(run(60, -200), 60);
  assert.equal(run(60, -200, -190), 70);
  assert.equal(run(60, -200, -190, 70), 70, "putting it right again counts nothing twice");
});

test("says how long is left", () => {
  assert.equal(timeLeft(24 * HOUR), "48 hours");
  assert.equal(timeLeft(70.5 * HOUR), "1 hour");
  assert.equal(timeLeft(71.5 * HOUR), "less than an hour");
});
