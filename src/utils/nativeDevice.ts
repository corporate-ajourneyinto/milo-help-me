import { Capacitor, registerPlugin } from '@capacitor/core';
import { ApprovedAndroidApp } from '../types/launcher';

export interface DeviceStatus {
  batteryLevel: number; // -1 if unknown, 0..100 otherwise
  isCharging: boolean;
  networkType: 'wifi' | 'cellular' | 'other' | 'none';
  isOnline: boolean;
  mediaVolume: number; // -1 if unknown, 0..100 otherwise
  ringVolume: number; // -1 if unknown, 0..100 otherwise
  brightnessPercent: number; // 15..100
  hasFlash: boolean;
  torchOn: boolean;
  findRingActive: boolean;
}

export interface DeviceLocation {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
  street: string;
  city: string;
  postalCode: string;
  country: string;
  formattedAddress: string;
}

export interface StepCountStatus {
  steps: number;
  sensorAvailable: boolean;
  permissionGranted: boolean;
}

interface NativeDevicePluginContract {
  getDeviceStatus(): Promise<DeviceStatus>;
  setScreenBrightness(options: { level: number }): Promise<{ brightnessPercent: number }>;
  adjustVolume(options: {
    stream: 'media' | 'ring';
    direction: 'up' | 'down' | 'max';
  }): Promise<{ percent: number; stream: string }>;
  setTorch(options: { enabled: boolean }): Promise<{ supported: boolean; torchOn: boolean }>;
  playFindPhoneRing(options: { enabled: boolean }): Promise<{ active: boolean }>;
  getInstalledApps(): Promise<{ apps: ApprovedAndroidApp[] }>;
  launchApp(options: { packageName: string }): Promise<void>;
  getStepCount(): Promise<StepCountStatus>;
  requestActivityPermission(): Promise<StepCountStatus>;
  startVoiceDictation(options: { prompt?: string }): Promise<{ text: string; cancelled?: boolean }>;
  getCurrentLocation(): Promise<DeviceLocation>;
  openNavigation(options: {
    destination?: string;
    lat?: number;
    lng?: number;
  }): Promise<void>;
  openSystemAlarms(): Promise<void>;
  openSystemWifiSettings(): Promise<void>;
  openSystemSoundSettings(): Promise<void>;
}

const NativeDevice = Capacitor.isNativePlatform()
  ? registerPlugin<NativeDevicePluginContract>('NativeDevice')
  : null;

const LOCATION_CACHE_KEY = 'milohelp_last_location_v1';

// Web fallback audio oscillator for Find-My-Phone ring when testing in browser
let webRingInterval: number | null = null;
let webRingCtx: AudioContext | null = null;

function stopWebRing(): void {
  if (webRingInterval !== null) {
    window.clearInterval(webRingInterval);
    webRingInterval = null;
  }
  if (webRingCtx) {
    try {
      void webRingCtx.close();
    } catch {
      // Ignore
    }
    webRingCtx = null;
  }
}

function startWebRing(): void {
  stopWebRing();
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    webRingCtx = new AudioCtx();
    const beep = () => {
      if (!webRingCtx) return;
      const now = webRingCtx.currentTime;
      const osc = webRingCtx.createOscillator();
      const gain = webRingCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1100, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(webRingCtx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    };
    beep();
    webRingInterval = window.setInterval(beep, 1100);
  } catch {
    // Ignore blocked audio context
  }
}

