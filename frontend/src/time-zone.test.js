import { describe, it, expect } from "vitest";
import {
  resolveTimeZone,
  formatDate,
  isToday,
  isWithinDPlusOne,
  isAtOrAfterDMinusOne,
  computeViewModel,
} from "./pure.js";

// Saturday 2026-01-17 13:30 in Paris (UTC+1) = 12:30 UTC.
const MATCH = "2026-01-17T13:30:00+01:00";

describe("resolveTimeZone (same rule as the Home Assistant profile)", () => {
  const config = { time_zone: "Europe/Paris" };

  it('"server" uses the zone of the Home Assistant instance', () => {
    expect(resolveTimeZone({ locale: { time_zone: "server" }, config })).toBe("Europe/Paris");
  });

  it('"local" and an unset profile use the browser zone', () => {
    expect(resolveTimeZone({ locale: { time_zone: "local" }, config })).toBeUndefined();
    expect(resolveTimeZone({ locale: {}, config })).toBeUndefined();
    expect(resolveTimeZone({ config })).toBeUndefined();
  });

  it("uses a named zone chosen in the profile", () => {
    expect(resolveTimeZone({ locale: { time_zone: "America/New_York" }, config })).toBe(
      "America/New_York",
    );
  });

  it("falls back to the browser zone on missing or invalid names", () => {
    expect(resolveTimeZone({ locale: { time_zone: "Nope/Nowhere" }, config })).toBeUndefined();
    expect(resolveTimeZone({ locale: { time_zone: "server" }, config: {} })).toBeUndefined();
    expect(
      resolveTimeZone({ locale: { time_zone: "server" }, config: { time_zone: "Nope/Nowhere" } }),
    ).toBeUndefined();
    expect(resolveTimeZone(undefined)).toBeUndefined();
  });
});

describe("formatDate with a time zone", () => {
  it("shows the Paris wall clock time, whatever the PC's own zone", () => {
    expect(formatDate(MATCH, "fr", { hour12: false, timeZone: "Europe/Paris" }).time).toBe("13:30");
  });

  it("converts to another zone when asked", () => {
    expect(formatDate(MATCH, "fr", { hour12: false, timeZone: "Pacific/Honolulu" }).time).toBe("02:30");
    expect(formatDate(MATCH, "fr", { hour12: false, timeZone: "America/New_York" }).time).toBe("07:30");
    const auckland = formatDate(MATCH, "fr", { hour12: false, timeZone: "Pacific/Auckland" });
    expect(auckland.time).toBe("01:30");
    expect(auckland.day).toMatch(/18/);
  });

  it("falls back to the browser zone on an invalid name instead of throwing", () => {
    expect(formatDate(MATCH, "fr", { timeZone: "Nope/Nowhere" })).not.toBeNull();
  });
});

describe("day rules in a time zone", () => {
  const paris = "Europe/Paris";

  it("isToday is decided in the given zone, not the PC's", () => {
    // Saturday 23:30 Paris, seen from anywhere.
    const now = new Date("2026-01-17T23:30:00+01:00");
    expect(isToday(MATCH, now, paris)).toBe(true);
    // Sunday 00:10 Paris is already tomorrow.
    expect(isToday(MATCH, new Date("2026-01-18T00:10:00+01:00"), paris)).toBe(false);
  });

  it("a Paris match is 'today' for Paris, 'yesterday' in Hawaii at the same instant", () => {
    const now = new Date("2026-01-18T00:10:00+01:00"); // Sunday 00:10 Paris, Saturday 13:10 Hawaii
    expect(isToday(MATCH, now, paris)).toBe(false);
    expect(isToday(MATCH, now, "Pacific/Honolulu")).toBe(true);
  });

  it("isWithinDPlusOne covers the match day and the next one, in Paris time", () => {
    expect(isWithinDPlusOne(MATCH, new Date("2026-01-18T23:59:00+01:00"), paris)).toBe(true);
    expect(isWithinDPlusOne(MATCH, new Date("2026-01-19T00:00:00+01:00"), paris)).toBe(false);
    expect(isWithinDPlusOne(MATCH, new Date("2026-01-17T12:00:00+01:00"), paris)).toBe(false); // before kick-off
  });

  it("isAtOrAfterDMinusOne starts at Paris midnight of the day before", () => {
    expect(isAtOrAfterDMinusOne(MATCH, new Date("2026-01-15T23:59:00+01:00"), paris)).toBe(false);
    expect(isAtOrAfterDMinusOne(MATCH, new Date("2026-01-16T00:00:00+01:00"), paris)).toBe(true);
  });

  it("stays correct across a daylight saving change (Paris, 29 March 2026)", () => {
    const match = "2026-03-28T20:00:00+01:00"; // Saturday
    expect(isWithinDPlusOne(match, new Date("2026-03-29T23:59:00+02:00"), paris)).toBe(true);
    expect(isWithinDPlusOne(match, new Date("2026-03-30T00:00:00+02:00"), paris)).toBe(false);
  });

  it("without a zone it keeps using the browser's zone", () => {
    const now = new Date(MATCH);
    expect(isToday(MATCH, now)).toBe(true);
  });
});

describe("computeViewModel with a time zone", () => {
  const entities = {
    nextDate: { state: MATCH, attributes: {} },
    nextOpponent: { state: "Opp", attributes: {} },
  };
  const base = { entities, config: {}, states: {}, lang: "fr", locale: "fr", hour12: false };

  it("formats the match time in the given zone", () => {
    expect(computeViewModel({ ...base, timeZone: "Europe/Paris" }).dateFormatted.time).toBe("13:30");
    expect(computeViewModel({ ...base, timeZone: "Pacific/Honolulu" }).dateFormatted.time).toBe("02:30");
  });

  it("decides game day in the given zone", () => {
    const now = new Date("2026-01-17T22:00:00-10:00"); // Saturday 22:00 Hawaii = Sunday 09:00 Paris
    expect(computeViewModel({ ...base, now, timeZone: "Europe/Paris" }).isGameDay).toBe(false);
    expect(computeViewModel({ ...base, now, timeZone: "Pacific/Honolulu" }).isGameDay).toBe(true);
  });
});
