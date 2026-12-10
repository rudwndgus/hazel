import { describe, it, expect } from "vitest";
import { available, eventOnDate, localToUtc } from "../src/lib/time";
import type { CalendarEvent, Person } from "../src/types";
import { route } from "../src/features/Room";
describe("DST and calendar boundaries", () => {
  it("uses 14 hours in winter and 13 hours in summer", () => {
    expect(localToUtc("2026-12-10", "08:00", "America/New_York")).toBe(
      "2026-12-10T13:00:00.000Z",
    );
    expect(localToUtc("2026-07-10", "08:00", "America/New_York")).toBe(
      "2026-07-10T12:00:00.000Z",
    );
  });
  it("rejects a spring gap instead of silently moving an appointment", () =>
    expect(() => localToUtc("2026-03-08", "02:30", "America/New_York")).toThrow(
      "건너뛰는",
    ));
  it("requires an explicit decision for repeated fall time", () => {
    expect(() => localToUtc("2026-11-01", "01:30", "America/New_York")).toThrow(
      "두 번",
    );
    expect(
      localToUtc("2026-11-01", "01:30", "America/New_York", "earlier"),
    ).toBe("2026-11-01T05:30:00.000Z");
    expect(localToUtc("2026-11-01", "01:30", "America/New_York", "later")).toBe(
      "2026-11-01T06:30:00.000Z",
    );
  });
  it("keeps all-day dates independent from viewer timezone", () => {
    const event = {
      allDay: true,
      localStartDate: "2026-12-10",
      localEndDate: "2026-12-11",
    } as CalendarEvent;
    expect(eventOnDate(event, "2026-12-10", "America/New_York")).toBe(true);
    expect(eventOnDate(event, "2026-12-10", "Asia/Seoul")).toBe(true);
    expect(eventOnDate(event, "2026-12-12", "Asia/Seoul")).toBe(false);
  });
  it("includes overlapping midnight events but excludes the exact end boundary", () => {
    const event = {
      allDay: false,
      startsAtUtc: "2026-12-11T04:00:00Z",
      endsAtUtc: "2026-12-11T05:00:00Z",
    } as CalendarEvent;
    expect(eventOnDate(event, "2026-12-10", "America/New_York")).toBe(true);
    expect(eventOnDate(event, "2026-12-11", "America/New_York")).toBe(false);
    expect(eventOnDate(event, "2026-12-11", "Asia/Seoul")).toBe(true);
  });
  it("expires availability without database writes and supports indefinite mode", () => {
    expect(
      available(
        {
          callAvailable: true,
          availableUntil: "2026-12-10T15:00:00Z",
        } as Person,
        Date.parse("2026-12-10T15:00:00Z"),
      ),
    ).toBe(false);
    expect(
      available({ callAvailable: true, availableUntil: null } as Person),
    ).toBe(true);
    expect(
      available({ callAvailable: false, availableUntil: null } as Person),
    ).toBe(false);
  });
  it("routes between furniture through the waypoint graph", () => {
    const points = route("working", "eating");
    expect(points).toContainEqual({ x: 196, y: 176 });
    expect(points.at(-1)).toEqual({ x: 103, y: 194 });
  });
});
