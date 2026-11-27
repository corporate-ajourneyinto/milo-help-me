import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryWarning,
  BellRing,
  HandHelping,
  Home,
  Lock,
  MousePointerClick,
  Radio,
  SlidersHorizontal,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ASSET_IMAGES,
  INITIAL_CONTACTS,
  INITIAL_CONVERSATIONS,
  INITIAL_EMERGENCY_PASS,
  INITIAL_PHOTOS,
  INITIAL_SCHEDULE,
  INITIAL_SETTINGS,
  INITIAL_WELLNESS_PROGRESS,
  WELLNESS_EXERCISES,
} from './data/initialData';
import {
  AlbumPhoto,
  ApprovedAndroidApp,
  Contact,
  Conversation,
  EmergencyPass,
  LauncherSettings,
  RadioStation,
  ScheduleItem,
  ScreenId,
  SeniorAlarm,
  ShoppingItem,
  TileDisplayMode,
  VoiceNote,
  WellnessProgress,
} from './types/launcher';
import { INITIAL_INTOUCH_STATE } from './data/intouchData';
import {
  FamilyStory,
  InTouchReminder,
  InTouchState,
  InTouchVoice,
} from './types/intouch';
import { RemoteControlAction, SharedSeniorSnapshot } from './types/remoteSupport';
import { playTactileTone, speakGerman } from './utils/speech';
import { getTextScale, getThemeTokens } from './utils/themeClasses';
import { useRemoteSupport } from './hooks/useRemoteSupport';
import { HomeScreen } from './components/HomeScreen';
import { PhoneScreen } from './components/PhoneScreen';
import { MessagesScreen } from './components/MessagesScreen';
import { PhotosScreen } from './components/PhotosScreen';
import { CameraScreen } from './components/CameraScreen';
import { FlashlightScreen } from './components/FlashlightScreen';
import { WeatherLocationScreen } from './components/WeatherLocationScreen';
import { MagnifierScreen } from './components/MagnifierScreen';
import { TimerAlarmScreen } from './components/TimerAlarmScreen';
import { NotesShoppingScreen } from './components/NotesShoppingScreen';
import { DEFAULT_RADIO_STATIONS, RadioScreen } from './components/RadioScreen';
import { ScheduleScreen } from './components/ScheduleScreen';
import {
  DeviceLocation,
  DeviceStatus,
  getCurrentDeviceLocation,
  getDeviceStatus,
  launchAndroidApp,
  loadCachedLocation,
  playFindPhoneRing,
} from './utils/nativeDevice';
import {
  fetchLiveWeather,
  loadCachedWeather,
  WeatherSnapshot,
} from './utils/weatherApi';
import { WellnessScreen } from './components/WellnessScreen';
import { InTouchScreen } from './components/InTouchScreen';
import { MiloAssistantScreen } from './components/MiloAssistantScreen';
import { ReminderCallOverlay } from './components/ReminderCallOverlay';
import { RemoteSupportScreen } from './components/RemoteSupportScreen';
import { EmergencyScreen } from './components/EmergencyScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { SettingsPinModal } from './components/SettingsPinModal';

const STORAGE_KEYS = {
  settings: 'milohelp_settings_v1',
  contacts: 'milohelp_contacts_v1',
  conversations: 'milohelp_conversations_v1',
  photos: 'milohelp_photos_v1',
  schedule: 'milohelp_schedule_v1',
  emergencyPass: 'milohelp_emergency_v1',
  wellness: 'milohelp_wellness_v1',
  inTouch: 'milohelp_intouch_v1',
  shopping: 'milohelp_shopping_v1',
  notes: 'milohelp_notes_v1',
  alarms: 'milohelp_alarms_v1',
  radioStations: 'milohelp_radio_v1',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw =
      window.localStorage.getItem(key) ??
      window.localStorage.getItem(key.replace(/^milohelp_/, 'klarstart_'));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface ActiveCallTarget {
  name: string;
  relation: string;
  phone: string;
  photoUrl?: string;
  initials: string;
  accentColor: string;
}

function getInitialInviteCode(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('fernhilfe') || '').replace(/\D/g, '');
    return code.length === 6 ? code : '';
  } catch {
    return '';
  }
}

