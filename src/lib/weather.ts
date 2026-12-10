import type { Person, Weather } from "../types";
export async function getWeather(
  person: Person,
  signal: AbortSignal,
): Promise<Weather> {
  const key = `hazel-weather:${person.latitude}:${person.longitude}`;
  let cached: Weather | undefined;
  try {
    cached = JSON.parse(localStorage.getItem(key) || "null") || undefined;
  } catch {}
  if (cached && Date.now() - cached.fetchedAt < 1800000) return cached;
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({
      latitude: String(person.latitude),
      longitude: String(person.longitude),
      current: "temperature_2m,weather_code",
      daily: "sunrise,sunset",
      timezone: person.timezone,
      forecast_days: "1",
    }).toString();
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error();
    const data = await response.json();
    const result = {
      temperature: data.current.temperature_2m,
      code: data.current.weather_code,
      sunrise: data.daily.sunrise[0],
      sunset: data.daily.sunset[0],
      fetchedAt: Date.now(),
    };
    try {
      localStorage.setItem(key, JSON.stringify(result));
    } catch {}
    return result;
  } catch (error) {
    if (signal.aborted) throw error;
    if (cached) return { ...cached, stale: true };
    throw new Error("날씨를 불러오지 못했어요.");
  }
}
export const weatherName = (code: number) =>
  code === 0
    ? "맑음"
    : code <= 3
      ? "구름 조금"
      : code <= 48
        ? "안개"
        : code >= 95
          ? "뇌우"
          : (code >= 71 && code <= 77) || (code >= 85 && code <= 86)
            ? "눈"
            : "비";
