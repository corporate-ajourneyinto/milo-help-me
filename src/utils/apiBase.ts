import { Capacitor } from '@capacitor/core';

const BACKEND_URL_STORAGE_KEY = 'milohelp_backend_url_v1';

export function getConfiguredBackendUrl(): string {
  try {
    const saved = window.localStorage.getItem(BACKEND_URL_STORAGE_KEY)?.trim();
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // Ignore storage read errors
  }

  const envUrl = (import.meta.env.VITE_BACKEND_URL as string | undefined)?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }

  // On native Android/iOS builds without a production VITE_BACKEND_URL,
  // default to localhost:3000 (reachable via `adb reverse tcp:3000 tcp:3000` during testing).
  if (Capacitor.isNativePlatform()) {
    return 'http://localhost:3000';
  }

  return '';
}

export function setConfiguredBackendUrl(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) {
      window.localStorage.setItem(BACKEND_URL_STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getApiUrl(path: string): string {
  const base = getConfiguredBackendUrl();
  if (!base) {
    return path;
  }
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getWebSocketUrl(path: string): string {
  const base = getConfiguredBackendUrl();
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProtocol}//${parsed.host}${path.startsWith('/') ? path : `/${path}`}`;
    } catch {
      // Fall back to same-origin below
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getShareBaseUrl(): string {
  const base = getConfiguredBackendUrl();
  if (base) return base;
  return window.location.origin;
}
