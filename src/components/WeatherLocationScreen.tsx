import { useState } from 'react';
import {
  AlarmClock,
  Battery,
  BatteryCharging,
  BellRing,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Home,
  Loader2,
  MapPin,
  MessageSquare,
  Moon,
  RefreshCw,
  Sun,
  SunDim,
  Volume1,
  Volume2,
  Wifi,
  WifiOff,
  Wind,
} from 'lucide-react';
import { Contact, EmergencyPass, LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import {
  adjustDeviceVolume,
  buildLocationSmsHref,
  DeviceLocation,
  DeviceStatus,
  isNativeAndroid,
  isQuietHoursNow,
  openAndroidAlarms,
  openAndroidSoundSettings,
  openAndroidWifiSettings,
  openHomeNavigation,
  openMapAtLocation,
  setScreenBrightness,
} from '../utils/nativeDevice';
import { WeatherKind, WeatherSnapshot } from '../utils/weatherApi';

interface WeatherLocationScreenProps {
  settings: LauncherSettings;
  emergencyPass: EmergencyPass;
  primaryContact?: Contact;
  weather: WeatherSnapshot | null;
  location: DeviceLocation | null;
  deviceStatus: DeviceStatus;
  loading: boolean;
  error: string;
  onRefreshAll: () => Promise<void>;
  onRefreshDeviceStatus: () => Promise<void>;
  onUpdateSettings: (partial: Partial<LauncherSettings>) => void;
  onTriggerFindRing: (enabled: boolean) => void;
  onPlayFeedback: (spoken?: string) => void;
}

export function WeatherGlyph({
  kind,
  className = 'w-10 h-10',
}: {
  kind: WeatherKind;
  className?: string;
}) {
  switch (kind) {
    case 'clear':
      return <Sun className={className} strokeWidth={2.3} />;
    case 'partly_cloudy':
      return <CloudSun className={className} strokeWidth={2.3} />;
    case 'cloudy':
      return <Cloud className={className} strokeWidth={2.3} />;
    case 'fog':
      return <CloudFog className={className} strokeWidth={2.3} />;
    case 'drizzle':
      return <CloudDrizzle className={className} strokeWidth={2.3} />;
    case 'rain':
      return <CloudRain className={className} strokeWidth={2.3} />;
    case 'snow':
      return <CloudSnow className={className} strokeWidth={2.3} />;
    case 'storm':
      return <CloudLightning className={className} strokeWidth={2.3} />;
  }
}

export function WeatherLocationScreen({
  settings,
  emergencyPass,
  primaryContact,
  weather,
  location,
  deviceStatus,
  loading,
  error,
  onRefreshAll,
  onRefreshDeviceStatus,
  onUpdateSettings,
  onTriggerFindRing,
  onPlayFeedback,
}: WeatherLocationScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const [actionNotice, setActionNotice] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const seniorFirstName = emergencyPass.fullName.split(' ')[0] || 'Ich';
  const native = isNativeAndroid();

  const handleSpeakWeather = () => {
    if (!weather) {
      onPlayFeedback('Das Wetter wird gerade geladen. Bitte tippen Sie auf Aktualisieren.');
      return;
    }
    const place = weather.locationLabel ? `in ${weather.locationLabel}` : 'an Ihrem Standort';
    const text = `Das Wetter ${place}: Es sind ${weather.temperature} Grad, ${weather.description}. ${weather.clothingTip}`;
    onPlayFeedback(text);
  };

  const handleSpeakLocation = () => {
    if (!location) {
      onPlayFeedback('Ihr Standort wurde noch nicht ermittelt. Bitte tippen Sie auf Standort aktualisieren.');
      return;
    }
    const addr =
      location.formattedAddress ||
      location.city ||
      `Breitengrad ${location.latitude.toFixed(3)}, Längengrad ${location.longitude.toFixed(3)}`;
    onPlayFeedback(`Sie befinden sich gerade hier: ${addr}.`);
  };

  const handleShareLocationSms = () => {
    if (!location) {
      setActionNotice('Bitte zuerst den Standort aktualisieren.');
      onPlayFeedback('Bitte zuerst den Standort aktualisieren.');
      return;
    }
    const targetPhone = primaryContact?.phone || '';
    const href = buildLocationSmsHref(targetPhone, location, seniorFirstName);
    onPlayFeedback(
      primaryContact
        ? `SMS mit Ihrem Standort an ${primaryContact.name} wird geöffnet`
        : 'SMS mit Ihrem Standort wird geöffnet'
    );
    window.location.href = href;
  };

  const handleNavigateHome = async () => {
    setActionNotice('');
    try {
      setBusyAction(true);
      onPlayFeedback(`Navigation nach Hause zu ${emergencyPass.address} wird gestartet`);
      await openHomeNavigation(emergencyPass.address);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Navigation konnte nicht geöffnet werden.';
      setActionNotice(msg);
      onPlayFeedback(msg);
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenCurrentMap = async () => {
    if (!location) return;
    setActionNotice('');
    try {
      onPlayFeedback('Aktueller Standort wird auf der Karte geöffnet');
      await openMapAtLocation(location.latitude, location.longitude);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Karte konnte nicht geöffnet werden.';
      setActionNotice(msg);
    }
  };

  const handleVolumeChange = async (stream: 'media' | 'ring', direction: 'up' | 'down' | 'max') => {
    setActionNotice('');
    try {
      const res = await adjustDeviceVolume(stream, direction);
      if (!res.supported) {
        setActionNotice('Die Lautstärke-Tasten funktionieren direkt in der Android-App auf dem Handy.');
        onPlayFeedback('Lautstärke-Steuerung ist direkt auf dem Android-Handy verfügbar');
        return;
      }
      await onRefreshDeviceStatus();
      const label =
        direction === 'max'
          ? 'Klingelton auf laut gestellt'
          : direction === 'up'
            ? `Lauter gestellt, jetzt ${res.percent} Prozent`
            : `Leiser gestellt, jetzt ${res.percent} Prozent`;
      setActionNotice(label);
      onPlayFeedback(label);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lautstärke konnte nicht geändert werden.';
      setActionNotice(msg);
    }
  };

  const handleOpenAlarms = async () => {
    setActionNotice('');
    const ok = await openAndroidAlarms();
    if (ok) {
      onPlayFeedback('Wecker wird geöffnet');
    } else {
      const msg = 'Der Android-Wecker lässt sich direkt auf dem Smartphone öffnen.';
      setActionNotice(msg);
      onPlayFeedback(msg);
    }
  };

  const handleOpenWifi = async () => {
    setActionNotice('');
    const ok = await openAndroidWifiSettings();
    if (ok) {
      onPlayFeedback('WLAN-Einstellungen werden geöffnet');
    } else {
      const msg = 'WLAN-Einstellungen öffnen sich direkt auf dem Android-Handy.';
      setActionNotice(msg);
      onPlayFeedback(msg);
    }
  };

  const handleBrightnessStep = async (targetPercent: number) => {
    setActionNotice('');
    const clamped = Math.max(15, Math.min(100, targetPercent));
    try {
      const res = await setScreenBrightness(clamped / 100);
      await onRefreshDeviceStatus();
      const label = res.supported
        ? `Bildschirm-Helligkeit auf ${res.brightnessPercent} Prozent gestellt`
        : `Helligkeit ${res.brightnessPercent} Prozent (direkt auf dem Android-Handy wirksam)`;
      setActionNotice(label);
      onPlayFeedback(label);
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : 'Helligkeit konnte nicht geändert werden.'
      );
    }
  };

  const handleToggleQuietHours = () => {
    const next = !settings.quietHoursEnabled;
    onUpdateSettings({
      quietHoursEnabled: next,
      quietStartHour: settings.quietStartHour ?? 21,
      quietEndHour: settings.quietEndHour ?? 7,
    });
    const label = next
      ? 'Nachtruhe ab 21 Uhr eingeschaltet – Notruf 112 bleibt immer aktiv'
      : 'Nachtruhe ausgeschaltet';
    setActionNotice(label);
    onPlayFeedback(label);
  };

  const handleOpenSoundSettings = async () => {
    setActionNotice('');
    const ok = await openAndroidSoundSettings();
    if (ok) {
      onPlayFeedback('Ton- und Nicht-stören-Einstellungen werden geöffnet');
    } else {
      const msg = 'Ton-Einstellungen öffnen sich direkt auf dem Android-Handy.';
      setActionNotice(msg);
      onPlayFeedback(msg);
    }
  };

  const quietActiveNow = isQuietHoursNow(
    settings.quietHoursEnabled,
    settings.quietStartHour ?? 21,
    settings.quietEndHour ?? 7
  );

  const networkLabel = !deviceStatus.isOnline
    ? 'Kein Internet'
    : deviceStatus.networkType === 'wifi'
      ? 'WLAN verbunden'
      : deviceStatus.networkType === 'cellular'
        ? 'Mobilfunk aktiv'
        : 'Online';

  return (
    <div className="flex flex-col gap-6">
      {/* Header + Global Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Wetter, Standort & Gerät
          </h1>
          <p className={`text-lg mt-1 ${tokens.textSecondary}`}>
            Aktuelles Wetter per GPS, Ihr Standort und einfache Android-Steuerung.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onPlayFeedback('Wetter und Standort werden aktualisiert');
            void onRefreshAll();
          }}
          disabled={loading}
          className={`senior-tactile w-full sm:w-auto min-h-[60px] px-6 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 ${tokens.accentButton}`}
        >
          {loading ? (
            <Loader2 className="w-6 h-6 animate-spin shrink-0" />
          ) : (
            <RefreshCw className="w-6 h-6 shrink-0" />
          )}
          <span>{loading ? 'Wird geladen…' : 'Wetter & Ort aktualisieren'}</span>
        </button>
      </div>

      {/* Prominent Error or Action Feedback Banner right at the top */}
      {error && (
        <div
          role="alert"
          className="rounded-3xl p-5 bg-red-50 dark:bg-red-950/60 border-2 border-red-400 text-red-900 dark:text-red-100 text-lg font-bold"
        >
          {error}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className={`rounded-3xl p-4 border-2 text-lg font-bold ${
            tokens.isContrast
              ? 'bg-[#FFE600] text-black border-[#FFE600]'
              : 'bg-[#F3EFFB] text-[#43535A] border-[#8D72CE]'
          }`}
        >
          {actionNotice}
        </div>
      )}

      {/* 1. LIVE WEATHER CARD */}
      <section aria-label="Aktuelles Wetter" className={`rounded-3xl p-5 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-18 h-18 sm:w-20 sm:h-20 rounded-3xl flex items-center justify-center shrink-0 ${
                tokens.isContrast
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[#F4B070]/35 text-[#43535A] border-2 border-[#F4B070]'
              }`}
            >
              {weather ? (
                <WeatherGlyph kind={weather.kind} className="w-11 h-11 sm:w-12 sm:h-12" />
              ) : (
                <CloudSun className="w-11 h-11 sm:w-12 sm:h-12" />
              )}
            </div>
            <div className="min-w-0">
              <div className={`text-base sm:text-lg font-bold ${tokens.textSecondary} truncate`}>
                {weather?.locationLabel || location?.city || 'Standort wird gesucht…'}
              </div>
              <div className="flex items-baseline gap-3 flex-wrap">
                <span className={`font-display text-5xl sm:text-6xl font-extrabold ${tokens.textPrimary}`}>
                  {weather ? `${weather.temperature}°C` : '– °C'}
                </span>
                <span className={`text-xl sm:text-2xl font-extrabold ${tokens.textPrimary}`}>
                  {weather ? weather.description : loading ? 'Wird geladen…' : 'Noch keine Daten'}
                </span>
              </div>
              {weather && (
                <div className={`text-base sm:text-lg font-bold mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 ${tokens.textSecondary}`}>
                  <span>Gefühlt wie {weather.feelsLike}°C</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Wind className="w-4 h-4 shrink-0" />
                    Wind {weather.windKmh} km/h
                  </span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSpeakWeather}
            className={`senior-tactile w-full sm:w-auto min-h-[60px] px-6 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${tokens.accentButton}`}
          >
            <Volume2 className="w-6 h-6 shrink-0" />
            <span>Wetter vorlesen</span>
          </button>
        </div>

        {/* Practical Senior Clothing Advice */}
        {weather && (
          <div
            className={`rounded-2xl p-4 sm:p-5 border-2 text-lg sm:text-xl font-extrabold ${
              tokens.isContrast
                ? 'bg-[#111111] text-[#FFE600] border-[#FFE600]'
                : 'bg-[#F4B070]/25 text-[#43535A] border-[#F4B070] dark:bg-[#3A2F22] dark:text-[#F8F7F4]'
            }`}
          >
            Empfehlung für heute: {weather.clothingTip}
          </div>
        )}

        {/* 3-Day Forecast */}
        {weather && weather.daily.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {weather.daily.map((day) => (
              <div
                key={day.dateIso}
                className={`rounded-2xl p-4 flex items-center sm:flex-col sm:items-start justify-between gap-3 ${tokens.surfaceSubtle}`}
              >
                <div className="flex items-center gap-3">
                  <WeatherGlyph kind={day.kind} className="w-8 h-8 shrink-0 text-[#6B4FB3] dark:text-[#C5B3EE]" />
                  <div>
                    <div className={`text-xl font-extrabold ${tokens.textPrimary}`}>{day.dayLabel}</div>
                    <div className={`text-base font-bold ${tokens.textSecondary}`}>{day.description}</div>
                  </div>
                </div>
                <div className="text-right sm:text-left sm:w-full sm:flex sm:items-baseline sm:justify-between">
                  <div className={`text-2xl font-extrabold ${tokens.textPrimary}`}>
                    {day.tempMax}° <span className={`text-lg font-bold ${tokens.textSecondary}`}>/ {day.tempMin}°</span>
                  </div>
                  <div className={`text-sm sm:text-base font-bold ${tokens.textSecondary}`}>
                    Regen {day.precipitationChance}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. GPS LOCATION & SAFE NAVIGATION CARD */}
      <section aria-label="Mein Standort (GPS)" className={`rounded-3xl p-5 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
        <div className="flex items-start gap-4">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
              tokens.isContrast ? 'bg-[#FFE600] text-black' : 'bg-[#8D72CE] text-white'
            }`}
          >
            <MapPin className="w-8 h-8" strokeWidth={2.4} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
              Wo bin ich gerade? (GPS)
            </h2>
            {location ? (
              <p className={`text-2xl sm:text-3xl font-extrabold mt-2 leading-snug ${tokens.textPrimary}`}>
                {location.formattedAddress || `${location.latitude.toFixed(4)}°, ${location.longitude.toFixed(4)}°`}
              </p>
            ) : (
              <p className={`text-lg font-bold mt-2 ${tokens.textSecondary}`}>
                {loading
                  ? 'GPS-Standort wird bestimmt…'
                  : 'Tippen Sie oben auf „Wetter & Ort aktualisieren“, um Ihren Standort per GPS anzuzeigen.'}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleSpeakLocation}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${tokens.accentButton}`}
          >
            <Volume2 className="w-6 h-6 shrink-0" />
            <span>Standort vorlesen</span>
          </button>

          <button
            type="button"
            onClick={handleShareLocationSms}
            disabled={!location}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${
              tokens.isContrast
                ? 'bg-[#FFE600] text-black border-2 border-[#FFE600]'
                : 'bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132]'
            }`}
          >
            <MessageSquare className="w-6 h-6 shrink-0" />
            <span>
              {primaryContact ? `Per SMS an ${primaryContact.name}` : 'Standort per SMS teilen'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleNavigateHome()}
            disabled={busyAction || !emergencyPass.address}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${
              tokens.isContrast
                ? 'bg-[#111111] text-white border-2 border-[#FFE600]'
                : 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A]'
            }`}
          >
            <Home className="w-6 h-6 shrink-0" />
            <span>Nach Hause führen</span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpenCurrentMap()}
            disabled={!location}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50 ${tokens.secondaryButton}`}
          >
            <Compass className="w-6 h-6 shrink-0" />
            <span>Auf Karte zeigen</span>
          </button>
        </div>

        {emergencyPass.address && (
          <p className={`text-base font-bold ${tokens.textSecondary}`}>
            Gespeicherte Heimadresse (Notfallpass): {emergencyPass.address}
          </p>
        )}
      </section>

      {/* 3. ANDROID DEVICE STATUS & EASY CONTROLS */}
      <section aria-label="Android-Gerätestatus und Steuerung" className={`rounded-3xl p-5 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
        <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
          Gerät & einfache Android-Steuerung
        </h2>

        {/* Battery & Network Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className={`rounded-2xl p-4 sm:p-5 flex items-center gap-4 ${tokens.surfaceSubtle}`}>
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                deviceStatus.batteryLevel >= 0 && deviceStatus.batteryLevel <= 20
                  ? 'bg-[#B91C1C] text-white'
                  : 'bg-[#8D72CE] text-white'
              }`}
            >
              {deviceStatus.isCharging ? (
                <BatteryCharging className="w-8 h-8" />
              ) : (
                <Battery className="w-8 h-8" />
              )}
            </div>
            <div className="min-w-0">
              <div className={`text-base font-bold ${tokens.textSecondary}`}>Akku-Stand</div>
              <div className={`text-2xl font-extrabold ${tokens.textPrimary}`}>
                {deviceStatus.batteryLevel >= 0 ? `${deviceStatus.batteryLevel}%` : 'Unbekannt'}
                {deviceStatus.isCharging ? ' · Lädt' : ''}
              </div>
              {deviceStatus.batteryLevel >= 0 && deviceStatus.batteryLevel <= 20 && !deviceStatus.isCharging && (
                <div className="text-base font-extrabold text-[#B91C1C]">
                  Bitte bald ans Ladegerät stecken
                </div>
              )}
            </div>
          </div>

          <div className={`rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 ${tokens.surfaceSubtle}`}>
            <div className="flex items-center gap-4 min-w-0">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                  deviceStatus.isOnline ? 'bg-[#146C43] text-white' : 'bg-[#B91C1C] text-white'
                }`}
              >
                {deviceStatus.isOnline ? <Wifi className="w-8 h-8" /> : <WifiOff className="w-8 h-8" />}
              </div>
              <div className="min-w-0">
                <div className={`text-base font-bold ${tokens.textSecondary}`}>Internet & WLAN</div>
                <div className={`text-2xl font-extrabold ${tokens.textPrimary}`}>{networkLabel}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Giant Volume Controls */}
        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col gap-3 ${tokens.surfaceSubtle}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className={`text-xl font-extrabold ${tokens.textPrimary}`}>
              Lautstärke einfach einstellen
            </div>
            {native && deviceStatus.mediaVolume >= 0 && (
              <span className={`text-base font-bold ${tokens.textSecondary}`}>
                Sprache: {deviceStatus.mediaVolume}% · Klingelton: {deviceStatus.ringVolume}%
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => void handleVolumeChange('media', 'down')}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.secondaryButton}`}
            >
              <Volume1 className="w-6 h-6 shrink-0" />
              <span>Leiser −</span>
            </button>

            <button
              type="button"
              onClick={() => void handleVolumeChange('media', 'up')}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.accentButton}`}
            >
              <Volume2 className="w-6 h-6 shrink-0" />
              <span>Lauter +</span>
            </button>

            <button
              type="button"
              onClick={() => void handleVolumeChange('ring', 'max')}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                tokens.isContrast
                  ? 'bg-[#FFE600] text-black border-2 border-[#FFE600]'
                  : 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A]'
              }`}
            >
              <Volume2 className="w-6 h-6 shrink-0" />
              <span>Klingelton laut</span>
            </button>
          </div>
        </div>

        {/* Screen Brightness Controls */}
        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col gap-3 ${tokens.surfaceSubtle}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className={`text-xl font-extrabold ${tokens.textPrimary}`}>
              Bildschirm-Helligkeit
            </div>
            <span className={`text-base font-bold ${tokens.textSecondary}`}>
              Aktuell: {deviceStatus.brightnessPercent}%
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => void handleBrightnessStep(deviceStatus.brightnessPercent - 20)}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.secondaryButton}`}
            >
              <SunDim className="w-6 h-6 shrink-0" />
              <span>Dunkler −</span>
            </button>

            <button
              type="button"
              onClick={() => void handleBrightnessStep(deviceStatus.brightnessPercent + 20)}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.accentButton}`}
            >
              <Sun className="w-6 h-6 shrink-0" />
              <span>Heller +</span>
            </button>

            <button
              type="button"
              onClick={() => void handleBrightnessStep(100)}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                tokens.isContrast
                  ? 'bg-[#FFE600] text-black border-2 border-[#FFE600]'
                  : 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A]'
              }`}
            >
              <Sun className="w-6 h-6 shrink-0" />
              <span>Sonne (100%)</span>
            </button>
          </div>
        </div>

        {/* Quiet Hours / Night Rest + Find-My-Phone Ring */}
        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col gap-3 ${tokens.surfaceSubtle}`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className={`text-xl font-extrabold flex items-center gap-2 ${tokens.textPrimary}`}>
              <Moon className="w-6 h-6 text-[#8D72CE] shrink-0" />
              <span>Nachtruhe (21:00 – 07:00 Uhr)</span>
            </div>
            <span className={`text-base font-bold ${tokens.textSecondary}`}>
              {quietActiveNow ? 'Gerade aktiv' : settings.quietHoursEnabled ? 'Geplant ab 21 Uhr' : 'Aus'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleToggleQuietHours}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                settings.quietHoursEnabled ? tokens.accentButton : tokens.secondaryButton
              }`}
            >
              <Moon className="w-6 h-6 shrink-0" />
              <span>{settings.quietHoursEnabled ? 'Nachtruhe: Ein' : 'Nachtruhe einschalten'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleOpenSoundSettings()}
              className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.secondaryButton}`}
            >
              <Volume2 className="w-6 h-6 shrink-0" />
              <span>Android Nicht-stören</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onTriggerFindRing(!deviceStatus.findRingActive)}
            className={`senior-tactile w-full min-h-[60px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${
              deviceStatus.findRingActive
                ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white border-2 border-[#991B1B]'
                : tokens.secondaryButton
            }`}
          >
            <BellRing className="w-6 h-6 shrink-0" />
            <span>
              {deviceStatus.findRingActive
                ? 'Klingelton stoppen'
                : '„Wo ist mein Handy?“-Klingelton testen'}
            </span>
          </button>
        </div>

        {/* System Shortcuts: Alarm Clock & Wi-Fi */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handleOpenAlarms()}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${tokens.secondaryButton}`}
          >
            <AlarmClock className="w-6 h-6 shrink-0" />
            <span>Android-Wecker öffnen</span>
          </button>

          <button
            type="button"
            onClick={() => void handleOpenWifi()}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${tokens.secondaryButton}`}
          >
            <Wifi className="w-6 h-6 shrink-0" />
            <span>WLAN-Einstellungen öffnen</span>
          </button>
        </div>
      </section>
    </div>
  );
}