export function loadCachedLocation(): DeviceLocation | null {
  try {
    const raw = window.localStorage.getItem(LOCATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DeviceLocation;
    if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveCachedLocation(loc: DeviceLocation): void {
  try {
    window.localStorage.setItem(LOCATION_CACHE_KEY, JSON.stringify(loc));
  } catch {
    // Ignore storage quota issues
  }
}

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform();
}

export async function getDeviceStatus(): Promise<DeviceStatus> {
  if (NativeDevice) {
    try {
      return await NativeDevice.getDeviceStatus();
    } catch {
      // Fall through to web fallback
    }
  }

  let batteryLevel = -1;
  let isCharging = false;
  try {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{ level: number; charging: boolean }>;
    };
    if (typeof nav.getBattery === 'function') {
      const bat = await nav.getBattery();
      batteryLevel = Math.round(bat.level * 100);
      isCharging = Boolean(bat.charging);
    }
  } catch {
    // Ignore unsupported web battery API
  }

  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  return {
    batteryLevel,
    isCharging,
    networkType: online ? 'wifi' : 'none',
    isOnline: online,
    mediaVolume: -1,
    ringVolume: -1,
    brightnessPercent: 75,
    hasFlash: false,
    torchOn: false,
    findRingActive: webRingInterval !== null,
  };
}

export async function setScreenBrightness(
  level: number
): Promise<{ brightnessPercent: number; supported: boolean }> {
  const clamped = Math.max(0.15, Math.min(1, level));
  if (!NativeDevice) {
    return { brightnessPercent: Math.round(clamped * 100), supported: false };
  }
  const res = await NativeDevice.setScreenBrightness({ level: clamped });
  return { brightnessPercent: res.brightnessPercent, supported: true };
}

export async function adjustDeviceVolume(
  stream: 'media' | 'ring',
  direction: 'up' | 'down' | 'max'
): Promise<{ percent: number; supported: boolean }> {
  if (!NativeDevice) {
    return { percent: -1, supported: false };
  }
  const result = await NativeDevice.adjustVolume({ stream, direction });
  return { percent: result.percent, supported: true };
}

export async function setHardwareTorch(
  enabled: boolean
): Promise<{ supported: boolean; torchOn: boolean }> {
  if (!NativeDevice) {
    return { supported: false, torchOn: false };
  }
  try {
    return await NativeDevice.setTorch({ enabled });
  } catch {
    return { supported: false, torchOn: false };
  }
}

export async function playFindPhoneRing(enabled: boolean): Promise<boolean> {
  if (NativeDevice) {
    try {
      const res = await NativeDevice.playFindPhoneRing({ enabled });
      return res.active;
    } catch {
      return false;
    }
  }
  if (enabled) {
    startWebRing();
    return true;
  }
  stopWebRing();
  return false;
}

export async function getInstalledAndroidApps(): Promise<{
  apps: ApprovedAndroidApp[];
  native: boolean;
}> {
  if (NativeDevice) {
    const res = await NativeDevice.getInstalledApps();
    return { apps: res.apps || [], native: true };
  }
  return {
    native: false,
    apps: [
      { packageName: 'com.whatsapp', label: 'WhatsApp' },
      { packageName: 'de.hafas.android.db', label: 'DB Navigator' },
      { packageName: 'com.google.android.apps.maps', label: 'Google Maps' },
      { packageName: 'com.google.android.gm', label: 'E-Mail (Gmail)' },
    ],
  };
}

export async function launchAndroidApp(packageName: string): Promise<void> {
  if (!NativeDevice) {
    throw new Error('Fremde Android-Apps lassen sich direkt auf dem Smartphone starten.');
  }
  await NativeDevice.launchApp({ packageName });
}

export async function getHardwareStepCount(): Promise<StepCountStatus> {
  if (NativeDevice) {
    try {
      return await NativeDevice.getStepCount();
    } catch {
      // Fallback below
    }
  }
  return { steps: 0, sensorAvailable: false, permissionGranted: false };
}

export async function requestStepPermission(): Promise<StepCountStatus> {
  if (NativeDevice) {
    try {
      return await NativeDevice.requestActivityPermission();
    } catch {
      // Fallback below
    }
  }
  return { steps: 0, sensorAvailable: false, permissionGranted: false };
}

export async function startVoiceDictation(prompt = 'Bitte sprechen Sie jetzt…'): Promise<string> {
  if (NativeDevice) {
    const res = await NativeDevice.startVoiceDictation({ prompt });
    return (res.text || '').trim();
  }

  const win = window as unknown as {
    SpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
    webkitSpeechRecognition?: new () => {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: ((ev: { error: string }) => void) | null;
      onend: (() => void) | null;
      start: () => void;
    };
  };
  const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!Rec) {
    throw new Error('Spracheingabe wird in diesem Browser nicht unterstützt.');
  }

  return await new Promise<string>((resolve, reject) => {
    const rec = new Rec();
    rec.lang = 'de-DE';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    let settled = false;
    rec.onresult = (ev) => {
      settled = true;
      const text = ev.results?.[0]?.[0]?.transcript || '';
      resolve(text.trim());
    };
    rec.onerror = (ev) => {
      if (!settled) {
        settled = true;
        reject(new Error(`Spracheingabe fehlgeschlagen (${ev.error}).`));
      }
    };
    rec.onend = () => {
      if (!settled) {
        settled = true;
        resolve('');
      }
    };
    rec.start();
  });
}

