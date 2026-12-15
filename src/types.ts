export const activities = {
  idle: "집에 있는 중",
  eating: "식사 중",
  working: "일하는 중",
  sleeping: "자는 중",
  relaxing: "쉬는 중",
  playing: "노는 중",
  exercising: "운동 중",
  studying: "공부 중",
  away: "외출 중",
  commuting: "이동 중",
  missing: "네 생각 중",
} as const;
export type Activity = keyof typeof activities;
export type Person = {
  id: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
  latitude: number;
  longitude: number;
  color: string;
  avatar: number;
  activity: Activity;
  statusUpdatedAt: string;
  callAvailable: boolean;
  availableUntil: string | null;
  message: string;
};
export type CalendarEvent = {
  completionStatus?: "pending" | "completed" | "cancelled";
  reminderPreferences?: string[];
  reminderClock?: string;
  reminderBaseUtc?: string;
  id: string;
  createdBy: string;
  ownerId: string;
  eventType: "personal" | "shared";
  title: string;
  allDay: boolean;
  localStartDate: string;
  localEndDate: string;
  startsAtUtc: string;
  endsAtUtc: string;
  inputTimezone: string;
  notes: string;
  updatedBy: string;
};
export type Memory = {
  id: string;
  authorId: string;
  localDate: string;
  authorTimezone: string;
  title: string;
  content: string;
  mood: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  photoIds: string[];
  createdAt: string;
  updatedAt?: string;
};
export type Preferences = {
  temperatureUnit: "c" | "f";
  timeFormat: "12" | "24";
  motion: boolean;
  sound: boolean;
};
export type LocalData = {
  people: Person[];
  events: CalendarEvent[];
  preferences: Preferences;
};
export type Weather = {
  temperature: number;
  code: number;
  sunrise: string;
  sunset: string;
  fetchedAt: number;
  stale?: boolean;
};
