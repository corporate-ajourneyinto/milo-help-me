import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BellRing,
  CalendarDays,
  Check,
  Download,
  Droplets,
  Grid2x2,
  HandHelping,
  HeartPulse,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  InTouchReminder,
  InTouchState,
  ReminderCategory,
} from '../types/intouch';
import {
  ApprovedAndroidApp,
  Contact,
  EmergencyPass,
  FontScale,
  HomeTileCount,
  LauncherSettings,
  ScheduleCategory,
  ScheduleItem,
  ScreenId,
  ThemeMode,
  TileDisplayMode,
  WellnessProgress,
} from '../types/launcher';
import { getInstalledAndroidApps } from '../utils/nativeDevice';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';

interface SettingsScreenProps {
  settings: LauncherSettings;
  contacts: Contact[];
  emergencyPass: EmergencyPass;
  schedule: ScheduleItem[];
  wellnessProgress: WellnessProgress;
  totalExercisesCount: number;
  inTouch: InTouchState;
  onUpdateSettings: (partial: Partial<LauncherSettings>) => void;
  onAddContact: (name: string, relation: string, phone: string) => void;
  onRemoveContact: (id: string) => void;
  onSetPrimaryEmergencyContact: (id: string) => void;
  onUpdateEmergencyPass: (pass: EmergencyPass) => void;
  onAddScheduleItem: (item: Omit<ScheduleItem, 'id' | 'completed'>) => void;
  onToggleScheduleItem: (id: string) => void;
  onDeleteScheduleItem: (id: string) => void;
  onAddInTouchReminder: (reminder: Omit<InTouchReminder, 'id'>) => void;
  onToggleInTouchReminder: (id: string) => void;
  onDeleteInTouchReminder: (id: string) => void;
  onUpdateInTouchCaregiver: (name: string, phone: string) => void;
  onResetMissedCounter: () => void;
  onSetWaterGlasses: (count: number) => void;
  onNavigate: (screen: ScreenId, announceText: string) => void;
  onExportBackup: () => string;
  onImportBackup: (jsonText: string) => boolean;
  onResetDefaults: () => void;
  onPlayFeedback: (spoken?: string) => void;
}

type CaregiverTab = 'overview' | 'reminders' | 'contacts' | 'appearance';