async function reverseGeocodeOnline(
  lat: number,
  lng: number
): Promise<{ street: string; city: string; postalCode: string; country: string; formattedAddress: string }> {
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat.toFixed(6)
      )}&lon=${encodeURIComponent(lng.toFixed(6))}&accept-language=de`,
      {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      }
    );
    window.clearTimeout(timeout);
    if (!resp.ok) throw new Error('Nominatim unavailable');
    const data = (await resp.json()) as {
      address?: {
        road?: string;
        pedestrian?: string;
        house_number?: string;
        postcode?: string;
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        country?: string;
      };
      display_name?: string;
    };
    const a = data.address ?? {};
    const road = a.road || a.pedestrian || '';
    const street = `${road} ${a.house_number || ''}`.trim();
    const city = a.city || a.town || a.village || a.municipality || '';
    const postalCode = a.postcode || '';
    const country = a.country || '';
    const parts = [street, `${postalCode} ${city}`.trim()].filter(Boolean);
    const formattedAddress = parts.join(', ') || data.display_name || '';
    return { street, city, postalCode, country, formattedAddress };
  } catch {
    return { street: '', city: '', postalCode: '', country: '', formattedAddress: '' };
  }
}

export async function getCurrentDeviceLocation(): Promise<DeviceLocation> {
  let loc: DeviceLocation;

  if (NativeDevice) {
    loc = await NativeDevice.getCurrentLocation();
  } else {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      throw new Error('Standort (GPS) wird auf diesem Gerät nicht unterstützt.');
    }
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 60_000,
      });
    });
    loc = {
      latitude: pos.coords.latitude,
      longitude: pos.coords.longitude,
      accuracy: Math.round(pos.coords.accuracy || 0),
      timestamp: pos.timestamp,
      street: '',
      city: '',
      postalCode: '',
      country: '',
      formattedAddress: '',
    };
  }

  if (!loc.formattedAddress || !loc.city) {
    const onlineAddr = await reverseGeocodeOnline(loc.latitude, loc.longitude);
    loc = {
      ...loc,
      street: loc.street || onlineAddr.street,
      city: loc.city || onlineAddr.city,
      postalCode: loc.postalCode || onlineAddr.postalCode,
      country: loc.country || onlineAddr.country,
      formattedAddress:
        loc.formattedAddress ||
        onlineAddr.formattedAddress ||
        `${loc.latitude.toFixed(4)}° N, ${loc.longitude.toFixed(4)}° O`,
    };
  }

  saveCachedLocation(loc);
  return loc;
}

export async function openHomeNavigation(destination: string): Promise<void> {
  const trimmed = destination.trim();
  if (!trimmed) {
    throw new Error('Im Notfallpass ist noch keine Wohnadresse hinterlegt.');
  }
  if (NativeDevice) {
    await NativeDevice.openNavigation({ destination: trimmed });
    return;
  }
  window.open(
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trimmed)}`,
    '_blank',
    'noopener,noreferrer'
  );
}

export async function openMapAtLocation(lat: number, lng: number): Promise<void> {
  if (NativeDevice) {
    await NativeDevice.openNavigation({ lat, lng });
    return;
  }
  window.open(
    `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
    '_blank',
    'noopener,noreferrer'
  );
}

export async function openAndroidAlarms(): Promise<boolean> {
  if (!NativeDevice) return false;
  try {
    await NativeDevice.openSystemAlarms();
    return true;
  } catch {
    return false;
  }
}

export async function openAndroidWifiSettings(): Promise<boolean> {
  if (!NativeDevice) return false;
  try {
    await NativeDevice.openSystemWifiSettings();
    return true;
  } catch {
    return false;
  }
}

export async function openAndroidSoundSettings(): Promise<boolean> {
  if (!NativeDevice) return false;
  try {
    await NativeDevice.openSystemSoundSettings();
    return true;
  } catch {
    return false;
  }
}

export function buildLocationSmsHref(phone: string, loc: DeviceLocation, seniorName: string): string {
  const cleanPhone = phone.replace(/[^\d+]/g, '');
  const mapsUrl = `https://maps.google.com/?q=${loc.latitude.toFixed(5)},${loc.longitude.toFixed(5)}`;
  const whereText = loc.formattedAddress || `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}`;
  const body = `Hallo, hier ist ${seniorName}. Mein aktueller Standort ist: ${whereText}. Karte: ${mapsUrl}`;
  if (Capacitor.getPlatform() === 'ios') {
    return `sms:${cleanPhone}&body=${encodeURIComponent(body)}`;
  }
  return `smsto:${cleanPhone}?body=${encodeURIComponent(body)}`;
}

export function isQuietHoursNow(
  enabled?: boolean,
  startHour = 21,
  endHour = 7,
  nowDate = new Date()
): boolean {
  if (!enabled) return false;
  const h = nowDate.getHours();
  if (startHour > endHour) {
    return h >= startHour || h < endHour;
  }
  return h >= startHour && h < endHour;
}