export default function App() {
  const [initialInviteCode] = useState<string>(() => getInitialInviteCode());
  const [screen, setScreen] = useState<ScreenId>(() =>
    getInitialInviteCode() ? 'support' : 'home'
  );
  const [now, setNow] = useState<Date>(() => new Date());

  const [settings, setSettings] = useState<LauncherSettings>(() => ({
    ...INITIAL_SETTINGS,
    ...loadFromStorage(STORAGE_KEYS.settings, INITIAL_SETTINGS),
  }));
  const [contacts, setContacts] = useState<Contact[]>(() =>
    loadFromStorage(STORAGE_KEYS.contacts, INITIAL_CONTACTS)
  );
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    loadFromStorage(STORAGE_KEYS.conversations, INITIAL_CONVERSATIONS)
  );
  const [photos, setPhotos] = useState<AlbumPhoto[]>(() =>
    loadFromStorage(STORAGE_KEYS.photos, INITIAL_PHOTOS)
  );
  const [schedule, setSchedule] = useState<ScheduleItem[]>(() =>
    loadFromStorage(STORAGE_KEYS.schedule, INITIAL_SCHEDULE)
  );
  const [emergencyPass, setEmergencyPass] = useState<EmergencyPass>(() =>
    loadFromStorage(STORAGE_KEYS.emergencyPass, INITIAL_EMERGENCY_PASS)
  );
  const [wellnessProgress, setWellnessProgress] = useState<WellnessProgress>(() =>
    loadFromStorage(STORAGE_KEYS.wellness, INITIAL_WELLNESS_PROGRESS)
  );
  const [inTouch, setInTouch] = useState<InTouchState>(() =>
    loadFromStorage(STORAGE_KEYS.inTouch, INITIAL_INTOUCH_STATE)
  );
  const [incomingReminder, setIncomingReminder] = useState<InTouchReminder | null>(
    null
  );

  const [pendingConfirmContact, setPendingConfirmContact] = useState<Contact | null>(
    null
  );
  const [activeCallTarget, setActiveCallTarget] = useState<ActiveCallTarget | null>(
    null
  );

  // Android native device status, GPS location & live weather
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus>({
    batteryLevel: -1,
    isCharging: false,
    networkType: 'wifi',
    isOnline: true,
    mediaVolume: -1,
    ringVolume: -1,
    brightnessPercent: 75,
    hasFlash: false,
    torchOn: false,
    findRingActive: false,
  });
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocation | null>(() =>
    loadCachedLocation()
  );
  const [weather, setWeather] = useState<WeatherSnapshot | null>(() =>
    loadCachedWeather()
  );
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState('');

  // Shopping list, voice notes, built-in alarms, kitchen timer, radio & low-battery alert
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(() =>
    loadFromStorage(STORAGE_KEYS.shopping, [
      { id: 'shop-1', text: 'Milch', checked: false },
      { id: 'shop-2', text: 'Vollkornbrot', checked: false },
      { id: 'shop-3', text: 'Äpfel', checked: false },
    ])
  );
  const [voiceNotes, setVoiceNotes] = useState<VoiceNote[]>(() =>
    loadFromStorage(STORAGE_KEYS.notes, [])
  );
  const [alarms, setAlarms] = useState<SeniorAlarm[]>(() =>
    loadFromStorage(STORAGE_KEYS.alarms, [
      { id: 'alarm-1', time: '08:00', label: 'Aufstehen & Tabletten', enabled: false },
    ])
  );
  const [radioStations, setRadioStations] = useState<RadioStation[]>(() =>
    loadFromStorage(STORAGE_KEYS.radioStations, DEFAULT_RADIO_STATIONS)
  );

  // Global Kitchen Timer & Alarm Alert State
  const [timerSecondsLeft, setTimerSecondsLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerLabel, setTimerLabel] = useState('');
  const [ringingAlert, setRingingAlert] = useState<string | null>(null);
  const lastFiredAlarmMinuteRef = useRef('');

  // Global Find-My-Phone Ring & Low-Battery Warning
  const [findRingActive, setFindRingActive] = useState(false);
  const [lowBatteryDismissed, setLowBatteryDismissed] = useState(false);
  const lowBatterySpokenRef = useRef(false);

  // Global Internet Radio Player
  const radioAudioRef = useRef<HTMLAudioElement | null>(null);
  const [activeStationId, setActiveStationId] = useState<string | null>(null);
  const [radioLoading, setRadioLoading] = useState(false);
  const [radioError, setRadioError] = useState('');
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.shopping, JSON.stringify(shoppingItems));
    } catch {}
  }, [shoppingItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(voiceNotes));
    } catch {}
  }, [voiceNotes]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.alarms, JSON.stringify(alarms));
    } catch {}
  }, [alarms]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.radioStations, JSON.stringify(radioStations));
    } catch {}
  }, [radioStations]);

  const handleTriggerFindRing = useCallback(async (enabled: boolean) => {
    const active = await playFindPhoneRing(enabled);
    setFindRingActive(active);
    setDeviceStatus((prev) => ({ ...prev, findRingActive: active }));
    if (active) {
      speakGerman('Ihr Handy klingelt, damit Sie es leicht finden können.');
    }
  }, []);

  const handleStopRadio = useCallback(() => {
    if (radioAudioRef.current) {
      radioAudioRef.current.pause();
      radioAudioRef.current.src = '';
    }
    setActiveStationId(null);
    setRadioLoading(false);
    setRadioError('');
    setSleepMinutesLeft(null);
  }, []);

  const handlePlayRadioStation = useCallback((station: RadioStation) => {
    setRadioError('');
    setRadioLoading(true);
    setActiveStationId(station.id);
    if (!radioAudioRef.current) {
      radioAudioRef.current = new Audio();
      radioAudioRef.current.preload = 'none';
    }
    const audio = radioAudioRef.current;
    audio.onplaying = () => setRadioLoading(false);
    audio.onerror = () => {
      setRadioLoading(false);
      setRadioError(
        `Der Sender „${station.name}“ konnte gerade nicht geladen werden. Bitte prüfen Sie das Internet oder wählen Sie einen anderen Sender.`
      );
      setActiveStationId(null);
    };
    audio.src = station.streamUrl;
    void audio.play().catch(() => {
      setRadioLoading(false);
      setRadioError(
        `Wiedergabe für „${station.name}“ wurde blockiert. Bitte noch einmal auf den Sender tippen.`
      );
    });
  }, []);

  useEffect(() => {
    return () => {
      if (radioAudioRef.current) {
        radioAudioRef.current.pause();
        radioAudioRef.current.src = '';
      }
      void playFindPhoneRing(false);
    };
  }, []);

  // Radio sleep timer countdown (ticks every minute)
  useEffect(() => {
    if (sleepMinutesLeft === null || !activeStationId) return;
    if (sleepMinutesLeft <= 0) {
      handleStopRadio();
      speakGerman('Der Schlaf-Timer hat das Radio sanft ausgeschaltet.');
      return;
    }
    const t = window.setTimeout(() => {
      setSleepMinutesLeft((m) => (m === null ? null : m - 1));
    }, 60_000);
    return () => window.clearTimeout(t);
  }, [sleepMinutesLeft, activeStationId, handleStopRadio]);

  // Global Kitchen Timer countdown
  useEffect(() => {
    if (!timerRunning || timerSecondsLeft <= 0) return;
    const t = window.setInterval(() => {
      setTimerSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setRingingAlert(timerLabel || 'Ihr Küchen-Timer ist abgelaufen!');
          void playFindPhoneRing(true);
          speakGerman(`Achtung: ${timerLabel || 'Ihr Timer'} ist abgelaufen!`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [timerRunning, timerSecondsLeft, timerLabel]);

  // Built-in Milo Alarm minute check
  useEffect(() => {
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (lastFiredAlarmMinuteRef.current === hhmm) return;
    const due = alarms.find((a) => a.enabled && a.time === hhmm);
    if (due) {
      lastFiredAlarmMinuteRef.current = hhmm;
      setRingingAlert(`Wecker ${due.time} Uhr: ${due.label}`);
      void playFindPhoneRing(true);
      speakGerman(`Guten Tag! Es ist ${due.time} Uhr. Ihr Wecker klingelt für: ${due.label}.`);
    }
  }, [now, alarms]);

  // Low-battery gentle voice warning (< 15% and unplugged)
  useEffect(() => {
    const low =
      deviceStatus.batteryLevel >= 0 &&
      deviceStatus.batteryLevel <= 15 &&
      !deviceStatus.isCharging;
    if (low && !lowBatterySpokenRef.current) {
      lowBatterySpokenRef.current = true;
      setLowBatteryDismissed(false);
      speakGerman(
        `Hinweis: Ihr Akku hat nur noch ${deviceStatus.batteryLevel} Prozent. Bitte stecken Sie das Handy bald ans Ladegerät.`
      );
    } else if (!low) {
      lowBatterySpokenRef.current = false;
    }
  }, [deviceStatus.batteryLevel, deviceStatus.isCharging]);

  const refreshDeviceStatus = useCallback(async () => {
    const status = await getDeviceStatus();
    setDeviceStatus(status);
  }, []);

  const refreshLocationAndWeather = useCallback(async () => {
    setWeatherLoading(true);
    setWeatherError('');
    try {
      const [status, loc] = await Promise.all([
        getDeviceStatus(),
        getCurrentDeviceLocation(),
      ]);
      setDeviceStatus(status);
      setDeviceLocation(loc);
      const placeLabel = loc.city || loc.formattedAddress || 'Aktueller Standort';
      try {
        const snap = await fetchLiveWeather(loc.latitude, loc.longitude, placeLabel);
        setWeather(snap);
      } catch (weatherErr) {
        setWeatherError(
          weatherErr instanceof Error
            ? weatherErr.message
            : 'Wetter konnte gerade nicht geladen werden.'
        );
      }
    } catch (locErr) {
      setWeatherError(
        locErr instanceof Error
          ? locErr.message
          : 'GPS-Standort konnte nicht ermittelt werden.'
      );
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDeviceStatus();
    const timer = window.setInterval(() => {
      void refreshDeviceStatus();
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [refreshDeviceStatus]);

  // Refresh cached location's weather silently on boot without triggering permission dialogs
  useEffect(() => {
    const cachedLoc = loadCachedLocation();
    if (!cachedLoc) return;
    const cachedWeather = loadCachedWeather();
    const stale = !cachedWeather || Date.now() - cachedWeather.fetchedAt > 20 * 60_000;
    if (!stale) return;
    const label = cachedLoc.city || cachedLoc.formattedAddress || 'Aktueller Standort';
    void fetchLiveWeather(cachedLoc.latitude, cachedLoc.longitude, label)
      .then((snap) => setWeather(snap))
      .catch(() => {
        // Silent background refresh
      });
  }, []);

  const weatherAutoFetchedRef = useRef(false);

  // Automatically fetch live GPS + weather once per visit to the Weather & Location screen
  useEffect(() => {
    if (screen !== 'weather') {
      weatherAutoFetchedRef.current = false;
      return;
    }
    if (weatherAutoFetchedRef.current) return;
    const isFresh =
      deviceLocation &&
      weather &&
      Date.now() - weather.fetchedAt < 5 * 60_000;
    if (!isFresh) {
      weatherAutoFetchedRef.current = true;
      void refreshLocationAndWeather();
    }
  }, [screen, deviceLocation, weather, refreshLocationAndWeather]);

  // Settings protection: 3-second hold + 4-digit caregiver PIN
  const [settingsHoldProgress, setSettingsHoldProgress] = useState(0);
  const [showPinModal, setShowPinModal] = useState(false);
  const [settingsLockHint, setSettingsLockHint] = useState('');
  const settingsHoldTimerRef = useRef<number | null>(null);
  const settingsHoldStartedAtRef = useRef<number | null>(null);
  const settingsLockHintTimerRef = useRef<number | null>(null);

  const clearSettingsHold = useCallback(() => {
    if (settingsHoldTimerRef.current !== null) {
      window.clearInterval(settingsHoldTimerRef.current);
      settingsHoldTimerRef.current = null;
    }
    settingsHoldStartedAtRef.current = null;
    setSettingsHoldProgress(0);
  }, []);

  const showHoldHintToast = useCallback(() => {
    setSettingsLockHint(
      'Für Angehörige geschützt: Bitte „Einrichten“ 3 Sekunden gedrückt halten.'
    );
    if (settingsLockHintTimerRef.current !== null) {
      window.clearTimeout(settingsLockHintTimerRef.current);
    }
    settingsLockHintTimerRef.current = window.setTimeout(() => {
      setSettingsLockHint('');
      settingsLockHintTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    return () => {
      clearSettingsHold();
      if (settingsLockHintTimerRef.current !== null) {
        window.clearTimeout(settingsLockHintTimerRef.current);
      }
    };
  }, [clearSettingsHold]);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark' || settings.theme === 'contrast') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Persist user data
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
      window.localStorage.setItem(STORAGE_KEYS.contacts, JSON.stringify(contacts));
      window.localStorage.setItem(
        STORAGE_KEYS.conversations,
        JSON.stringify(conversations)
      );
      window.localStorage.setItem(STORAGE_KEYS.photos, JSON.stringify(photos));
      window.localStorage.setItem(STORAGE_KEYS.schedule, JSON.stringify(schedule));
      window.localStorage.setItem(
        STORAGE_KEYS.emergencyPass,
        JSON.stringify(emergencyPass)
      );
      window.localStorage.setItem(
        STORAGE_KEYS.wellness,
        JSON.stringify(wellnessProgress)
      );
      window.localStorage.setItem(STORAGE_KEYS.inTouch, JSON.stringify(inTouch));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    settings,
    contacts,
    conversations,
    photos,
    schedule,
    emergencyPass,
    wellnessProgress,
    inTouch,
  ]);

  const inTouchRef = useRef(inTouch);
  useEffect(() => {
    inTouchRef.current = inTouch;
  }, [inTouch]);

  // Live clock + automatic scheduled InTouch reminder trigger
  useEffect(() => {
    const interval = window.setInterval(() => {
      const current = new Date();
      setNow(current);

      const hhmm = current.toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const todayKey = current.toISOString().slice(0, 10);

      const due = inTouchRef.current.reminders.find(
        (r) => r.enabled && r.time === hhmm && r.lastTriggeredDate !== todayKey
      );
      if (due) {
        setInTouch((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === due.id ? { ...r, lastTriggeredDate: todayKey } : r
          ),
        }));
        setIncomingReminder((existing) => existing ?? due);
      }
    }, 1000 * 15);
    return () => window.clearInterval(interval);
  }, []);

  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const timeString = useMemo(
    () =>
      now.toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    [now]
  );

  const dateString = useMemo(
    () =>
      now.toLocaleDateString('de-DE', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }),
    [now]
  );

  const unreadMessages = useMemo(
    () => conversations.reduce((sum, conv) => sum + conv.unread, 0),
    [conversations]
  );

  const triggerFeedback = (spoken?: string) => {
    playTactileTone(settings.soundFeedback);
    if (settings.speakAloud && spoken) {
      speakGerman(spoken);
    }
  };

  const navigateTo = (nextScreen: ScreenId, announceText: string) => {
    setScreen(nextScreen);
    if (nextScreen !== 'phone') {
      setPendingConfirmContact(null);
    }
    triggerFeedback(announceText);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestCall = (contact: Contact) => {
    setScreen('phone');
    if (settings.confirmBeforeCall) {
      setPendingConfirmContact(contact);
      triggerFeedback(`Möchten Sie ${contact.name} anrufen?`);
    } else {
      setPendingConfirmContact(null);
      setActiveCallTarget(contact);
      triggerFeedback(`${contact.name} wird angerufen`);
    }
  };

  const handleConfirmCall = () => {
    if (!pendingConfirmContact) return;
    const target = pendingConfirmContact;
    setPendingConfirmContact(null);
    setActiveCallTarget(target);
    triggerFeedback(`${target.name} wird angerufen`);
  };

  const handleStartDirectNumberCall = (numberStr: string) => {
    setActiveCallTarget({
      name: numberStr,
      relation: 'Telefonnummer',
      phone: numberStr,
      initials: '#',
      accentColor: '#146C43',
    });
    triggerFeedback(`Nummer ${numberStr} wird angerufen`);
  };

  const handleCallEmergency112 = () => {
    setScreen('phone');
    setPendingConfirmContact(null);
    setActiveCallTarget({
      name: 'Notruf 112',
      relation: 'Feuerwehr & Rettungsdienst',
      phone: '112',
      initials: '112',
      accentColor: '#B91C1C',
    });
    triggerFeedback('Notruf eins eins zwei wird gewählt');
  };

  const handleEndCall = () => {
    setActiveCallTarget(null);
    triggerFeedback('Gespräch beendet');
  };

  const handleSendMessage = (contactId: string, text: string) => {
    const time = new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setConversations((prev) => {
      const exists = prev.some((c) => c.contactId === contactId);
      if (!exists) {
        return [
          ...prev,
          {
            contactId,
            unread: 0,
            messages: [{ id: `msg-${Date.now()}`, sender: 'me', text, time }],
          },
        ];
      }
      return prev.map((c) =>
        c.contactId === contactId
          ? {
              ...c,
              unread: 0,
              messages: [
                ...c.messages,
                { id: `msg-${Date.now()}`, sender: 'me', text, time },
              ],
            }
          : c
      );
    });
  };

  const handleMarkRead = (contactId: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.contactId === contactId ? { ...c, unread: 0 } : c))
    );
  };

  const handleSavePhoto = (photo: AlbumPhoto) => {
    setPhotos((prev) => [photo, ...prev]);
  };

  const handleToggleSchedule = (id: string) => {
    setSchedule((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextDone = !item.completed;
        triggerFeedback(
          nextDone ? `${item.title} als erledigt markiert` : `${item.title} wieder offen`
        );
        return { ...item, completed: nextDone };
      })
    );
  };

  const handleAddScheduleItem = (item: Omit<ScheduleItem, 'id' | 'completed'>) => {
    setSchedule((prev) =>
      [...prev, { ...item, id: `s-${Date.now()}`, completed: false }].sort((a, b) =>
        a.time.localeCompare(b.time)
      )
    );
  };

  const handleDeleteScheduleItem = (id: string) => {
    setSchedule((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSetPrimaryEmergencyContact = (id: string) => {
    setContacts((prev) =>
      prev.map((c) => ({ ...c, isEmergencyPrimary: c.id === id }))
    );
  };

  const handleExportBackup = (): string => {
    return JSON.stringify(
      {
        app: 'Milo Help.me',
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
        contacts,
        schedule,
        emergencyPass,
        inTouch,
      },
      null,
      2
    );
  };

  const handleImportBackup = (jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return false;
      if (parsed.settings && typeof parsed.settings === 'object') {
        setSettings({
          ...INITIAL_SETTINGS,
          ...(parsed.settings as Partial<LauncherSettings>),
        });
      }
      if (Array.isArray(parsed.contacts) && parsed.contacts.length > 0) {
        setContacts(parsed.contacts as Contact[]);
      }
      if (Array.isArray(parsed.schedule)) {
        setSchedule(parsed.schedule as ScheduleItem[]);
      }
      if (parsed.emergencyPass && typeof parsed.emergencyPass === 'object') {
        setEmergencyPass(parsed.emergencyPass as EmergencyPass);
      }
      if (parsed.inTouch && typeof parsed.inTouch === 'object') {
        setInTouch(parsed.inTouch as InTouchState);
      }
      triggerFeedback('Sicherung wiederhergestellt');
      return true;
    } catch {
      return false;
    }
  };

  const handleUpdateSettings = (partial: Partial<LauncherSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  };

  const handleAddContact = (name: string, relation: string, phone: string) => {
    const initials = name
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const newContact: Contact = {
      id: `c-${Date.now()}`,
      name,
      relation,
      phone,
      initials: initials || 'KO',
      accentColor: '#8D72CE',
    };
    setContacts((prev) => [...prev, newContact]);
  };

  const handleRemoveContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleToggleExerciseDone = (exerciseId: string) => {
    setWellnessProgress((prev) => {
      const exists = prev.completedExerciseIds.includes(exerciseId);
      return {
        ...prev,
        completedExerciseIds: exists
          ? prev.completedExerciseIds.filter((id) => id !== exerciseId)
          : [...prev.completedExerciseIds, exerciseId],
      };
    });
  };

  const handleMarkExerciseDone = useCallback((exerciseId: string) => {
    setWellnessProgress((prev) => {
      if (prev.completedExerciseIds.includes(exerciseId)) return prev;
      return {
        ...prev,
        completedExerciseIds: [...prev.completedExerciseIds, exerciseId],
      };
    });
  }, []);

  const handleSetWaterGlasses = (count: number) => {
    setWellnessProgress((prev) => ({ ...prev, waterGlasses: count }));
  };

  const handleAddCalmBreath = useCallback(() => {
    setWellnessProgress((prev) => ({ ...prev, calmBreaths: prev.calmBreaths + 1 }));
  }, []);

  const handleAddManualSteps = useCallback((delta: number) => {
    const today = new Date().toISOString().slice(0, 10);
    setWellnessProgress((prev) => ({
      ...prev,
      manualStepsDate: today,
      manualStepsToday:
        (prev.manualStepsDate === today ? prev.manualStepsToday || 0 : 0) + delta,
    }));
  }, []);

  const handleLaunchApprovedApp = useCallback(
    async (app: ApprovedAndroidApp) => {
      triggerFeedback(`${app.label} wird geöffnet`);
      try {
        await launchAndroidApp(app.packageName);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : `${app.label} konnte nicht geöffnet werden.`;
        speakGerman(msg);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const seniorSnapshot = useMemo<SharedSeniorSnapshot>(
    () => ({
      screen,
      settings,
      contacts,
      schedule,
      emergencyPass,
      wellnessProgress,
      unreadMessages,
      photosCount: photos.length,
    }),
    [
      screen,
      settings,
      contacts,
      schedule,
      emergencyPass,
      wellnessProgress,
      unreadMessages,
      photos.length,
    ]
  );

  const handleRemoteControlAction = useCallback((action: RemoteControlAction) => {
    if (action.type === 'navigate') {
      setScreen(action.screen);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (action.type === 'update_settings') {
      setSettings((prev) => ({ ...prev, ...action.partial }));
      return;
    }
    if (action.type === 'add_contact') {
      const initials = action.name
        .split(' ')
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();
      setContacts((prev) => [
        ...prev,
        {
          id: `c-${Date.now()}`,
          name: action.name,
          relation: action.relation,
          phone: action.phone,
          initials: initials || 'KO',
          accentColor: '#8D72CE',
        },
      ]);
      return;
    }
    if (action.type === 'remove_contact') {
      setContacts((prev) =>
        prev.length > 1 ? prev.filter((c) => c.id !== action.id) : prev
      );
      return;
    }
    if (action.type === 'toggle_schedule') {
      setSchedule((prev) =>
        prev.map((item) =>
          item.id === action.id ? { ...item, completed: !item.completed } : item
        )
      );
      return;
    }
    if (action.type === 'set_water') {
      setWellnessProgress((prev) => ({ ...prev, waterGlasses: action.count }));
      return;
    }
    if (action.type === 'find_phone_ring') {
      void handleTriggerFindRing(action.enabled);
    }
  }, [handleTriggerFindRing]);

  const remoteSupport = useRemoteSupport({
    snapshot: seniorSnapshot,
    onRemoteControlAction: handleRemoteControlAction,
    onRemoteHintReceived: (hint) => {
      playTactileTone(settings.soundFeedback, 640);
      speakGerman(`Hinweis von ${hint.senderName}: ${hint.text}`);
    },
    onRemotePointerReceived: (pointer) => {
      playTactileTone(settings.soundFeedback, 720);
      if (settings.speakAloud) {
        speakGerman(pointer.label);
      }
    },
  });

  const handleUpdateInTouchVoice = (voice: InTouchVoice) => {
    setInTouch((prev) => ({ ...prev, voice }));
  };

  const handleUpdateInTouchCaregiver = (name: string, phone: string) => {
    setInTouch((prev) => ({ ...prev, caregiverName: name, caregiverPhone: phone }));
  };

  const handleAddInTouchReminder = (reminder: Omit<InTouchReminder, 'id'>) => {
    setInTouch((prev) => ({
      ...prev,
      reminders: [
        ...prev.reminders,
        { ...reminder, id: `rem-${Date.now()}` },
      ].sort((a, b) => a.time.localeCompare(b.time)),
    }));
  };

  const handleToggleInTouchReminder = (id: string) => {
    setInTouch((prev) => ({
      ...prev,
      reminders: prev.reminders.map((r) =>
        r.id === id ? { ...r, enabled: !r.enabled } : r
      ),
    }));
  };

  const handleDeleteInTouchReminder = (id: string) => {
    setInTouch((prev) => ({
      ...prev,
      reminders: prev.reminders.filter((r) => r.id !== id),
    }));
  };

  const handleReminderAnswered = useCallback((reminder: InTouchReminder) => {
    setIncomingReminder(null);
    const nowTime = new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setInTouch((prev) => ({
      ...prev,
      consecutiveMissedCount: 0,
      callLogs: [
        {
          id: `log-${Date.now()}`,
          reminderTitle: reminder.title,
          time: nowTime,
          outcome: 'answered' as const,
        },
        ...prev.callLogs,
      ].slice(0, 20),
    }));
  }, []);

  const handleReminderMissed = useCallback(
    (reminder: InTouchReminder) => {
      setIncomingReminder(null);
      const nowTime = new Date().toLocaleTimeString('de-DE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      setInTouch((prev) => {
        const nextMissed = prev.consecutiveMissedCount + 1;
        const shouldSendSms = nextMissed >= 3 && nextMissed % 3 === 0;
        const nextSmsAlerts = shouldSendSms
          ? [
              {
                id: `sms-${Date.now()}`,
                recipientName: prev.caregiverName,
                recipientPhone: prev.caregiverPhone,
                sentAt: nowTime,
                message: `Memory Hinweis: ${emergencyPass.fullName} hat ${nextMissed} Erinnerungs-Anrufe in Folge verpasst (zuletzt: „${reminder.title}“). Bitte kurz nachsehen.`,
              },
              ...prev.smsAlerts,
            ].slice(0, 10)
          : prev.smsAlerts;

        return {
          ...prev,
          consecutiveMissedCount: nextMissed,
          smsAlerts: nextSmsAlerts,
          callLogs: [
            {
              id: `log-${Date.now()}`,
              reminderTitle: reminder.title,
              time: nowTime,
              outcome: 'missed' as const,
            },
            ...prev.callLogs,
          ].slice(0, 20),
        };
      });
    },
    [emergencyPass.fullName]
  );

  const handleResetMissedCounter = () => {
    setInTouch((prev) => ({ ...prev, consecutiveMissedCount: 0 }));
    triggerFeedback('Verpasste Anrufe zurückgesetzt');
  };

  const handleSaveInTouchStory = (story: FamilyStory) => {
    setInTouch((prev) => ({
      ...prev,
      stories: [story, ...prev.stories],
    }));
  };

  const handleResetDefaults = () => {
    setSettings(INITIAL_SETTINGS);
    setContacts(INITIAL_CONTACTS);
    setConversations(INITIAL_CONVERSATIONS);
    setPhotos(INITIAL_PHOTOS);
    setSchedule(INITIAL_SCHEDULE);
    setEmergencyPass(INITIAL_EMERGENCY_PASS);
    setWellnessProgress(INITIAL_WELLNESS_PROGRESS);
    setInTouch(INITIAL_INTOUCH_STATE);
    triggerFeedback('Standard-Einstellungen wiederhergestellt');
  };

  const quickModes: { id: TileDisplayMode; label: string }[] = [
    { id: 'photo_text', label: 'Bilder & Text' },
    { id: 'text_only', label: 'Nur Text' },
    { id: 'photo_focus', label: 'Große Bilder' },
  ];

  const primaryEmergencyContact =
    contacts.find((c) => c.isEmergencyPrimary) ?? contacts[0];

  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const todayRemindersTotal =
    schedule.filter((item) => !item.date || item.date === todayIso).length +
    inTouch.reminders.filter((r) => r.enabled).length;
  const nextOpenToday = schedule
    .filter((item) => (!item.date || item.date === todayIso) && !item.completed)
    .sort((a, b) => a.time.localeCompare(b.time))[0];
  const calendarSubtitle = nextOpenToday
    ? `Nächster: ${nextOpenToday.time} · ${nextOpenToday.title}`
    : `${todayRemindersTotal} Erinnerungen heute`;

  return (
    <div className={`min-h-screen flex flex-col overflow-x-hidden transition-colors ${tokens.pageBg}`}>
      {/* Clean Single-Row Senior Launcher Header with Transparent Brand Logo */}
      <header className={`sticky top-0 z-30 ${tokens.headerBg}`}>
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Transparent Milo Help.me Logo + Live Clock & Date */}
          <button
            type="button"
            onClick={() => {
              if (screen !== 'home') {
                navigateTo('home', 'Startseite');
              } else {
                speakGerman(`Es ist ${timeString} Uhr, ${dateString}`);
              }
            }}
            className="text-left flex items-center gap-3 sm:gap-4 cursor-pointer min-w-0"
            aria-label={`Milo Help.me – Uhrzeit ${timeString} Uhr, ${dateString}`}
          >
            <img
              src={ASSET_IMAGES.logo}
              alt="Milo Help.me Logo"
              className="h-11 sm:h-14 w-auto object-contain shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <div className="flex items-baseline gap-2.5">
                <span className={`${textScale.clock} ${tokens.textPrimary} leading-none`}>
                  {timeString}
                </span>
                <span className={`hidden sm:inline font-display text-lg font-extrabold text-[#6B4FB3] dark:text-[#C5B3EE]`}>
                  Milo Help.me
                </span>
              </div>
              <span className={`text-sm sm:text-lg font-bold ${tokens.textSecondary} mt-0.5 truncate`}>
                {dateString}
              </span>
            </div>
          </button>

          {/* Zone 2: Quick Display Mode Segmented Selector (Desktop) */}
          <div
            role="group"
            aria-label="Tasten-Ansicht wählen"
            className={`hidden lg:flex items-center gap-1.5 p-1.5 rounded-2xl ${tokens.surfaceSubtle}`}
          >
            {quickModes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => {
                  handleUpdateSettings({ displayMode: mode.id });
                  triggerFeedback(`Ansicht: ${mode.label}`);
                }}
                className={`senior-tactile min-h-[46px] px-4 py-2 rounded-xl text-base font-extrabold cursor-pointer whitespace-nowrap shrink-0 ${
                  settings.displayMode === mode.id
                    ? tokens.accentButton
                    : 'bg-transparent border-2 border-transparent hover:opacity-80'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Zone 3: Speak Aloud Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !settings.speakAloud;
                handleUpdateSettings({ speakAloud: next });
                playTactileTone(settings.soundFeedback);
                if (next) {
                  speakGerman('Vorlesen eingeschaltet');
                }
              }}
              aria-pressed={settings.speakAloud}
              aria-label={settings.speakAloud ? 'Vorlesen ausschalten' : 'Vorlesen einschalten'}
              className={`senior-tactile min-h-[50px] px-3.5 sm:px-4 py-2 rounded-2xl flex items-center gap-2 text-base sm:text-lg font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                settings.speakAloud ? tokens.accentButton : tokens.secondaryButton
              }`}
            >
              {settings.speakAloud ? (
                <Volume2 className="w-6 h-6 shrink-0" />
              ) : (
                <VolumeX className="w-6 h-6 shrink-0" />
              )}
              <span className="hidden sm:inline">Vorlesen</span>
            </button>
          </div>
        </div>
      </header>

      {/* Floating Fixed Toast when Protected Settings Button is Tapped Too Briefly */}
      {settingsLockHint && (
        <div
          role="status"
          className={`fixed top-20 inset-x-4 z-50 max-w-xl mx-auto rounded-2xl px-5 py-3.5 border-2 shadow-xl flex items-center justify-between gap-3 text-base sm:text-lg font-extrabold ${
            tokens.isContrast
              ? 'bg-[#FFE600] text-black border-[#FFE600]'
              : 'bg-[#F4B070] text-[#43535A] border-[#D98F4A]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Lock className="w-5 h-5 shrink-0" />
            <span>{settingsLockHint}</span>
          </span>
          <button
            type="button"
            onClick={() => setSettingsLockHint('')}
            aria-label="Hinweis schließen"
            className="p-1 rounded-lg hover:bg-black/10 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Main Launcher Workspace */}
      <main
        className={`relative flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 ${
          screen !== 'home' ? 'pb-32' : 'pb-10'
        }`}
      >
        {/* Global Find-My-Phone Ringing Banner */}
        {findRingActive && (
          <div
            role="alert"
            className="mb-5 rounded-3xl p-5 bg-[#B91C1C] text-white border-4 border-[#FFE600] shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center gap-3">
              <BellRing className="w-9 h-9 shrink-0 animate-bounce" />
              <div>
                <div className="text-2xl sm:text-3xl font-extrabold">
                  Handy-Suchton aktiv!
                </div>
                <div className="text-lg opacity-95">
                  Tippen Sie auf die große Taste, sobald Sie das Handy gefunden haben.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleTriggerFindRing(false)}
              className="senior-tactile w-full min-h-[72px] rounded-2xl bg-white text-[#991B1B] text-2xl font-extrabold cursor-pointer"
            >
              Gefunden – Klingeln stoppen
            </button>
          </div>
        )}

        {/* Global Timer / Built-in Alarm Ringing Banner */}
        {ringingAlert && (
          <div
            role="alert"
            className="mb-5 rounded-3xl p-5 bg-[#8D72CE] text-white border-4 border-[#F4B070] shadow-xl flex flex-col gap-4"
          >
            <div className="flex items-center gap-3">
              <Timer className="w-9 h-9 shrink-0 animate-bounce" />
              <div className="text-2xl sm:text-3xl font-extrabold">{ringingAlert}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setRingingAlert(null);
                void playFindPhoneRing(false);
                setFindRingActive(false);
              }}
              className="senior-tactile w-full min-h-[72px] rounded-2xl bg-[#F4B070] text-[#43535A] text-2xl font-extrabold cursor-pointer"
            >
              Verstanden – Ton ausschalten
            </button>
          </div>
        )}

        {/* Global Low-Battery Gentle Warning (< 15% unplugged) */}
        {!lowBatteryDismissed &&
          deviceStatus.batteryLevel >= 0 &&
          deviceStatus.batteryLevel <= 15 &&
          !deviceStatus.isCharging && (
            <div
              role="status"
              className="mb-5 rounded-3xl p-4 sm:p-5 bg-[#F4B070] text-[#43535A] border-2 border-[#B91C1C] flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <BatteryWarning className="w-8 h-8 text-[#B91C1C] shrink-0" />
                <div className="text-lg sm:text-xl font-extrabold">
                  Akku fast leer ({deviceStatus.batteryLevel}%) – bitte bald ans Ladegerät stecken.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLowBatteryDismissed(true)}
                className="senior-tactile w-full sm:w-auto min-h-[48px] px-4 py-2 rounded-xl bg-white text-[#43535A] text-base font-extrabold cursor-pointer"
              >
                Verstanden
              </button>
            </div>
          )}

        {/* Global Active Radio Mini-Bar on other screens */}
        {activeStationId && screen !== 'radio' && (
          <div className="mb-5 rounded-2xl px-4 py-3 bg-[#43535A] text-white flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigateTo('radio', 'Radio öffnen')}
              className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
            >
              <Radio className="w-6 h-6 text-[#F4B070] shrink-0" />
              <span className="text-base sm:text-lg font-extrabold truncate">
                Radio: {radioStations.find((s) => s.id === activeStationId)?.name || 'Läuft'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleStopRadio}
              className="senior-tactile min-h-[44px] px-4 py-2 rounded-xl bg-[#B91C1C] text-white text-base font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>Stopp</span>
            </button>
          </div>
        )}
        {/* Incoming Senior Approval Alert if on another screen */}
        {remoteSupport.role === 'senior' &&
          remoteSupport.status === 'approval_needed' &&
          screen !== 'support' && (
            <div className="mb-6 rounded-3xl p-5 sm:p-6 bg-[#8D72CE] text-white border-2 border-[#7356B8] flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-2xl font-extrabold">
                  {remoteSupport.pendingHelperName} möchte Ihnen helfen
                </div>
                <p className="text-lg text-white/95">
                  Möchten Sie Ihren Bildschirm jetzt teilen?
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => remoteSupport.approveHelper(true)}
                  className="senior-tactile w-full min-h-[56px] px-6 py-3 rounded-2xl bg-[#146C43] hover:bg-[#0F5132] text-white font-extrabold text-xl cursor-pointer"
                >
                  Ja, annehmen
                </button>
                <button
                  type="button"
                  onClick={() => remoteSupport.approveHelper(false)}
                  className="senior-tactile w-full min-h-[56px] px-5 py-3 rounded-2xl bg-white text-slate-950 font-extrabold text-xl cursor-pointer"
                >
                  Ablehnen
                </button>
              </div>
            </div>
          )}

        {/* Active Remote Support Status Bar for Senior */}
        {remoteSupport.role === 'senior' && remoteSupport.status === 'connected' && (
          <div className="mb-6 flex flex-col gap-3">
            <div
              className={`rounded-3xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 border-2 ${
                tokens.isContrast
                  ? 'bg-[#1A1A1A] text-white border-[#FFE600]'
                  : 'bg-[#8D72CE] text-white border-[#7356B8]'
              }`}
            >
              <div className="flex items-center gap-3">
                <HandHelping className="w-7 h-7 shrink-0" />
                <span className="text-xl font-extrabold">
                  Fernhilfe aktiv mit {remoteSupport.helperName}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => remoteSupport.setAllowControl(!remoteSupport.allowControl)}
                  className={`senior-tactile w-full min-h-[48px] px-4 py-2 rounded-xl text-base sm:text-lg font-extrabold cursor-pointer ${
                    remoteSupport.allowControl
                      ? 'bg-[#FFE600] text-black'
                      : 'bg-white/20 text-white hover:bg-white/30'
                  }`}
                >
                  Darf einstellen: {remoteSupport.allowControl ? 'Ein' : 'Aus'}
                </button>
                <button
                  type="button"
                  onClick={remoteSupport.endSession}
                  className="senior-tactile w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-base sm:text-lg font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                  <span>Beenden</span>
                </button>
              </div>
            </div>

            {remoteSupport.latestHint && (
              <div
                role="status"
                className={`rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4 border-2 ${
                  tokens.isContrast
                    ? 'bg-[#FFE600] text-black border-[#FFE600]'
                    : 'bg-[#F4B070]/35 text-[#43535A] border-[#F4B070]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="text-base font-extrabold opacity-80">
                    Hinweis von {remoteSupport.latestHint.senderName}:
                  </div>
                  <div className="text-2xl font-extrabold mt-0.5">
                    {remoteSupport.latestHint.text}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => speakGerman(remoteSupport.latestHint?.text || '')}
                    className="senior-tactile w-full min-h-[50px] px-4 py-2 rounded-xl bg-slate-950 text-white font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Volume2 className="w-5 h-5" />
                    <span>Vorlesen</span>
                  </button>
                  <button
                    type="button"
                    onClick={remoteSupport.dismissHint}
                    className="senior-tactile w-full min-h-[50px] px-4 py-2 rounded-xl bg-white text-slate-950 border-2 border-slate-400 font-bold cursor-pointer"
                  >
                    Verstanden
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Golden Live Remote Pointer Overlay for Senior */}
        {remoteSupport.role === 'senior' &&
          remoteSupport.status === 'connected' &&
          remoteSupport.activePointer && (
            <div
              style={{
                left: `${remoteSupport.activePointer.xPercent}%`,
                top: `${remoteSupport.activePointer.yPercent}%`,
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-50 flex flex-col items-center"
            >
              <div className="w-24 h-24 rounded-full border-4 border-[#FFE600] bg-[#FFE600]/35 shadow-xl flex items-center justify-center">
                <MousePointerClick className="w-11 h-11 text-black" strokeWidth={2.6} />
              </div>
              <span className="mt-2 px-4 py-2 rounded-2xl bg-black text-[#FFE600] text-xl font-extrabold whitespace-nowrap border-2 border-[#FFE600] shadow-lg">
                {remoteSupport.activePointer.label}
              </span>
            </div>
          )}

        {screen === 'home' && (
          <div className="flex flex-col gap-8">
            <HomeScreen
              settings={settings}
              contacts={contacts}
              unreadMessages={unreadMessages}
              photos={photos}
              completedExercisesCount={wellnessProgress.completedExerciseIds.length}
              totalExercisesCount={WELLNESS_EXERCISES.length}
              calendarSubtitle={calendarSubtitle}
              remoteSupportActiveName={
                remoteSupport.role === 'senior' && remoteSupport.status === 'connected'
                  ? remoteSupport.helperName
                  : undefined
              }
              inTouchSubtitle={
                inTouch.consecutiveMissedCount >= 3
                  ? 'SMS-Hinweis an Angehörige gesendet'
                  : `24/7 Gespräch · ${inTouch.reminders.filter((r) => r.enabled).length} Erinnerungen`
              }
              weather={weather}
              deviceLocation={deviceLocation}
              deviceStatus={deviceStatus}
              timerSecondsLeft={timerSecondsLeft}
              activeRadioName={
                activeStationId
                  ? radioStations.find((s) => s.id === activeStationId)?.name
                  : undefined
              }
              shoppingOpenCount={shoppingItems.filter((i) => !i.checked).length}
              onNavigate={navigateTo}
              onQuickCall={handleRequestCall}
              onLaunchApprovedApp={(app) => void handleLaunchApprovedApp(app)}
            />

            {/* Protected Caregiver Setup Button at the Very Bottom */}
            <footer className={`pt-6 border-t ${tokens.divider} flex flex-col sm:flex-row items-center justify-between gap-4`}>
              <div className={`text-base font-bold text-center sm:text-left ${tokens.textSecondary}`}>
                Milo Help.me · Angehörigen-Bereich{' '}
                {settings.settingsLockEnabled ? '(3 Sek. gedrückt halten + PIN)' : ''}
              </div>

              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={() => {
                  if (!settings.settingsLockEnabled) {
                    return;
                  }
                  clearSettingsHold();
                  const startMs = Date.now();
                  settingsHoldStartedAtRef.current = startMs;
                  setSettingsHoldProgress(4);

                  settingsHoldTimerRef.current = window.setInterval(() => {
                    const elapsed = Date.now() - startMs;
                    const pct = Math.min(100, Math.round((elapsed / 3000) * 100));
                    setSettingsHoldProgress(pct);
                    if (elapsed >= 3000) {
                      clearSettingsHold();
                      setSettingsLockHint('');
                      playTactileTone(settings.soundFeedback, 680);
                      setShowPinModal(true);
                    }
                  }, 40);
                }}
                onPointerUp={() => {
                  if (!settings.settingsLockEnabled) {
                    navigateTo('settings', 'Angehörigen-Verwaltung öffnen');
                    return;
                  }
                  if (settingsHoldStartedAtRef.current !== null) {
                    const elapsed = Date.now() - settingsHoldStartedAtRef.current;
                    clearSettingsHold();
                    if (elapsed < 3000) {
                      playTactileTone(settings.soundFeedback, 340);
                      showHoldHintToast();
                    }
                  }
                }}
                onPointerLeave={() => {
                  if (settingsHoldStartedAtRef.current !== null) {
                    clearSettingsHold();
                  }
                }}
                onPointerCancel={() => {
                  if (settingsHoldStartedAtRef.current !== null) {
                    clearSettingsHold();
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (settings.settingsLockEnabled) {
                      setShowPinModal(true);
                    } else {
                      navigateTo('settings', 'Angehörigen-Verwaltung öffnen');
                    }
                  }
                }}
                aria-label={
                  settings.settingsLockEnabled
                    ? 'Einrichten – für Angehörige 3 Sekunden gedrückt halten'
                    : 'Einrichten öffnen'
                }
                className={`senior-tactile relative overflow-hidden select-none touch-none w-full min-h-[60px] px-6 py-3 rounded-2xl flex items-center justify-center gap-2.5 text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
              >
                {settingsHoldProgress > 0 && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${settingsHoldProgress}%` }}
                    className={`absolute inset-y-0 left-0 transition-[width] duration-75 ${
                      tokens.isContrast ? 'bg-[#FFE600]/40' : 'bg-[#F4B070]/70'
                    }`}
                  />
                )}
                <span className="relative z-10 flex items-center gap-2.5">
                  {settings.settingsLockEnabled ? (
                    <Lock className="w-5 h-5 shrink-0 opacity-85" />
                  ) : (
                    <SlidersHorizontal className="w-5 h-5 shrink-0" />
                  )}
                  <span>
                    {settingsHoldProgress > 0
                      ? 'Bitte 3 Sekunden halten…'
                      : 'Einrichten (Angehörige)'}
                  </span>
                </span>
              </button>
            </footer>
          </div>
        )}

        {screen === 'assistant' && (
          <MiloAssistantScreen
            settings={settings}
            seniorName={emergencyPass.fullName.split(' ')[0] || 'Hildegard'}
            contacts={contacts}
            schedule={schedule}
            inTouchReminders={inTouch.reminders}
            wellnessProgress={wellnessProgress}
            totalExercisesCount={WELLNESS_EXERCISES.length}
            onNavigate={navigateTo}
            onCallContact={handleRequestCall}
            onUpdateSettings={handleUpdateSettings}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'intouch' && (
          <InTouchScreen
            settings={settings}
            seniorName={emergencyPass.fullName.split(' ')[0] || 'Hildegard'}
            inTouch={inTouch}
            onUpdateVoice={handleUpdateInTouchVoice}
            onUpdateCaregiver={handleUpdateInTouchCaregiver}
            onAddReminder={handleAddInTouchReminder}
            onToggleReminder={handleToggleInTouchReminder}
            onDeleteReminder={handleDeleteInTouchReminder}
            onTriggerReminderCall={(rem) => setIncomingReminder(rem)}
            onResetMissedCounter={handleResetMissedCounter}
            onSaveStory={handleSaveInTouchStory}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'support' && (
          <RemoteSupportScreen
            settings={settings}
            role={remoteSupport.role}
            status={remoteSupport.status}
            sessionCode={remoteSupport.sessionCode}
            helperName={remoteSupport.helperName}
            pendingHelperName={remoteSupport.pendingHelperName}
            allowControl={remoteSupport.allowControl}
            remoteSnapshot={remoteSupport.remoteSnapshot}
            activePointer={remoteSupport.activePointer}
            latestHint={remoteSupport.latestHint}
            errorMessage={remoteSupport.errorMessage}
            statusMessage={remoteSupport.statusMessage}
            screenVideoActive={remoteSupport.screenVideoActive}
            remoteVideoStream={remoteSupport.remoteVideoStream}
            initialJoinCode={initialInviteCode}
            onStartSeniorSession={remoteSupport.startSeniorSession}
            onApproveHelper={remoteSupport.approveHelper}
            onSetAllowControl={remoteSupport.setAllowControl}
            onJoinAsHelper={remoteSupport.joinAsHelper}
            onSendPointer={remoteSupport.sendPointer}
            onSendHint={remoteSupport.sendHint}
            onSendControlAction={remoteSupport.sendControlAction}
            onStartScreenVideoShare={() => void remoteSupport.startScreenVideoShare()}
            onStopScreenVideoShare={remoteSupport.stopScreenVideoShare}
            onEndSession={remoteSupport.endSession}
            onReturnHomeWithSession={() =>
              navigateTo('home', 'Zurück zum Startbildschirm mit aktiver Fernhilfe')
            }
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'wellness' && (
          <WellnessScreen
            settings={settings}
            exercises={WELLNESS_EXERCISES}
            progress={wellnessProgress}
            schedule={schedule}
            onToggleExerciseDone={handleToggleExerciseDone}
            onMarkExerciseDone={handleMarkExerciseDone}
            onSetWaterGlasses={handleSetWaterGlasses}
            onAddCalmBreath={handleAddCalmBreath}
            onAddManualSteps={handleAddManualSteps}
            onToggleScheduleItem={handleToggleSchedule}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'phone' && (
          <PhoneScreen
            settings={settings}
            contacts={contacts}
            activeCallTarget={activeCallTarget}
            pendingConfirmContact={pendingConfirmContact}
            onRequestCall={handleRequestCall}
            onStartDirectNumberCall={handleStartDirectNumberCall}
            onConfirmCall={handleConfirmCall}
            onCancelConfirm={() => {
              setPendingConfirmContact(null);
              triggerFeedback('Abgebrochen');
            }}
            onEndCall={handleEndCall}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'messages' && (
          <MessagesScreen
            settings={settings}
            contacts={contacts}
            conversations={conversations}
            onSendMessage={handleSendMessage}
            onMarkRead={handleMarkRead}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'photos' && (
          <PhotosScreen
            settings={settings}
            photos={photos}
            onOpenCamera={() => navigateTo('camera', 'Kamera öffnen')}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'camera' && (
          <CameraScreen
            settings={settings}
            onSavePhoto={handleSavePhoto}
            onOpenPhotos={() => navigateTo('photos', 'Familienalbum öffnen')}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'flashlight' && (
          <FlashlightScreen
            settings={settings}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'weather' && (
          <WeatherLocationScreen
            settings={settings}
            emergencyPass={emergencyPass}
            primaryContact={primaryEmergencyContact}
            weather={weather}
            location={deviceLocation}
            deviceStatus={deviceStatus}
            loading={weatherLoading}
            error={weatherError}
            onRefreshAll={refreshLocationAndWeather}
            onRefreshDeviceStatus={refreshDeviceStatus}
            onUpdateSettings={handleUpdateSettings}
            onTriggerFindRing={(en) => void handleTriggerFindRing(en)}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'magnifier' && (
          <MagnifierScreen
            settings={settings}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'timer' && (
          <TimerAlarmScreen
            settings={settings}
            timerSecondsLeft={timerSecondsLeft}
            timerRunning={timerRunning}
            timerLabel={timerLabel}
            alarms={alarms}
            onStartTimer={(secs, label) => {
              setTimerSecondsLeft(secs);
              setTimerLabel(label);
              setTimerRunning(true);
              triggerFeedback(`${label} gestartet`);
            }}
            onToggleTimerPause={() => {
              setTimerRunning((r) => !r);
              triggerFeedback(timerRunning ? 'Timer pausiert' : 'Timer läuft weiter');
            }}
            onResetTimer={() => {
              setTimerRunning(false);
              setTimerSecondsLeft(0);
              setTimerLabel('');
            }}
            onAddAlarm={(time, label) => {
              setAlarms((prev) => [
                ...prev,
                { id: `alarm-${Date.now()}`, time, label, enabled: true },
              ]);
            }}
            onToggleAlarm={(id) => {
              setAlarms((prev) =>
                prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
              );
            }}
            onDeleteAlarm={(id) => {
              setAlarms((prev) => prev.filter((a) => a.id !== id));
            }}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'notes' && (
          <NotesShoppingScreen
            settings={settings}
            shoppingItems={shoppingItems}
            notes={voiceNotes}
            onAddShoppingItem={(text) => {
              setShoppingItems((prev) => [
                { id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, text, checked: false },
                ...prev,
              ]);
            }}
            onToggleShoppingItem={(id) => {
              setShoppingItems((prev) =>
                prev.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i))
              );
            }}
            onClearCheckedShopping={() => {
              setShoppingItems((prev) => prev.filter((i) => !i.checked));
            }}
            onDeleteShoppingItem={(id) => {
              setShoppingItems((prev) => prev.filter((i) => i.id !== id));
            }}
            onAddNote={(text) => {
              const stamp = new Intl.DateTimeFormat('de-DE', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              }).format(new Date());
              setVoiceNotes((prev) => [
                { id: `note-${Date.now()}`, text, createdAt: `${stamp} Uhr` },
                ...prev,
              ]);
            }}
            onDeleteNote={(id) => {
              setVoiceNotes((prev) => prev.filter((n) => n.id !== id));
            }}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'radio' && (
          <RadioScreen
            settings={settings}
            stations={radioStations}
            activeStationId={activeStationId}
            radioLoading={radioLoading}
            radioError={radioError}
            sleepMinutesLeft={sleepMinutesLeft}
            onPlayStation={handlePlayRadioStation}
            onStopRadio={handleStopRadio}
            onSetSleepTimer={setSleepMinutesLeft}
            onAddStation={(name, genre, streamUrl) => {
              setRadioStations((prev) => [
                ...prev,
                { id: `radio-${Date.now()}`, name, genre, streamUrl },
              ]);
            }}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'schedule' && (
          <ScheduleScreen
            settings={settings}
            items={schedule}
            inTouchReminders={inTouch.reminders}
            onToggleItem={handleToggleSchedule}
            onAddItem={handleAddScheduleItem}
            onDeleteItem={handleDeleteScheduleItem}
            onTriggerInTouchReminder={(rem) => setIncomingReminder(rem)}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'emergency' && (
          <EmergencyScreen
            settings={settings}
            emergencyPass={emergencyPass}
            primaryContact={primaryEmergencyContact}
            currentLocation={deviceLocation}
            onRefreshLocation={refreshLocationAndWeather}
            onCallEmergency112={handleCallEmergency112}
            onCallContact={handleRequestCall}
            onPlayFeedback={triggerFeedback}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            contacts={contacts}
            emergencyPass={emergencyPass}
            schedule={schedule}
            wellnessProgress={wellnessProgress}
            totalExercisesCount={WELLNESS_EXERCISES.length}
            inTouch={inTouch}
            onUpdateSettings={handleUpdateSettings}
            onAddContact={handleAddContact}
            onRemoveContact={handleRemoveContact}
            onSetPrimaryEmergencyContact={handleSetPrimaryEmergencyContact}
            onUpdateEmergencyPass={setEmergencyPass}
            onAddScheduleItem={handleAddScheduleItem}
            onToggleScheduleItem={handleToggleSchedule}
            onDeleteScheduleItem={handleDeleteScheduleItem}
            onAddInTouchReminder={handleAddInTouchReminder}
            onToggleInTouchReminder={handleToggleInTouchReminder}
            onDeleteInTouchReminder={handleDeleteInTouchReminder}
            onUpdateInTouchCaregiver={handleUpdateInTouchCaregiver}
            onResetMissedCounter={handleResetMissedCounter}
            onSetWaterGlasses={handleSetWaterGlasses}
            onNavigate={navigateTo}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetDefaults={handleResetDefaults}
            onPlayFeedback={triggerFeedback}
          />
        )}
      </main>

      {/* Caregiver PIN Modal for Protected Settings Access */}
      {showPinModal && (
        <SettingsPinModal
          settings={settings}
          expectedPin={settings.settingsPin || '1234'}
          onUnlock={() => {
            setShowPinModal(false);
            navigateTo('settings', 'Einstellungen geöffnet');
          }}
          onCancel={() => {
            setShowPinModal(false);
            triggerFeedback('Abgebrochen');
          }}
          onPlayFeedback={triggerFeedback}
        />
      )}

      {/* Global One-Way Incoming InTouch Reminder Call Overlay */}
      {incomingReminder && (
        <ReminderCallOverlay
          settings={settings}
          reminder={incomingReminder}
          voice={inTouch.voice}
          consecutiveMissedCount={inTouch.consecutiveMissedCount}
          onAnswered={handleReminderAnswered}
          onMissed={handleReminderMissed}
        />
      )}

      {/* Pinned Thumb-Zone Home Anchor on Every Sub-Screen */}
      {screen !== 'home' && !activeCallTarget && (
        <div className={`fixed bottom-0 inset-x-0 z-40 ${tokens.footerBg}`}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
            <button
              type="button"
              onClick={() => navigateTo('home', 'Zurück zum Startbildschirm')}
              className={`senior-tactile w-full min-h-[68px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-2xl font-extrabold cursor-pointer ${tokens.accentButton}`}
            >
              <Home className="w-7 h-7 shrink-0" strokeWidth={2.6} />
              <span>Zurück zum Start</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
