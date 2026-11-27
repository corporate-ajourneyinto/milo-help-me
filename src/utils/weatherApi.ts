export type WeatherKind =
  | 'clear'
  | 'partly_cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'storm';

export interface DailyForecastItem {
  dateIso: string;
  dayLabel: string;
  weatherCode: number;
  kind: WeatherKind;
  description: string;
  tempMax: number;
  tempMin: number;
  precipitationChance: number;
}

export interface WeatherSnapshot {
  latitude: number;
  longitude: number;
  locationLabel: string;
  fetchedAt: number;
  temperature: number;
  feelsLike: number;
  windKmh: number;
  weatherCode: number;
  kind: WeatherKind;
  description: string;
  clothingTip: string;
  daily: DailyForecastItem[];
}

const WEATHER_CACHE_KEY = 'milohelp_weather_cache_v1';

export function describeWmoCode(code: number): { kind: WeatherKind; description: string } {
  if (code === 0) return { kind: 'clear', description: 'Sonnig & klar' };
  if (code === 1 || code === 2) return { kind: 'partly_cloudy', description: 'Leicht bewölkt' };
  if (code === 3) return { kind: 'cloudy', description: 'Bedeckt' };
  if (code === 45 || code === 48) return { kind: 'fog', description: 'Neblig' };
  if ([51, 53, 55, 56, 57].includes(code)) return { kind: 'drizzle', description: 'Nieselregen' };
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { kind: 'rain', description: 'Regen' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { kind: 'snow', description: 'Schneefall' };
  if ([95, 96, 99].includes(code)) return { kind: 'storm', description: 'Gewitter' };
  return { kind: 'partly_cloudy', description: 'Wechselhaft' };
}

export function buildSeniorClothingTip(
  temp: number,
  kind: WeatherKind,
  rainChance: number
): string {
  if (kind === 'storm') {
    return 'Heute besser drinnen bleiben – es ist Gewitter gemeldet.';
  }
  if (kind === 'snow' || temp <= 2) {
    return 'Sehr kalt und eventuell glatt: Bitte warm anziehen und auf rutschige Wege achten.';
  }
  if (kind === 'rain' || kind === 'drizzle' || rainChance >= 55) {
    return temp < 14
      ? 'Regenjacke oder Regenschirm mitnehmen und eine warme Schicht anziehen.'
      : 'Bitte heute an einen Regenschirm denken.';
  }
  if (temp <= 10) {
    return 'Heute ist es frisch – eine warme Jacke und vielleicht ein Schal tun gut.';
  }
  if (temp >= 27) {
    return 'Heute wird es sehr warm: Bitte viel Wasser trinken und Schatten suchen.';
  }
  if (temp >= 20) {
    return 'Angenehm mildes Wetter – ideal für einen ruhigen Spaziergang.';
  }
  return 'Eine leichte Jacke ist heute genau richtig.';
}

function formatDayLabel(dateIso: string, index: number): string {
  if (index === 0) return 'Heute';
  if (index === 1) return 'Morgen';
  try {
    const d = new Date(`${dateIso}T12:00:00`);
    return new Intl.DateTimeFormat('de-DE', { weekday: 'long' }).format(d);
  } catch {
    return dateIso;
  }
}

export function loadCachedWeather(): WeatherSnapshot | null {
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (typeof parsed.temperature === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota issues
  }
}

export async function fetchLiveWeather(
  latitude: number,
  longitude: number,
  locationLabel: string
): Promise<WeatherSnapshot> {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${encodeURIComponent(latitude.toFixed(4))}` +
    `&longitude=${encodeURIComponent(longitude.toFixed(4))}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&forecast_days=3&timezone=auto`;

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 9000);

  let resp: Response;
  try {
    resp = await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timeout);
  }

  if (!resp.ok) {
    throw new Error(`Wetterdienst nicht erreichbar (${resp.status}).`);
  }

  const data = (await resp.json()) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      weather_code?: number;
      wind_speed_10m?: number;
    };
    daily?: {
      time?: string[];
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      precipitation_probability_max?: number[];
    };
  };

  const currentCode = data.current?.weather_code ?? 1;
  const currentTemp = Math.round(data.current?.temperature_2m ?? 0);
  const feelsLike = Math.round(data.current?.apparent_temperature ?? currentTemp);
  const windKmh = Math.round(data.current?.wind_speed_10m ?? 0);
  const currentDesc = describeWmoCode(currentCode);

  const times = data.daily?.time ?? [];
  const daily: DailyForecastItem[] = times.slice(0, 3).map((dateIso, i) => {
    const code = data.daily?.weather_code?.[i] ?? currentCode;
    const info = describeWmoCode(code);
    return {
      dateIso,
      dayLabel: formatDayLabel(dateIso, i),
      weatherCode: code,
      kind: info.kind,
      description: info.description,
      tempMax: Math.round(data.daily?.temperature_2m_max?.[i] ?? currentTemp),
      tempMin: Math.round(data.daily?.temperature_2m_min?.[i] ?? currentTemp),
      precipitationChance: Math.round(data.daily?.precipitation_probability_max?.[i] ?? 0),
    };
  });

  const todayRainChance = daily[0]?.precipitationChance ?? 0;
  const snapshot: WeatherSnapshot = {
    latitude,
    longitude,
    locationLabel: locationLabel || 'Aktueller Standort',
    fetchedAt: Date.now(),
    temperature: currentTemp,
    feelsLike,
    windKmh,
    weatherCode: currentCode,
    kind: currentDesc.kind,
    description: currentDesc.description,
    clothingTip: buildSeniorClothingTip(currentTemp, currentDesc.kind, todayRainChance),
    daily,
  };

  saveCachedWeather(snapshot);
  return snapshot;
}