export function SettingsScreen({
  settings,
  contacts,
  emergencyPass,
  schedule,
  wellnessProgress,
  totalExercisesCount,
  inTouch,
  onUpdateSettings,
  onAddContact,
  onRemoveContact,
  onSetPrimaryEmergencyContact,
  onUpdateEmergencyPass,
  onAddScheduleItem,
  onToggleScheduleItem,
  onDeleteScheduleItem,
  onAddInTouchReminder,
  onToggleInTouchReminder,
  onDeleteInTouchReminder,
  onUpdateInTouchCaregiver,
  onResetMissedCounter,
  onSetWaterGlasses,
  onNavigate,
  onExportBackup,
  onImportBackup,
  onResetDefaults,
  onPlayFeedback,
}: SettingsScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [activeTab, setActiveTab] = useState<CaregiverTab>('overview');
  const [savedNote, setSavedNote] = useState('');

  // Contact form
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('');
  const [newPhone, setNewPhone] = useState('');

  // Caregiver Android App Whitelist
  const [installedApps, setInstalledApps] = useState<ApprovedAndroidApp[]>([]);
  const [appsNative, setAppsNative] = useState(false);
  const [appSearch, setAppSearch] = useState('');

  useEffect(() => {
    if (activeTab !== 'appearance') return;
    let active = true;
    void getInstalledAndroidApps()
      .then((res) => {
        if (!active) return;
        setInstalledApps(res.apps);
        setAppsNative(res.native);
      })
      .catch(() => {
        // Ignore if unavailable
      });
    return () => {
      active = false;
    };
  }, [activeTab]);

  const approvedApps = settings.approvedApps ?? [];
  const toggleApprovedApp = (app: ApprovedAndroidApp) => {
    const exists = approvedApps.some((a) => a.packageName === app.packageName);
    const next = exists
      ? approvedApps.filter((a) => a.packageName !== app.packageName)
      : [...approvedApps, app];
    onUpdateSettings({ approvedApps: next });
    setSavedNote(
      exists
        ? `„${app.label}“ vom Startbildschirm entfernt.`
        : `„${app.label}“ für den Startbildschirm freigegeben.`
    );
    onPlayFeedback(exists ? `${app.label} entfernt` : `${app.label} freigegeben`);
  };

  // Calendar reminder form
  const todayIso = new Date().toISOString().slice(0, 10);
  const [calTitle, setCalTitle] = useState('');
  const [calTime, setCalTime] = useState('10:00');
  const [calDate, setCalDate] = useState(todayIso);
  const [calDaily, setCalDaily] = useState(false);
  const [calCategory, setCalCategory] = useState<ScheduleCategory>('Arzttermin');
  const [calDetail, setCalDetail] = useState('');

  // InTouch voice reminder form
  const [remTime, setRemTime] = useState('16:00');
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] = useState<ReminderCategory>('Medikamente');
  const [remMessage, setRemMessage] = useState('');

  // PIN form
  const [pinDraft, setPinDraft] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleAddContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newPhone.trim()) return;
    onAddContact(
      newName.trim(),
      newRelation.trim() || 'Familie',
      newPhone.trim()
    );
    setNewName('');
    setNewRelation('');
    setNewPhone('');
    setSavedNote('Neuer Kontakt wurde hinzugefügt.');
    onPlayFeedback('Neuer Kontakt gespeichert');
  };

  const handleAddCalendarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calTitle.trim() || !calTime.trim()) return;
    onAddScheduleItem({
      time: calTime,
      title: calTitle.trim(),
      detail: calDetail.trim() || 'Von Angehörigen eingetragen',
      category: calCategory,
      date: calDaily ? undefined : calDate || todayIso,
    });
    setCalTitle('');
    setCalDetail('');
    setSavedNote('Neuer Kalender-Termin wurde gespeichert.');
    onPlayFeedback('Termin gespeichert');
  };

  const handleAddVoiceReminderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remMessage.trim()) return;
    onAddInTouchReminder({
      time: remTime,
      title: remTitle.trim(),
      category: remCategory,
      caregiverName: inTouch.caregiverName.split(' ')[0] || 'Familie',
      message: remMessage.trim(),
      enabled: true,
    });
    setRemTitle('');
    setRemMessage('');
    setSavedNote('Neuer Memory Erinnerungs-Anruf wurde gespeichert.');
    onPlayFeedback('Memory Erinnerung gespeichert');
  };

  const handleSavePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = pinDraft.replace(/\D/g, '');
    const cleanConfirm = pinConfirm.replace(/\D/g, '');
    if (cleanPin.length !== 4) {
      setPinError('Bitte genau 4 Ziffern eingeben (z. B. 2580).');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setPinError('Die beiden PIN-Eingaben stimmen nicht überein.');
      return;
    }
    onUpdateSettings({ settingsPin: cleanPin, settingsLockEnabled: true });
    setPinDraft('');
    setPinConfirm('');
    setPinError('');
    setSavedNote('Neue 4-stellige Angehörigen-PIN wurde gespeichert.');
    onPlayFeedback('Neue PIN gespeichert');
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `milo-help-me-backup-${todayIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSavedNote('Sicherung (JSON-Datei) wurde heruntergeladen.');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportBackup(String(reader.result || ''));
      setSavedNote(
        ok
          ? 'Sicherung wurde erfolgreich wiederhergestellt!'
          : 'Die ausgewählte Datei ist keine gültige Milo-Help.me-Sicherung.'
      );
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const displayOptions: { value: TileDisplayMode; label: string; hint: string }[] = [
    { value: 'photo_text', label: 'Bilder & Text', hint: 'Symbole, Fotos und große Wörter' },
    { value: 'text_only', label: 'Nur großer Text', hint: 'Maximale Schrift, keine Bilder' },
    { value: 'photo_focus', label: 'Große Bilder', hint: 'Großflächige Fotos mit Titel' },
  ];

  const tileCountOptions: { value: HomeTileCount; label: string }[] = [
    { value: 4, label: '4 Riesige Tasten' },
    { value: 6, label: '6 Große Tasten' },
  ];

  const themeOptions: { value: ThemeMode; label: string }[] = [
    { value: 'light', label: 'Tageslicht (Hell)' },
    { value: 'contrast', label: 'Hoher Kontrast' },
    { value: 'dark', label: 'Nachtmodus' },
  ];

  const fontOptions: { value: FontScale; label: string }[] = [
    { value: 'large', label: 'Groß' },
    { value: 'extra', label: 'Sehr groß' },
  ];

  const todaySchedule = schedule.filter((s) => !s.date || s.date === todayIso);
  const completedToday = todaySchedule.filter((s) => s.completed).length;

  const tabs: { id: CaregiverTab; label: string; icon: typeof Activity }[] = [
    { id: 'overview', label: 'Übersicht', icon: Activity },
    { id: 'reminders', label: 'Termine & Anrufe', icon: CalendarDays },
    { id: 'contacts', label: 'Kontakte & Notfall', icon: Users },
    { id: 'appearance', label: 'Ansicht & Schutz', icon: SlidersHorizontal },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Angehörigen-Verwaltung
          </h1>
          <p className={`text-lg ${tokens.textSecondary} mt-1`}>
            Geschützter Bereich für Familie & Pflege: Übersicht, Termine, Kontakte, PIN und Darstellung.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            onResetDefaults();
            setSavedNote('Standard-Einstellungen wurden wiederhergestellt.');
          }}
          className={`senior-tactile w-full sm:w-auto min-h-[52px] px-4 py-2.5 rounded-2xl flex items-center justify-center gap-2 text-base font-bold cursor-pointer ${tokens.secondaryButton}`}
        >
          <RotateCcw className="w-5 h-5 shrink-0" />
          <span>Zurücksetzen</span>
        </button>
      </div>

      {/* 4 Caregiver Navigation Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setSavedNote('');
              }}
              className={`senior-tactile min-h-[64px] rounded-2xl px-3 sm:px-4 py-3 flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2.5 text-sm sm:text-lg font-extrabold leading-tight text-center cursor-pointer min-w-0 ${
                active ? tokens.accentButton : tokens.secondaryButton
              }`}
            >
              <TabIcon className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {savedNote && (
        <div
          role="status"
          className={`rounded-2xl px-5 py-4 text-lg font-extrabold border-2 ${
            tokens.isContrast
              ? 'bg-[#FFE600] text-black border-[#FFE600]'
              : 'bg-[#F4B070]/40 text-[#43535A] border-[#F4B070]'
          }`}
        >
          {savedNote}
        </div>
      )}

      {/* ==================== TAB 1: CAREGIVER DASHBOARD OVERVIEW ==================== */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          {/* Live Daily Wellbeing Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`rounded-3xl p-5 flex flex-col gap-3 ${tokens.surface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>Wasser heute</span>
                <Droplets className="w-6 h-6 text-[#8D72CE]" />
              </div>
              <div className="text-3xl font-extrabold tabular-nums">
                {wellnessProgress.waterGlasses} / 6 Gläser
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onSetWaterGlasses(Math.min(6, wellnessProgress.waterGlasses + 1))}
                  className={`senior-tactile flex-1 min-h-[44px] rounded-xl text-base font-extrabold cursor-pointer ${tokens.accentButton}`}
                >
                  + 1 Glas
                </button>
                <button
                  type="button"
                  onClick={() => onSetWaterGlasses(0)}
                  className={`senior-tactile px-3 min-h-[44px] rounded-xl text-sm font-bold cursor-pointer ${tokens.secondaryButton}`}
                >
                  0
                </button>
              </div>
            </div>

            <div className={`rounded-3xl p-5 flex flex-col gap-3 ${tokens.surface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>Übungen heute</span>
                <HeartPulse className="w-6 h-6 text-[#5A7B6F]" />
              </div>
              <div className="text-3xl font-extrabold tabular-nums">
                {wellnessProgress.completedExerciseIds.length} / {totalExercisesCount}
              </div>
              <p className={`text-sm font-bold ${tokens.textSecondary}`}>
                {wellnessProgress.calmBreaths} ruhige Atemzüge
              </p>
            </div>

            <div className={`rounded-3xl p-5 flex flex-col gap-3 ${tokens.surface}`}>
              <div className="flex items-center justify-between">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>Tagesplan heute</span>
                <CalendarDays className="w-6 h-6 text-[#8D72CE]" />
              </div>
              <div className="text-3xl font-extrabold tabular-nums">
                {completedToday} / {todaySchedule.length} erledigt
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('reminders')}
                className={`senior-tactile min-h-[44px] rounded-xl text-sm font-extrabold cursor-pointer ${tokens.secondaryButton}`}
              >
                Termine bearbeiten
              </button>
            </div>

            <div
              className={`rounded-3xl p-5 flex flex-col gap-3 border-2 ${
                inTouch.consecutiveMissedCount >= 3
                  ? 'bg-[#B91C1C] text-white border-[#7F1D1D]'
                  : tokens.surface
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-bold opacity-85">Memory-Status</span>
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="text-3xl font-extrabold tabular-nums">
                {inTouch.consecutiveMissedCount} / 3 verpasst
              </div>
              {inTouch.consecutiveMissedCount > 0 ? (
                <button
                  type="button"
                  onClick={onResetMissedCounter}
                  className="senior-tactile min-h-[44px] rounded-xl bg-white text-[#43535A] text-sm font-extrabold cursor-pointer"
                >
                  Zähler zurücksetzen
                </button>
              ) : (
                <p className="text-sm font-bold opacity-80">
                  Alles in Ordnung · SMS an {inTouch.caregiverName}
                </p>
              )}
            </div>
          </div>

          {/* Caregiver Quick Actions & Backup */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className={`rounded-3xl p-6 flex flex-col gap-4 ${tokens.surface}`}>
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                Schnellzugriff für Angehörige
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('support', 'Fernhilfe öffnen')}
                  className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-lg font-extrabold cursor-pointer ${tokens.accentButton}`}
                >
                  <HandHelping className="w-6 h-6 shrink-0" />
                  <span>Fernhilfe öffnen</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('schedule', 'Kalender öffnen')}
                  className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  <CalendarDays className="w-6 h-6 shrink-0" />
                  <span>Kalender ansehen</span>
                </button>
              </div>
            </section>

            <section className={`rounded-3xl p-6 flex flex-col gap-4 ${tokens.surface}`}>
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                Einstellungen sichern & übertragen
              </h2>
              <p className={`text-base ${tokens.textSecondary}`}>
                Sichern Sie alle Kontakte, Termine, den Notfallpass und die Einstellungen als Datei – ideal für ein neues Smartphone.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className={`senior-tactile min-h-[62px] rounded-2xl px-5 py-3 flex items-center justify-center gap-2 text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  <Download className="w-5 h-5 shrink-0" />
                  <span>Backup speichern</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`senior-tactile min-h-[62px] rounded-2xl px-5 py-3 flex items-center justify-center gap-2 text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  <Upload className="w-5 h-5 shrink-0" />
                  <span>Backup laden</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleFileImport}
                  className="hidden"
                />
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: CALENDAR & INTOUCH REMINDERS MANAGEMENT ==================== */}
      {activeTab === 'reminders' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Calendar Appointments & Daily Tasks */}
          <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Kalender-Termine & Aufgaben
            </h2>

            <form onSubmit={handleAddCalendarSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className={`text-sm font-bold ${tokens.textSecondary}`}>Uhrzeit</span>
                  <input
                    type="time"
                    value={calTime}
                    onChange={(e) => setCalTime(e.target.value)}
                    className={`min-h-[52px] rounded-2xl px-4 py-2 text-lg font-bold tabular-nums ${tokens.inputBg}`}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={`text-sm font-bold ${tokens.textSecondary}`}>Kategorie</span>
                  <select
                    value={calCategory}
                    onChange={(e) => setCalCategory(e.target.value as ScheduleCategory)}
                    className={`min-h-[52px] rounded-2xl px-3 py-2 text-base font-bold ${tokens.inputBg}`}
                  >
                    <option value="Arzttermin">Arzttermin</option>
                    <option value="Medikamente">Medikamente</option>
                    <option value="Familie">Familie</option>
                    <option value="Alltag">Alltag</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <label className="flex flex-col gap-1 min-w-0">
                  <span className={`text-sm font-bold ${tokens.textSecondary}`}>Datum</span>
                  <input
                    type="date"
                    disabled={calDaily}
                    value={calDate}
                    onChange={(e) => setCalDate(e.target.value)}
                    className={`w-full min-h-[52px] rounded-2xl px-3 py-2 text-base font-bold tabular-nums disabled:opacity-50 ${tokens.inputBg}`}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setCalDaily((v) => !v)}
                  className={`senior-tactile min-h-[52px] rounded-2xl px-4 py-2 text-base font-extrabold cursor-pointer ${
                    calDaily ? tokens.accentButton : tokens.secondaryButton
                  }`}
                >
                  {calDaily ? 'Täglich aktiv' : 'Einzeltermin'}
                </button>
              </div>

              <input
                type="text"
                value={calTitle}
                onChange={(e) => setCalTitle(e.target.value)}
                placeholder="Titel (z. B. Augenarzt Dr. Kurz)"
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />

              <input
                type="text"
                value={calDetail}
                onChange={(e) => setCalDetail(e.target.value)}
                placeholder="Hinweis (z. B. Anna fährt dich um 9:45 Uhr)"
                className={`min-h-[52px] rounded-2xl px-4 py-2 text-base ${tokens.inputBg}`}
              />

              <button
                type="submit"
                disabled={!calTitle.trim()}
                className={`senior-tactile min-h-[58px] rounded-2xl px-5 py-3 flex items-center justify-center gap-2 text-lg font-extrabold cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
              >
                <Plus className="w-5 h-5" />
                <span>In Kalender eintragen</span>
              </button>
            </form>

            <div className={`divide-y ${tokens.divider} pt-2`}>
              {schedule.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-extrabold tabular-nums truncate">
                      {item.time} Uhr · {item.title}
                    </div>
                    <div className={`text-sm font-bold ${tokens.textSecondary}`}>
                      {item.date ? `Am ${item.date}` : 'Täglich'}
                      {item.category ? ` · ${item.category}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleScheduleItem(item.id)}
                      aria-label="Status umschalten"
                      className={`senior-tactile w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${
                        item.completed ? tokens.accentButton : tokens.secondaryButton
                      }`}
                    >
                      <Check className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteScheduleItem(item.id);
                        setSavedNote(`„${item.title}“ gelöscht.`);
                      }}
                      aria-label={`${item.title} löschen`}
                      className={`senior-tactile w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* InTouch Voice Reminders & Caregiver SMS Contact */}
          <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary} flex items-center gap-2`}>
              <BellRing className="w-7 h-7 text-[#F4B070]" />
              <span>Memory Erinnerungs-Anrufe</span>
            </h2>

            <div className={`rounded-2xl p-4 flex flex-col gap-3 ${tokens.surfaceSubtle}`}>
              <div className={`text-base font-extrabold ${tokens.textPrimary}`}>
                SMS-Notfallkontakt (bei 3 verpassten Anrufen)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={inTouch.caregiverName}
                  onChange={(e) =>
                    onUpdateInTouchCaregiver(e.target.value, inTouch.caregiverPhone)
                  }
                  placeholder="Name Angehörige"
                  className={`min-h-[48px] rounded-xl px-3 py-2 text-base font-bold ${tokens.inputBg}`}
                />
                <input
                  type="tel"
                  value={inTouch.caregiverPhone}
                  onChange={(e) =>
                    onUpdateInTouchCaregiver(inTouch.caregiverName, e.target.value)
                  }
                  placeholder="Handynummer für SMS"
                  className={`min-h-[48px] rounded-xl px-3 py-2 text-base font-bold tabular-nums ${tokens.inputBg}`}
                />
              </div>
            </div>

            <form onSubmit={handleAddVoiceReminderSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="time"
                  value={remTime}
                  onChange={(e) => setRemTime(e.target.value)}
                  className={`min-h-[50px] rounded-2xl px-4 py-2 text-lg font-bold tabular-nums ${tokens.inputBg}`}
                />
                <select
                  value={remCategory}
                  onChange={(e) => setRemCategory(e.target.value as ReminderCategory)}
                  className={`min-h-[50px] rounded-2xl px-3 py-2 text-base font-bold ${tokens.inputBg}`}
                >
                  <option value="Medikamente">Medikamente</option>
                  <option value="Trinken">Trinken</option>
                  <option value="Termin">Termin</option>
                  <option value="Wohlfühlen">Wohlfühlen</option>
                </select>
              </div>
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Titel (z. B. Nachmittags-Wasser)"
                className={`min-h-[52px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />
              <textarea
                rows={2}
                value={remMessage}
                onChange={(e) => setRemMessage(e.target.value)}
                placeholder="Text, der im Anruf vorgelesen wird…"
                className={`rounded-2xl px-4 py-2.5 text-base ${tokens.inputBg}`}
              />
              <button
                type="submit"
                disabled={!remTitle.trim() || !remMessage.trim()}
                className={`senior-tactile min-h-[54px] rounded-2xl px-5 py-2.5 flex items-center justify-center gap-2 text-lg font-extrabold cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
              >
                <Plus className="w-5 h-5" />
                <span>Sprach-Anruf hinzufügen</span>
              </button>
            </form>

            <div className={`divide-y ${tokens.divider}`}>
              {inTouch.reminders.map((rem) => (
                <div key={rem.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-lg font-extrabold tabular-nums truncate">
                      {rem.time} Uhr · {rem.title}
                    </div>
                    <p className={`text-sm truncate ${tokens.textSecondary}`}>
                      „{rem.message}“
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleInTouchReminder(rem.id)}
                      className={`senior-tactile min-h-[42px] px-3 rounded-xl text-sm font-extrabold cursor-pointer ${
                        rem.enabled ? tokens.accentButton : tokens.secondaryButton
                      }`}
                    >
                      {rem.enabled ? 'Aktiv' : 'Aus'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteInTouchReminder(rem.id)}
                      aria-label={`${rem.title} löschen`}
                      className={`senior-tactile w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 3: CONTACTS & EMERGENCY PASS ==================== */}
      {activeTab === 'contacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
            <div>
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                Familien-Kontakte
              </h2>
              <p className={`text-sm font-bold ${tokens.textSecondary} mt-1`}>
                Mit dem Stern legen Sie den Haupt-Notfallkontakt fest.
              </p>
            </div>

            <div className={`divide-y ${tokens.divider}`}>
              {contacts.map((contact) => (
                <div
                  key={contact.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xl font-bold truncate flex items-center gap-2">
                      <span>
                        {contact.name} ({contact.relation})
                      </span>
                      {contact.isEmergencyPrimary && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#F4B070] text-[#43535A] text-xs font-extrabold">
                          Notfallkontakt
                        </span>
                      )}
                    </div>
                    <div className={`text-base tabular-nums ${tokens.textSecondary}`}>
                      {contact.phone}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      aria-label={`${contact.name} als Haupt-Notfallkontakt festlegen`}
                      onClick={() => {
                        onSetPrimaryEmergencyContact(contact.id);
                        setSavedNote(`${contact.name} ist jetzt Haupt-Notfallkontakt.`);
                      }}
                      className={`senior-tactile min-h-[46px] min-w-[46px] px-3 rounded-xl flex items-center justify-center cursor-pointer ${
                        contact.isEmergencyPrimary
                          ? 'bg-[#F4B070] text-[#43535A] border-2 border-[#D98F4A]'
                          : tokens.secondaryButton
                      }`}
                    >
                      <Star
                        className={`w-5 h-5 ${contact.isEmergencyPrimary ? 'fill-current' : ''}`}
                      />
                    </button>
                    {contacts.length > 1 && (
                      <button
                        type="button"
                        aria-label={`${contact.name} entfernen`}
                        onClick={() => {
                          onRemoveContact(contact.id);
                          setSavedNote(`${contact.name} wurde entfernt.`);
                        }}
                        className={`senior-tactile min-h-[46px] min-w-[46px] px-3 rounded-xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddContactSubmit} className="flex flex-col gap-3 pt-2">
              <div className={`text-lg font-bold ${tokens.textSecondary}`}>
                Neuen Kontakt hinzufügen
              </div>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name (z. B. Nachbarin Ingrid)"
                className={`min-h-[56px] rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={newRelation}
                  onChange={(e) => setNewRelation(e.target.value)}
                  placeholder="Beziehung (z. B. Nachbarin)"
                  className={`min-h-[56px] rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
                />
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="Telefonnummer"
                  className={`min-h-[56px] rounded-2xl px-4 py-3 text-lg tabular-nums ${tokens.inputBg}`}
                />
              </div>
              <button
                type="submit"
                disabled={!newName.trim() || !newPhone.trim()}
                className={`senior-tactile min-h-[62px] rounded-2xl px-5 py-3 flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer ${
                  newName.trim() && newPhone.trim()
                    ? 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
                    : 'bg-slate-300 text-slate-600 border-2 border-slate-300 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
                }`}
              >
                <Plus className="w-6 h-6" />
                <span>Kontakt speichern</span>
              </button>
            </form>
          </section>

          <section className={`rounded-3xl p-6 flex flex-col gap-4 ${tokens.surface}`}>
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Notfallpass bearbeiten
            </h2>

            <label className="flex flex-col gap-1.5">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>
                Vollständiger Name
              </span>
              <input
                type="text"
                value={emergencyPass.fullName}
                onChange={(e) =>
                  onUpdateEmergencyPass({ ...emergencyPass, fullName: e.target.value })
                }
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>
                  Geburtsjahr
                </span>
                <input
                  type="text"
                  value={emergencyPass.birthYear}
                  onChange={(e) =>
                    onUpdateEmergencyPass({ ...emergencyPass, birthYear: e.target.value })
                  }
                  className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg tabular-nums ${tokens.inputBg}`}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>
                  Blutgruppe
                </span>
                <input
                  type="text"
                  value={emergencyPass.bloodType}
                  onChange={(e) =>
                    onUpdateEmergencyPass({ ...emergencyPass, bloodType: e.target.value })
                  }
                  className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
                />
              </label>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>
                Allergien
              </span>
              <input
                type="text"
                value={emergencyPass.allergies}
                onChange={(e) =>
                  onUpdateEmergencyPass({ ...emergencyPass, allergies: e.target.value })
                }
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>
                Wichtige Medikamente
              </span>
              <input
                type="text"
                value={emergencyPass.medications}
                onChange={(e) =>
                  onUpdateEmergencyPass({ ...emergencyPass, medications: e.target.value })
                }
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>
                Wohnadresse
              </span>
              <input
                type="text"
                value={emergencyPass.address}
                onChange={(e) =>
                  onUpdateEmergencyPass({ ...emergencyPass, address: e.target.value })
                }
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />
            </label>
          </section>
        </div>
      )}

      {/* ==================== TAB 4: APPEARANCE & PIN PROTECTION ==================== */}
      {activeTab === 'appearance' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                Darstellung der Tasten
              </h2>

              <div className="grid grid-cols-1 gap-3">
                {displayOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ displayMode: opt.value });
                      onPlayFeedback(`Darstellung: ${opt.label}`);
                    }}
                    className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer ${
                      settings.displayMode === opt.value
                        ? tokens.accentButton
                        : tokens.secondaryButton
                    }`}
                  >
                    <div>
                      <div className="text-xl font-extrabold">{opt.label}</div>
                      <div className="text-base opacity-85">{opt.hint}</div>
                    </div>
                    <span className="text-lg font-extrabold whitespace-nowrap">
                      {settings.displayMode === opt.value ? 'Aktiv' : 'Wählen'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="pt-2">
                <div className={`text-lg font-bold mb-3 ${tokens.textSecondary}`}>
                  Anzahl der Start-Tasten
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {tileCountOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ tileCount: opt.value });
                        onPlayFeedback(opt.label);
                      }}
                      className={`senior-tactile min-h-[64px] rounded-2xl px-3 sm:px-4 py-3 text-base sm:text-lg font-extrabold leading-tight text-center cursor-pointer min-w-0 ${
                        settings.tileCount === opt.value
                          ? tokens.accentButton
                          : tokens.secondaryButton
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                Lesbarkeit & Bedienung
              </h2>

              <div>
                <div className={`text-lg font-bold mb-3 ${tokens.textSecondary}`}>
                  Farbschema & Kontrast
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {themeOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ theme: opt.value });
                        onPlayFeedback(`Farbschema ${opt.label}`);
                      }}
                      className={`senior-tactile min-h-[60px] rounded-2xl px-4 py-3 text-lg font-extrabold cursor-pointer ${
                        settings.theme === opt.value
                          ? tokens.accentButton
                          : tokens.secondaryButton
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className={`text-lg font-bold mb-3 ${tokens.textSecondary}`}>
                  Schriftgröße
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {fontOptions.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onUpdateSettings({ fontScale: opt.value });
                        onPlayFeedback(`Schriftgröße ${opt.label}`);
                      }}
                      className={`senior-tactile min-h-[60px] rounded-2xl px-4 py-3 text-xl font-extrabold cursor-pointer ${
                        settings.fontScale === opt.value
                          ? tokens.accentButton
                          : tokens.secondaryButton
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !settings.speakAloud;
                    onUpdateSettings({ speakAloud: next });
                    onPlayFeedback(next ? 'Sprachausgabe eingeschaltet' : 'Sprachausgabe ausgeschaltet');
                  }}
                  className={`senior-tactile min-h-[64px] rounded-2xl px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer ${
                    settings.speakAloud ? tokens.accentButton : tokens.secondaryButton
                  }`}
                >
                  <span className="text-lg font-extrabold">Tasten laut vorlesen</span>
                  <span className="text-lg font-extrabold whitespace-nowrap">
                    {settings.speakAloud ? 'Ein' : 'Aus'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !settings.confirmBeforeCall;
                    onUpdateSettings({ confirmBeforeCall: next });
                    onPlayFeedback(
                      next
                        ? 'Nachfrage vor Anrufen eingeschaltet'
                        : 'Direkt anrufen ohne Nachfrage'
                    );
                  }}
                  className={`senior-tactile min-h-[64px] rounded-2xl px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer ${
                    settings.confirmBeforeCall ? tokens.accentButton : tokens.secondaryButton
                  }`}
                >
                  <span className="text-lg font-extrabold">Vor Anrufen nachfragen</span>
                  <span className="text-lg font-extrabold whitespace-nowrap">
                    {settings.confirmBeforeCall ? 'Ein' : 'Aus'}
                  </span>
                </button>
              </div>
            </section>
          </div>

          {/* Caregiver Android App Whitelist */}
          <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
            <div className="flex items-start gap-4">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                  tokens.isContrast
                    ? 'bg-[#FFE600] text-black'
                    : 'bg-[#F4B070] text-[#43535A]'
                }`}
              >
                <Grid2x2 className="w-8 h-8" strokeWidth={2.4} />
              </div>
              <div>
                <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                  Freigegebene Android-Apps (Whitelist)
                </h2>
                <p className={`text-base sm:text-lg ${tokens.textSecondary} mt-1`}>
                  Wählen Sie 2–6 vertraute Apps (z. B. WhatsApp, DB Navigator, E-Mail), die als große sichere Tasten auf dem Startbildschirm erscheinen.
                  {!appsNative ? ' (Vorschau-Liste im Browser – auf dem Handy erscheinen alle installierten Apps.)' : ''}
                </p>
              </div>
            </div>

            <input
              type="text"
              value={appSearch}
              onChange={(e) => setAppSearch(e.target.value)}
              placeholder="Installierte App suchen…"
              className={`w-full min-h-[54px] rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
              {installedApps
                .filter((a) =>
                  appSearch.trim()
                    ? a.label.toLowerCase().includes(appSearch.trim().toLowerCase())
                    : true
                )
                .slice(0, 40)
                .map((app) => {
                  const selected = approvedApps.some((x) => x.packageName === app.packageName);
                  return (
                    <button
                      key={app.packageName}
                      type="button"
                      onClick={() => toggleApprovedApp(app)}
                      className={`senior-tactile w-full min-h-[60px] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer ${
                        selected ? tokens.accentButton : tokens.secondaryButton
                      }`}
                    >
                      <span className="text-lg font-extrabold truncate">{app.label}</span>
                      <span className="text-base font-extrabold shrink-0">
                        {selected ? 'Freigegeben' : 'Hinzufügen'}
                      </span>
                    </button>
                  );
                })}
            </div>
          </section>

          {/* Protection for Settings Button (3s Hold + Caregiver PIN) */}
          <section className={`rounded-3xl p-6 flex flex-col gap-5 ${tokens.surface}`}>
            <div className="flex items-start gap-4">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                  tokens.isContrast
                    ? 'bg-[#FFE600] text-black'
                    : 'bg-[#8D72CE] text-white'
                }`}
              >
                <ShieldCheck className="w-8 h-8" strokeWidth={2.4} />
              </div>
              <div>
                <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                  Schutz für „Einrichten“ (Angehörigen-Sperre)
                </h2>
                <p className={`text-base sm:text-lg ${tokens.textSecondary} mt-1`}>
                  Zum Öffnen von „Einrichten“ (ganz unten) muss die Taste 3 Sekunden gedrückt gehalten und die 4-stellige PIN eingegeben werden.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const next = !settings.settingsLockEnabled;
                onUpdateSettings({ settingsLockEnabled: next });
                setSavedNote(
                  next
                    ? 'Schutz für „Einrichten“ (3 Sek. halten + PIN) ist eingeschaltet.'
                    : 'Schutz für „Einrichten“ wurde ausgeschaltet.'
                );
                onPlayFeedback(next ? 'Einrichten-Schutz eingeschaltet' : 'Einrichten-Schutz ausgeschaltet');
              }}
              className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer ${
                settings.settingsLockEnabled ? tokens.accentButton : tokens.secondaryButton
              }`}
            >
              <span className="text-lg sm:text-xl font-extrabold flex items-center gap-3">
                <Lock className="w-6 h-6 shrink-0" />
                <span>3 Sekunden halten + 4-stellige PIN</span>
              </span>
              <span className="text-lg sm:text-xl font-extrabold whitespace-nowrap">
                {settings.settingsLockEnabled ? 'Aktiv' : 'Aus'}
              </span>
            </button>

            <form onSubmit={handleSavePinSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end pt-1">
              <label className="flex flex-col gap-1.5">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>
                  Neue 4-stellige PIN
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinDraft}
                  onChange={(e) => {
                    setPinError('');
                    setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  placeholder="z. B. 2580"
                  className={`min-h-[56px] rounded-2xl px-4 py-2 text-2xl font-extrabold tracking-widest tabular-nums ${tokens.inputBg}`}
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className={`text-base font-bold ${tokens.textSecondary}`}>
                  Neue PIN wiederholen
                </span>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinConfirm}
                  onChange={(e) => {
                    setPinError('');
                    setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  placeholder="Wiederholen"
                  className={`min-h-[56px] rounded-2xl px-4 py-2 text-2xl font-extrabold tracking-widest tabular-nums ${tokens.inputBg}`}
                />
              </label>

              <button
                type="submit"
                disabled={pinDraft.length !== 4 || pinConfirm.length !== 4}
                className={`senior-tactile w-full min-h-[56px] rounded-2xl px-5 py-3 text-lg font-extrabold cursor-pointer ${
                  pinDraft.length === 4 && pinConfirm.length === 4
                    ? 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
                    : 'bg-slate-300 text-slate-600 border-2 border-slate-300 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
                }`}
              >
                PIN speichern
              </button>
            </form>

            {pinError && (
              <p role="alert" className="text-base font-extrabold text-[#B91C1C] dark:text-red-400">
                {pinError}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
