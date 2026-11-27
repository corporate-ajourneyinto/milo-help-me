import {
  Battery,
  BatteryCharging,
  CalendarDays,
  Camera,
  CloudSun,
  ExternalLink,
  Flashlight,
  HandHelping,
  HeartPulse,
  Images,
  MapPin,
  MessageCircleHeart,
  MessageSquare,
  Moon,
  Phone,
  Radio,
  Search,
  ShieldAlert,
  ShoppingBasket,
  Timer,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/initialData';
import {
  AlbumPhoto,
  ApprovedAndroidApp,
  Contact,
  LauncherSettings,
  ScreenId,
} from '../types/launcher';
import { DeviceLocation, DeviceStatus, isQuietHoursNow } from '../utils/nativeDevice';
import { WeatherSnapshot } from '../utils/weatherApi';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { ResilientImage } from './ResilientImage';
import { WeatherGlyph } from './WeatherLocationScreen';

interface HomeScreenProps {
  settings: LauncherSettings;
  contacts: Contact[];
  unreadMessages: number;
  photos: AlbumPhoto[];
  completedExercisesCount: number;
  totalExercisesCount: number;
  calendarSubtitle?: string;
  remoteSupportActiveName?: string;
  inTouchSubtitle?: string;
  weather?: WeatherSnapshot | null;
  deviceLocation?: DeviceLocation | null;
  deviceStatus?: DeviceStatus;
  timerSecondsLeft?: number;
  activeRadioName?: string;
  shoppingOpenCount?: number;
  onNavigate: (screen: ScreenId, announceText: string) => void;
  onQuickCall: (contact: Contact) => void;
  onLaunchApprovedApp?: (app: ApprovedAndroidApp) => void;
}

interface LauncherTileConfig {
  id: ScreenId;
  title: string;
  subtitle: string;
  icon: typeof Phone;
  bgClass: string;
  iconBgClass: string;
  subtitleClass: string;
  contrastBgClass: string;
  photoUrl?: string;
}

export function HomeScreen({
  settings,
  contacts,
  unreadMessages,
  photos,
  completedExercisesCount,
  totalExercisesCount,
  calendarSubtitle,
  remoteSupportActiveName,
  inTouchSubtitle,
  weather,
  deviceLocation,
  deviceStatus,
  timerSecondsLeft = 0,
  activeRadioName,
  shoppingOpenCount = 0,
  onNavigate,
  onQuickCall,
  onLaunchApprovedApp,
}: HomeScreenProps) {
  const quietNow = isQuietHoursNow(
    settings.quietHoursEnabled,
    settings.quietStartHour ?? 21,
    settings.quietEndHour ?? 7
  );
  const approvedApps = settings.approvedApps ?? [];
  const timerBadge =
    timerSecondsLeft > 0
      ? `${String(Math.floor(timerSecondsLeft / 60)).padStart(2, '0')}:${String(
          timerSecondsLeft % 60
        ).padStart(2, '0')}`
      : '';
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const primaryContactPhoto = contacts[0]?.photoUrl;
  const coverPhoto = photos[0]?.imageUrl;

  const allTiles: LauncherTileConfig[] = [
    {
      id: 'phone',
      title: 'Anrufen',
      subtitle: `${contacts.length} Kontakte`,
      icon: Phone,
      bgClass: 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-[#7356B8]',
      iconBgClass: 'bg-white/20 text-white',
      subtitleClass: 'text-white/95',
      contrastBgClass: 'bg-[#111111] hover:bg-[#1E1E1E] text-white border-[#FFE600]',
      photoUrl: primaryContactPhoto,
    },
    {
      id: 'messages',
      title: 'Nachrichten',
      subtitle:
        unreadMessages === 0
          ? 'Alles gelesen'
          : unreadMessages === 1
            ? '1 neue Nachricht'
            : `${unreadMessages} neue Nachrichten`,
      icon: MessageSquare,
      bgClass: 'bg-[#43535A] hover:bg-[#36444A] text-white border-[#36444A]',
      iconBgClass: 'bg-white/15 text-[#F4B070]',
      subtitleClass: 'text-white/90',
      contrastBgClass: 'bg-[#111111] hover:bg-[#1E1E1E] text-white border-[#FFE600]',
      photoUrl: contacts[1]?.photoUrl,
    },
    {
      id: 'photos',
      title: 'Fotos',
      subtitle: `${photos.length} Bilder ansehen`,
      icon: Images,
      bgClass: 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-[#D98F4A]',
      iconBgClass: 'bg-[#43535A]/15 text-[#43535A]',
      subtitleClass: 'text-[#43535A]/90 font-bold',
      contrastBgClass: 'bg-[#111111] hover:bg-[#1E1E1E] text-white border-[#FFE600]',
      photoUrl: coverPhoto,
    },
    {
      id: 'wellness',
      title: 'Gesundheit',
      subtitle:
        completedExercisesCount === 0
          ? 'Einfache Übungen'
          : `${completedExercisesCount} von ${totalExercisesCount} Übungen`,
      icon: HeartPulse,
      bgClass: 'bg-[#5A7B6F] hover:bg-[#4B685D] text-white border-[#4B685D]',
      iconBgClass: 'bg-white/20 text-white',
      subtitleClass: 'text-white/95',
      contrastBgClass: 'bg-[#111111] hover:bg-[#1E1E1E] text-white border-[#FFE600]',
      photoUrl: ASSET_IMAGES.exerciseShoulders,
    },
    {
      id: 'camera',
      title: 'Kamera',
      subtitle: 'Foto machen',
      icon: Camera,
      bgClass: 'bg-[#7356B8] hover:bg-[#6145A6] text-white border-[#6145A6]',
      iconBgClass: 'bg-white/20 text-white',
      subtitleClass: 'text-white/95',
      contrastBgClass: 'bg-[#111111] hover:bg-[#1E1E1E] text-white border-[#FFE600]',
    },
    {
      id: 'flashlight',
      title: 'Taschenlampe',
      subtitle: 'Helles Licht',
      icon: Flashlight,
      bgClass: 'bg-[#36444A] hover:bg-[#2A353A] text-white border-[#2A353A]',
      iconBgClass: 'bg-white/15 text-[#F4B070]',
      subtitleClass: 'text-white/90',
      contrastBgClass: 'bg-[#111111] hover:bg-[#1E1E1E] text-white border-[#FFE600]',
    },
  ];

  const visibleTiles = allTiles.slice(0, settings.tileCount);
  const speedDialContacts = contacts.slice(0, 3);

  return (
    <div className="flex flex-col gap-5 sm:gap-6">
      {/* Compact Android Live Status Bar: Weather + GPS City + Battery + Wi-Fi */}
      <button
        type="button"
        onClick={() => onNavigate('weather', 'Wetter, Standort und Android-Gerätestatus öffnen')}
        className={`senior-tactile w-full rounded-3xl px-4 sm:px-6 py-3.5 sm:py-4 flex flex-wrap items-center justify-between gap-3 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
              tokens.isContrast
                ? 'bg-[#FFE600] text-black'
                : 'bg-[#F4B070]/35 text-[#43535A] border border-[#F4B070]'
            }`}
          >
            {weather ? (
              <WeatherGlyph kind={weather.kind} className="w-7 h-7" />
            ) : (
              <CloudSun className="w-7 h-7" strokeWidth={2.3} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className={`font-display text-lg sm:text-xl font-extrabold leading-tight truncate ${tokens.textPrimary}`}>
              {weather
                ? `${weather.temperature}°C · ${weather.description}`
                : 'Wetter & Standort (GPS)'}
            </div>
            <div className={`text-sm sm:text-base font-bold truncate flex items-center gap-1.5 ${tokens.textSecondary}`}>
              <MapPin className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {deviceLocation?.city || weather?.locationLabel || 'Tippen für GPS, Wetter & Lautstärke'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {quietNow && (
            <span className="px-3 py-1.5 rounded-xl text-sm font-extrabold inline-flex items-center gap-1.5 bg-[#8D72CE] text-white">
              <Moon className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Nachtruhe</span>
            </span>
          )}
          {deviceStatus && deviceStatus.batteryLevel >= 0 && (
            <span
              className={`px-3 py-1.5 rounded-xl text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5 ${
                deviceStatus.batteryLevel <= 20 && !deviceStatus.isCharging
                  ? 'bg-[#B91C1C] text-white'
                  : tokens.surfaceSubtle
              }`}
            >
              {deviceStatus.isCharging ? (
                <BatteryCharging className="w-4 h-4 shrink-0" />
              ) : (
                <Battery className="w-4 h-4 shrink-0" />
              )}
              <span>{deviceStatus.batteryLevel}%</span>
            </span>
          )}
          {deviceStatus && (
            <span className={`px-3 py-1.5 rounded-xl text-sm sm:text-base font-extrabold inline-flex items-center gap-1.5 ${tokens.surfaceSubtle}`}>
              {deviceStatus.isOnline ? (
                <Wifi className="w-4 h-4 shrink-0 text-[#146C43]" />
              ) : (
                <WifiOff className="w-4 h-4 shrink-0 text-[#B91C1C]" />
              )}
              <span className="hidden sm:inline">
                {deviceStatus.isOnline
                  ? deviceStatus.networkType === 'cellular'
                    ? 'Mobil'
                    : 'WLAN'
                  : 'Offline'}
              </span>
            </span>
          )}
        </div>
      </button>

    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
      {/* Left / Primary Launcher Tiles */}
      <section aria-label="Hauptfunktionen" className="lg:col-span-7 flex flex-col gap-5">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Was möchten Sie tun?
          </h1>
          <span className={`text-base font-medium ${tokens.textSecondary}`}>
            {settings.tileCount} Haupt-Tasten
          </span>
        </div>

        <div
          className={`grid gap-3 sm:gap-5 ${
            settings.displayMode === 'text_only' && settings.fontScale === 'extra'
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-2'
          }`}
        >
          {visibleTiles.map((tile) => {
            const IconComponent = tile.icon;
            const tileColors = tokens.isContrast ? tile.contrastBgClass : tile.bgClass;

            if (settings.displayMode === 'text_only') {
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => onNavigate(tile.id, `${tile.title} öffnen`)}
                  className={`senior-tactile min-h-[152px] sm:min-h-[188px] rounded-3xl border-2 p-6 sm:p-7 flex flex-col items-start justify-between text-left cursor-pointer shadow-sm ${tileColors}`}
                >
                  <span className={textScale.tileTextOnly}>{tile.title}</span>
                  <span
                    className={`${textScale.tileSubtitle} ${
                      tokens.isContrast ? 'text-[#FFE600]' : tile.subtitleClass
                    }`}
                  >
                    {tile.subtitle}
                  </span>
                </button>
              );
            }

            if (settings.displayMode === 'photo_focus' && tile.photoUrl) {
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={() => onNavigate(tile.id, `${tile.title} öffnen`)}
                  className={`senior-tactile relative overflow-hidden min-h-[180px] sm:min-h-[216px] rounded-3xl border-2 text-left cursor-pointer shadow-sm ${
                    tokens.isContrast ? 'border-[#FFE600]' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <ResilientImage
                    src={tile.photoUrl}
                    alt={tile.title}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15"
                    aria-hidden="true"
                  />
                  <div className="relative z-10 h-full p-5 sm:p-6 flex flex-col justify-between">
                    <div className="w-12 h-12 rounded-2xl bg-black/60 text-white flex items-center justify-center border border-white/25">
                      <IconComponent className="w-7 h-7" strokeWidth={2.4} />
                    </div>
                    <div>
                      <div className={`${textScale.tileTitle} text-white`}>
                        {tile.title}
                      </div>
                      <div className={`${textScale.tileSubtitle} text-white/90 mt-1`}>
                        {tile.subtitle}
                      </div>
                    </div>
                  </div>
                </button>
              );
            }

            // Default: photo_text (or photo_focus fallback for tiles without a photo)
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => onNavigate(tile.id, `${tile.title} öffnen`)}
                className={`senior-tactile min-h-[156px] sm:min-h-[196px] rounded-3xl border-2 p-4 sm:p-7 flex flex-col items-start justify-between text-left cursor-pointer shadow-sm min-w-0 overflow-hidden ${tileColors}`}
              >
                <div className="w-full flex items-center justify-between gap-2 sm:gap-3">
                  <div
                    className={`w-14 h-14 sm:w-18 sm:h-18 rounded-2xl flex items-center justify-center shrink-0 ${
                      tokens.isContrast
                        ? 'bg-[#FFE600] text-black'
                        : tile.iconBgClass
                    }`}
                  >
                    <IconComponent className="w-8 h-8 sm:w-10 sm:h-10" strokeWidth={2.3} />
                  </div>
                  {(tile.id === 'photos' || tile.id === 'wellness') && tile.photoUrl && (
                    <ResilientImage
                      src={tile.photoUrl}
                      alt={`Vorschau ${tile.title}`}
                      className={`w-14 h-14 sm:w-20 sm:h-16 rounded-2xl object-cover border-2 shrink-0 ${
                        tile.id === 'photos' && !tokens.isContrast
                          ? 'border-[#43535A]/30'
                          : 'border-white/40'
                      }`}
                    />
                  )}
                </div>

                <div className="mt-3 sm:mt-4 w-full min-w-0">
                  <div className={textScale.tileTitle}>{tile.title}</div>
                  <div
                    className={`${textScale.tileSubtitle} mt-1 ${
                      tokens.isContrast ? 'text-[#FFE600]' : tile.subtitleClass
                    }`}
                  >
                    {tile.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Right / Speed Dial Family & Emergency */}
      <aside aria-label="Familie und Notruf" className="lg:col-span-5 flex flex-col gap-5">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Familie direkt anrufen
          </h2>
          <span className={`text-base font-medium ${tokens.textSecondary}`}>
            1 Tippen
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {speedDialContacts.map((contact) => {
            if (settings.displayMode === 'text_only') {
              return (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => onQuickCall(contact)}
                  className={`senior-tactile min-h-[104px] rounded-3xl p-6 flex items-center justify-between gap-4 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
                >
                  <div>
                    <div className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                      {contact.name}
                    </div>
                    <div className={`${textScale.tileSubtitle} ${tokens.textSecondary} mt-0.5`}>
                      {contact.relation} · {contact.phone}
                    </div>
                  </div>
                  <span
                    className={`px-5 py-3 rounded-2xl text-xl font-bold whitespace-nowrap shrink-0 ${
                      tokens.isContrast
                        ? 'bg-[#FFE600] text-black'
                        : 'bg-[#8D72CE] text-white'
                    }`}
                  >
                    Anrufen
                  </span>
                </button>
              );
            }

            return (
              <button
                key={contact.id}
                type="button"
                onClick={() => onQuickCall(contact)}
                className={`senior-tactile rounded-3xl p-4 sm:p-5 flex items-center gap-4 sm:gap-5 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
              >
                <ResilientImage
                  src={contact.photoUrl}
                  alt={`Foto von ${contact.name}`}
                  fallbackLabel={contact.initials}
                  fallbackColor={contact.accentColor}
                  className={`rounded-2xl object-cover shrink-0 border-2 ${
                    settings.displayMode === 'photo_focus'
                      ? 'w-24 h-24 sm:w-28 sm:h-28'
                      : 'w-20 h-20 sm:w-24 sm:h-24'
                  } ${tokens.isContrast ? 'border-[#FFE600]' : 'border-slate-200 dark:border-slate-700'}`}
                />
                <div className="min-w-0 flex-1">
                  <div className={`${textScale.tileTitle} ${tokens.textPrimary} truncate`}>
                    {contact.name}
                  </div>
                  <div className={`${textScale.tileSubtitle} ${tokens.textSecondary} mt-0.5`}>
                    {contact.relation}
                  </div>
                  <div
                    className={`mt-2 inline-flex items-center gap-2 font-bold text-lg ${
                      tokens.isContrast
                        ? 'text-[#FFE600]'
                        : 'text-[#6B4FB3] dark:text-[#C5B3EE]'
                    }`}
                  >
                    <Phone className="w-5 h-5 shrink-0" strokeWidth={2.5} />
                    <span>Jetzt anrufen</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Practical Everyday Android Tools (2x2 clean grid) */}
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Alltags-Helfer
            </h2>
            <span className={`text-base font-medium ${tokens.textSecondary}`}>
              Schnell-Werkzeuge
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('magnifier', 'Digitale Lupe öffnen')}
              className={`senior-tactile w-full min-h-[104px] rounded-3xl p-4 flex flex-col justify-between gap-2 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
            >
              <div className="w-11 h-11 rounded-2xl bg-[#8D72CE] text-white flex items-center justify-center shrink-0">
                <Search className="w-6 h-6" strokeWidth={2.5} />
              </div>
              <div>
                <div className={`font-display text-lg sm:text-xl font-extrabold leading-tight ${tokens.textPrimary}`}>
                  Lupe
                </div>
                <div className={`text-sm font-bold leading-snug ${tokens.textSecondary}`}>
                  Groß lesen
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('timer', 'Küchen-Timer und Wecker öffnen')}
              className={`senior-tactile w-full min-h-[104px] rounded-3xl p-4 flex flex-col justify-between gap-2 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="w-11 h-11 rounded-2xl bg-[#F4B070] text-[#43535A] flex items-center justify-center shrink-0">
                  <Timer className="w-6 h-6" strokeWidth={2.5} />
                </div>
                {timerBadge && (
                  <span className="px-2.5 py-1 rounded-xl bg-[#8D72CE] text-white text-sm font-extrabold tabular-nums">
                    {timerBadge}
                  </span>
                )}
              </div>
              <div>
                <div className={`font-display text-lg sm:text-xl font-extrabold leading-tight ${tokens.textPrimary}`}>
                  Timer & Wecker
                </div>
                <div className={`text-sm font-bold leading-snug ${tokens.textSecondary}`}>
                  {timerBadge ? `Läuft: ${timerBadge}` : 'Küche & Wecker'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('notes', 'Einkaufsliste und Sprachnotizen öffnen')}
              className={`senior-tactile w-full min-h-[104px] rounded-3xl p-4 flex flex-col justify-between gap-2 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
            >
              <div className="w-11 h-11 rounded-2xl bg-[#5A7B6F] text-white flex items-center justify-center shrink-0">
                <ShoppingBasket className="w-6 h-6" strokeWidth={2.5} />
              </div>
              <div>
                <div className={`font-display text-lg sm:text-xl font-extrabold leading-tight ${tokens.textPrimary}`}>
                  Einkauf & Notiz
                </div>
                <div className={`text-sm font-bold leading-snug ${tokens.textSecondary}`}>
                  {shoppingOpenCount > 0 ? `${shoppingOpenCount} Artikel offen` : 'Per Sprache'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('radio', 'Radio und Hör-Ecke öffnen')}
              className={`senior-tactile w-full min-h-[104px] rounded-3xl p-4 flex flex-col justify-between gap-2 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
            >
              <div className="w-11 h-11 rounded-2xl bg-[#43535A] text-[#F4B070] flex items-center justify-center shrink-0">
                <Radio className="w-6 h-6" strokeWidth={2.5} />
              </div>
              <div>
                <div className={`font-display text-lg sm:text-xl font-extrabold leading-tight ${tokens.textPrimary}`}>
                  Radio
                </div>
                <div className={`text-sm font-bold leading-snug truncate ${tokens.textSecondary}`}>
                  {activeRadioName ? `Läuft: ${activeRadioName}` : 'Lieblingssender'}
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Caregiver-Approved Android Apps (Whitelist) */}
        {approvedApps.length > 0 && onLaunchApprovedApp && (
          <div className="flex flex-col gap-3">
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Meine Apps
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {approvedApps.map((app) => (
                <button
                  key={app.packageName}
                  type="button"
                  onClick={() => onLaunchApprovedApp(app)}
                  className={`senior-tactile w-full min-h-[72px] rounded-3xl px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
                >
                  <span className={`font-display text-xl font-extrabold truncate ${tokens.textPrimary}`}>
                    {app.label}
                  </span>
                  <ExternalLink className="w-5 h-5 shrink-0 text-[#8D72CE]" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Milo KI-Helfer Prominent Card */}
        <button
          type="button"
          onClick={() => onNavigate('assistant', 'Milo KI-Helfer öffnen')}
          className={`senior-tactile w-full min-h-[92px] rounded-3xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-4 text-left cursor-pointer border-2 min-w-0 ${
            tokens.isContrast
              ? 'bg-[#111111] text-white border-[#FFE600] hover:bg-[#1E1E1E]'
              : 'bg-[#F3EFFB] hover:bg-[#E8E0F7] text-[#43535A] border-[#8D72CE] dark:bg-[#2B243B] dark:text-[#F8F7F4] dark:border-[#A68EE0]'
          }`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white flex items-center justify-center p-1.5 border border-[#DDD8CE] shrink-0">
              <img
                src={ASSET_IMAGES.logo}
                alt="Milo KI-Helfer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                Milo KI-Helfer
              </div>
              <div className={`text-sm sm:text-lg font-bold leading-snug line-clamp-2 ${tokens.textSecondary}`}>
                Fragen stellen, Briefe vorlesen & Betrug prüfen
              </div>
            </div>
          </div>
          <span className="text-base sm:text-lg font-extrabold text-[#6B4FB3] dark:text-[#C5B3EE] whitespace-nowrap shrink-0">
            Fragen
          </span>
        </button>

        {/* Weather, GPS Location & Android Device Controls Button */}
        <button
          type="button"
          onClick={() => onNavigate('weather', 'Wetter, Standort und Android-Funktionen öffnen')}
          className={`senior-tactile w-full min-h-[88px] rounded-3xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-4 text-left cursor-pointer min-w-0 ${tokens.surface} ${tokens.surfaceHover}`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div
              className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                tokens.isContrast
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[#F4B070] text-[#43535A]'
              }`}
            >
              {weather ? (
                <WeatherGlyph kind={weather.kind} className="w-7 h-7 sm:w-8 sm:h-8" />
              ) : (
                <CloudSun className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.4} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                Wetter & Ort (GPS)
              </div>
              <div className={`text-sm sm:text-lg leading-snug line-clamp-2 ${tokens.textSecondary}`}>
                {weather
                  ? `${weather.temperature}°C · ${weather.description}${weather.locationLabel ? ` in ${weather.locationLabel}` : ''}`
                  : 'Wetter, Wo bin ich?, Akku & Lautstärke'}
              </div>
            </div>
          </div>
          <span className="text-base sm:text-lg font-extrabold whitespace-nowrap shrink-0">
            Öffnen
          </span>
        </button>

        {/* Calendar & All Reminders Button */}
        <button
          type="button"
          onClick={() => onNavigate('schedule', 'Kalender und alle Erinnerungen öffnen')}
          className={`senior-tactile w-full min-h-[88px] rounded-3xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-4 text-left cursor-pointer min-w-0 ${tokens.surface} ${tokens.surfaceHover}`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div
              className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                tokens.isContrast
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[#8D72CE] text-white'
              }`}
            >
              <CalendarDays className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                Kalender
              </div>
              <div className={`text-sm sm:text-lg leading-snug line-clamp-2 ${tokens.textSecondary}`}>
                {calendarSubtitle || 'Alle Termine & Erinnerungen'}
              </div>
            </div>
          </div>
          <span className="text-base sm:text-lg font-extrabold whitespace-nowrap shrink-0">
            Öffnen
          </span>
        </button>

        {/* Memory Daily AI Call & Reminders Button */}
        <button
          type="button"
          onClick={() => onNavigate('intouch', 'Memory täglicher Anruf und Erinnerungen öffnen')}
          className={`senior-tactile w-full min-h-[92px] rounded-3xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-4 text-left cursor-pointer border-2 min-w-0 ${
            tokens.isContrast
              ? 'bg-[#111111] text-white border-[#FFE600] hover:bg-[#1E1E1E]'
              : 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-[#D98F4A]'
          }`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div
              className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                tokens.isContrast
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[#43535A]/15 text-[#43535A]'
              }`}
            >
              <MessageCircleHeart className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                Memory
              </div>
              <div
                className={`text-sm sm:text-lg font-bold leading-snug line-clamp-2 ${
                  tokens.isContrast ? 'text-[#FFE600]' : 'text-[#43535A]/90'
                }`}
              >
                {inTouchSubtitle || '24/7 Gespräch & Erinnerungen'}
              </div>
            </div>
          </div>
          <span className="text-base sm:text-lg font-extrabold whitespace-nowrap shrink-0">
            Anrufen
          </span>
        </button>

        {/* Remote Support / Fernhilfe Button */}
        <button
          type="button"
          onClick={() => onNavigate('support', 'Fernhilfe und Bildschirm teilen öffnen')}
          className={`senior-tactile w-full min-h-[88px] rounded-3xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3 sm:gap-4 text-left cursor-pointer min-w-0 ${
            remoteSupportActiveName
              ? tokens.isContrast
                ? 'bg-[#FFE600] text-black border-2 border-[#FFE600]'
                : 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
              : `${tokens.surface} ${tokens.surfaceHover}`
          }`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div
              className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                remoteSupportActiveName
                  ? tokens.isContrast
                    ? 'bg-black text-[#FFE600]'
                    : 'bg-white/20 text-white'
                  : tokens.isContrast
                    ? 'bg-[#FFE600] text-black'
                    : 'bg-[#8D72CE] text-white'
              }`}
            >
              <HandHelping className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
                Fernhilfe
              </div>
              <div
                className={`text-sm sm:text-lg leading-snug line-clamp-2 ${
                  remoteSupportActiveName
                    ? tokens.isContrast
                      ? 'text-black/85 font-bold'
                      : 'text-white/95'
                    : tokens.textSecondary
                }`}
              >
                {remoteSupportActiveName
                  ? `Aktiv mit ${remoteSupportActiveName}`
                  : 'Bildschirm teilen & helfen lassen'}
              </div>
            </div>
          </div>
          <span className="text-base sm:text-lg font-extrabold whitespace-nowrap shrink-0">
            Öffnen
          </span>
        </button>

        {/* Dedicated Unmistakable Emergency Button */}
        <button
          type="button"
          onClick={() => onNavigate('emergency', 'Notruf und Hilfe öffnen')}
          className={`senior-tactile w-full min-h-[92px] rounded-3xl border-2 px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3 sm:gap-4 text-left cursor-pointer shadow-sm min-w-0 ${
            tokens.isContrast
              ? 'bg-[#B91C1C] text-white border-[#FFE600] hover:bg-[#991B1B]'
              : 'bg-[#B91C1C] text-white border-[#991B1B] hover:bg-[#991B1B]'
          }`}
        >
          <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-8 h-8 sm:w-9 sm:h-9 text-white" strokeWidth={2.4} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
                Notruf 112
              </div>
              <div className="text-sm sm:text-lg text-white/90 leading-snug">
                Hilfe rufen & Notfallpass
              </div>
            </div>
          </div>
          <span className="text-lg sm:text-xl font-extrabold whitespace-nowrap shrink-0">
            Öffnen
          </span>
        </button>
      </aside>
    </div>
    </div>
  );
}
