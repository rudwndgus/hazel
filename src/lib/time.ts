import { DateTime } from "luxon";
import type { CalendarEvent, Person } from "../types";
export const today = (zone: string) =>
  DateTime.now().setZone(zone).toISODate()!;
export function localToUtc(
  date: string,
  time: string,
  zone: string,
  ambiguity: "earlier" | "later" | "reject" = "reject",
) {
  const text = `${date}T${time}`;
  const dt = DateTime.fromISO(text, { zone });
  if (!dt.isValid || dt.toFormat("yyyy-MM-dd'T'HH:mm") !== text)
    throw new Error(
      "해당 시간대에 존재하지 않는 시각이에요. 다른 시간을 선택해주세요.",
    );
  const possibilities = dt
    .getPossibleOffsets()
    .sort((a, b) => a.toMillis() - b.toMillis());
  if (possibilities.length > 1 && ambiguity === "reject")
    throw new Error(
      "서머타임 종료로 두 번 나타나는 시각이에요. 앞/뒤 시각을 선택해주세요.",
    );
  return (ambiguity === "later" ? possibilities.at(-1)! : possibilities[0])
    .toUTC()
    .toISO()!;
}
export function eventOnDate(e: CalendarEvent, date: string, zone: string) {
  if (e.allDay) return date >= e.localStartDate && date <= e.localEndDate;
  const day = DateTime.fromISO(date, { zone });
  return (
    DateTime.fromISO(e.startsAtUtc).toMillis() <
      day.plus({ days: 1 }).toMillis() &&
    DateTime.fromISO(e.endsAtUtc).toMillis() > day.toMillis()
  );
}
export const available = (p: Person, now = Date.now()) =>
  p.callAvailable && (!p.availableUntil || Date.parse(p.availableUntil) > now);
export function relative(iso: string) {
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - Date.parse(iso)) / 60000),
  );
  return minutes < 1
    ? "방금 전"
    : minutes < 60
      ? `${minutes}분 전`
      : minutes < 1440
        ? `${Math.floor(minutes / 60)}시간 전`
        : `${Math.floor(minutes / 1440)}일 전`;
}
export const formatMoment = (iso: string, zone: string) =>
  DateTime.fromISO(iso)
    .setZone(zone)
    .setLocale("ko")
    .toFormat("M월 d일 a h:mm");
