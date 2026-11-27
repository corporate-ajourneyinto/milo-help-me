import { useMemo, useState } from 'react';
import {
  BellRing,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Phone,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import { InTouchReminder } from '../types/intouch';
import {
  LauncherSettings,
  ScheduleCategory,
  ScheduleItem,
} from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { speakGerman } from '../utils/speech';

interface ScheduleScreenProps {
  settings: LauncherSettings;
  items: ScheduleItem[];
  inTouchReminders: InTouchReminder[];
  onToggleItem: (id: string) => void;
  onAddItem: (item: Omit<ScheduleItem, 'id' | 'completed'>) => void;
  onDeleteItem: (id: string) => void;
  onTriggerInTouchReminder: (reminder: InTouchReminder) => void;
  onPlayFeedback: (spoken?: string) => void;
}

const WEEKDAYS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONTHS_DE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

function toIsoDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

type UnifiedEntry =
  | { kind: 'schedule'; time: string; item: ScheduleItem }
  | { kind: 'intouch'; time: string; reminder: InTouchReminder };

export function ScheduleScreen({
  settings,
  items,
  inTouchReminders,
  onToggleItem,
  onAddItem,
  onDeleteItem,
  onTriggerInTouchReminder,
  onPlayFeedback,
}: ScheduleScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);
  const [viewYear, setViewYear] = useState<number>(() => new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => new Date().getMonth());

  // Quick-Add form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftTime, setDraftTime] = useState('10:00');
  const [draftDetail, setDraftDetail] = useState('');
  const [draftCategory, setDraftCategory] = useState<ScheduleCategory>('Arzttermin');
  const [draftDaily, setDraftDaily] = useState(false);

  const activeInTouch = useMemo(
    () => inTouchReminders.filter((r) => r.enabled),
    [inTouchReminders]
  );

  // Build calendar cells for current month (Monday-first)
  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> convert to Mon=0..Sun=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: { iso: string | null; dayNum: number | null }[] = [];
    for (let i = 0; i < startOffset; i += 1) {
      cells.push({ iso: null, dayNum: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({ iso: toIsoDate(d), dayNum: day });
    }
    return cells;
  }, [viewYear, viewMonth]);

  // Dates that have specific one-off appointments
  const datesWithAppointments = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (item.date) {
        map.set(item.date, (map.get(item.date) || 0) + 1);
      }
    }
    return map;
  }, [items]);

  const hasDailyEntries = useMemo(
    () => items.some((i) => !i.date) || activeInTouch.length > 0,
    [items, activeInTouch]
  );

  // Unified chronological list of ALL reminders for selected day
  const dayEntries = useMemo<UnifiedEntry[]>(() => {
    const scheduleForDay: UnifiedEntry[] = items
      .filter((item) => !item.date || item.date === selectedIso)
      .map((item) => ({ kind: 'schedule', time: item.time, item }));

    const inTouchForDay: UnifiedEntry[] = activeInTouch.map((reminder) => ({
      kind: 'intouch',
      time: reminder.time,
      reminder,
    }));

    return [...scheduleForDay, ...inTouchForDay].sort((a, b) =>
      a.time.localeCompare(b.time)
    );
  }, [items, activeInTouch, selectedIso]);

  const selectedDateLabel = useMemo(() => {
    const dateObj = parseIsoDate(selectedIso);
    const formatted = dateObj.toLocaleDateString('de-DE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return selectedIso === todayIso ? `Heute, ${formatted}` : formatted;
  }, [selectedIso, todayIso]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
    onPlayFeedback('Vorheriger Monat');
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
    onPlayFeedback('Nächster Monat');
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedIso(todayIso);
    onPlayFeedback('Heute ausgewählt');
  };

  const handleSpeakDay = () => {
    if (dayEntries.length === 0) {
      speakGerman(`Für ${selectedDateLabel} sind keine Erinnerungen eingetragen.`);
      return;
    }
    const parts = dayEntries.map((entry) => {
      if (entry.kind === 'schedule') {
        return `Um ${entry.item.time} Uhr: ${entry.item.title}`;
      }
      return `Um ${entry.reminder.time} Uhr ein Memory Erinnerungs-Anruf: ${entry.reminder.title}`;
    });
    speakGerman(`Erinnerungen für ${selectedDateLabel}: ${parts.join('. ')}`);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftTitle.trim() || !draftTime.trim()) return;
    onAddItem({
      time: draftTime,
      title: draftTitle.trim(),
      detail: draftDetail.trim() || 'Erinnerung im Kalender',
      category: draftCategory,
      date: draftDaily ? undefined : selectedIso,
    });
    setDraftTitle('');
    setDraftDetail('');
    setShowAddForm(false);
    onPlayFeedback('Neuer Termin im Kalender gespeichert');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary} flex items-center gap-3`}>
            <CalendarDays className="w-8 h-8 shrink-0 text-[#8D72CE]" strokeWidth={2.4} />
            <span>Kalender & Erinnerungen</span>
          </h1>
          <p className={`text-lg font-bold ${tokens.textSecondary} mt-1`}>
            Alle Termine, Tabletten und Memory-Anrufe auf einen Blick
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleSpeakDay}
            className={`senior-tactile w-full sm:w-auto min-h-[56px] px-4 sm:px-5 py-3 rounded-2xl flex items-center justify-center gap-2 text-base sm:text-xl font-bold cursor-pointer ${tokens.secondaryButton}`}
          >
            <Volume2 className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            <span>Tag vorlesen</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className={`senior-tactile w-full sm:w-auto min-h-[56px] px-4 sm:px-5 py-3 rounded-2xl flex items-center justify-center gap-2 text-base sm:text-xl font-bold cursor-pointer ${tokens.accentButton}`}
          >
            <Plus className="w-5 h-5 sm:w-6 sm:h-6 shrink-0" />
            <span>Neuer Termin</span>
          </button>
        </div>
      </div>

      {/* Collapsible Quick Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className={`rounded-3xl p-6 flex flex-col gap-4 ${tokens.surface}`}
        >
          <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Neue Erinnerung für {selectedDateLabel}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>Uhrzeit</span>
              <input
                type="time"
                value={draftTime}
                onChange={(e) => setDraftTime(e.target.value)}
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-xl font-bold tabular-nums ${tokens.inputBg}`}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>Kategorie</span>
              <select
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as ScheduleCategory)}
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg font-bold ${tokens.inputBg}`}
              >
                <option value="Arzttermin">Arzttermin</option>
                <option value="Medikamente">Medikamente</option>
                <option value="Familie">Familie</option>
                <option value="Alltag">Alltag</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>Wiederholung</span>
              <button
                type="button"
                onClick={() => setDraftDaily((v) => !v)}
                className={`senior-tactile min-h-[54px] rounded-2xl px-4 py-2 text-lg font-extrabold cursor-pointer ${
                  draftDaily ? tokens.accentButton : tokens.secondaryButton
                }`}
              >
                {draftDaily ? 'Jeden Tag' : 'Nur an diesem Tag'}
              </button>
            </label>
          </div>

          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Titel (z. B. Zahnarzt, Besuch von Enkelkindern…)"
            className={`min-h-[56px] rounded-2xl px-4 py-3 text-xl ${tokens.inputBg}`}
          />

          <input
            type="text"
            value={draftDetail}
            onChange={(e) => setDraftDetail(e.target.value)}
            placeholder="Kurze Notiz (optional)"
            className={`min-h-[54px] rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
            <button
              type="submit"
              disabled={!draftTitle.trim()}
              className={`senior-tactile w-full min-h-[58px] px-6 py-3 rounded-2xl text-xl font-extrabold cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
            >
              Termin speichern
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className={`senior-tactile w-full min-h-[58px] px-6 py-3 rounded-2xl text-xl font-bold cursor-pointer ${tokens.secondaryButton}`}
            >
              Abbrechen
            </button>
          </div>
        </form>
      )}

      {/* Main 2-Column Layout: Monthly Calendar + Selected Day Agenda */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Monthly Calendar Card */}
        <section className={`lg:col-span-5 rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Vorheriger Monat"
              className={`senior-tactile w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
            >
              <ChevronLeft className="w-7 h-7" />
            </button>

            <div className="text-center">
              <div className={`text-2xl font-extrabold ${tokens.textPrimary}`}>
                {MONTHS_DE[viewMonth]} {viewYear}
              </div>
              {selectedIso !== todayIso && (
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="text-sm font-extrabold text-[#6B4FB3] dark:text-[#C5B3EE] underline mt-0.5 cursor-pointer"
                >
                  Zu Heute springen
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Nächster Monat"
              className={`senior-tactile w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>

          {/* Weekday Headings */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS_DE.map((wd) => (
              <div
                key={wd}
                className={`text-sm sm:text-base font-extrabold py-1 ${tokens.textSecondary}`}
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell.iso || cell.dayNum === null) {
                return <div key={`empty-${idx}`} className="min-h-[52px]" />;
              }
              const isSelected = cell.iso === selectedIso;
              const isToday = cell.iso === todayIso;
              const datedCount = datesWithAppointments.get(cell.iso) || 0;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => {
                    setSelectedIso(cell.iso!);
                    onPlayFeedback(`${cell.dayNum}. ${MONTHS_DE[viewMonth]}`);
                  }}
                  aria-pressed={isSelected}
                  className={`senior-tactile min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer border-2 transition-colors ${
                    isSelected
                      ? tokens.isContrast
                        ? 'bg-[#FFE600] text-black border-[#FFE600] font-extrabold'
                        : 'bg-[#8D72CE] text-white border-[#7356B8] font-extrabold'
                      : isToday
                        ? tokens.isContrast
                          ? 'bg-[#1D1D1D] text-[#FFE600] border-[#FFE600] font-extrabold'
                          : 'bg-[#F4B070]/35 text-[#43535A] border-[#F4B070] font-extrabold dark:bg-[#F4B070]/25 dark:text-[#F8F7F4]'
                        : `${tokens.surfaceSubtle} hover:border-[#8D72CE]`
                  }`}
                >
                  <span className="text-lg font-extrabold tabular-nums leading-none">
                    {cell.dayNum}
                  </span>
                  <span className="flex items-center gap-1 h-2">
                    {datedCount > 0 && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isSelected ? 'bg-white' : 'bg-[#8D72CE]'
                        }`}
                      />
                    )}
                    {hasDailyEntries && (
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isSelected ? 'bg-[#F4B070]' : 'bg-[#F4B070]'
                        }`}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Clear Legend */}
          <div className={`flex flex-wrap items-center gap-4 pt-2 border-t ${tokens.divider} text-sm font-bold ${tokens.textSecondary}`}>
            <span className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#8D72CE]" />
              <span>Besonderer Termin</span>
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#F4B070]" />
              <span>Tägliche Erinnerung</span>
            </span>
          </div>
        </section>

        {/* Unified Day Agenda */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              {selectedDateLabel}
            </h2>
            <span className={`text-base sm:text-lg font-bold tabular-nums ${tokens.textSecondary}`}>
              {dayEntries.length} Erinnerungen
            </span>
          </div>

          {dayEntries.length === 0 ? (
            <div className={`rounded-3xl p-8 text-center ${tokens.surface}`}>
              <p className={`${textScale.body} ${tokens.textSecondary}`}>
                Für diesen Tag sind noch keine Erinnerungen eingetragen.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {dayEntries.map((entry) => {
                if (entry.kind === 'intouch') {
                  const rem = entry.reminder;
                  return (
                    <div
                      key={`intouch-${rem.id}`}
                      className={`rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-2 ${
                        tokens.isContrast
                          ? 'bg-[#111111] text-white border-[#FFE600]'
                          : 'bg-[#FEF6ED] text-[#43535A] border-[#F4B070] dark:bg-[#332A22] dark:text-[#F8F7F4] dark:border-[#F4B070]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#F4B070] text-[#43535A] text-sm font-extrabold">
                            <BellRing className="w-4 h-4 shrink-0" />
                            <span>Memory Anruf · {rem.category}</span>
                          </span>
                          <span className={`text-sm font-bold ${tokens.textSecondary}`}>
                            von {rem.caregiverName}
                          </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                          {rem.time} Uhr · {rem.title}
                        </div>
                        <p className={`${textScale.body} opacity-90 mt-1`}>
                          „{rem.message}“
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onTriggerInTouchReminder(rem)}
                        className="senior-tactile w-full sm:w-auto min-h-[58px] px-5 py-3 rounded-2xl bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] flex items-center justify-center gap-2 text-lg font-extrabold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Phone className="w-5 h-5 shrink-0" />
                        <span>Anhören</span>
                      </button>
                    </div>
                  );
                }

                const item = entry.item;
                return (
                  <div
                    key={item.id}
                    className={`rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-4 border-2 ${
                      item.completed
                        ? tokens.isContrast
                          ? 'bg-[#162916] text-white border-[#FFE600]'
                          : 'bg-[#F3EFFB] text-[#43535A] border-[#8D72CE] dark:bg-[#2A2338] dark:text-[#F8F7F4] dark:border-[#8D72CE]'
                        : `${tokens.surface}`
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleItem(item.id)}
                      aria-pressed={item.completed}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className={`px-3 py-0.5 rounded-xl text-sm font-extrabold ${
                            item.date
                              ? 'bg-[#8D72CE] text-white'
                              : tokens.surfaceSubtle
                          }`}
                        >
                          {item.date ? 'Termin' : 'Täglich'}
                          {item.category ? ` · ${item.category}` : ''}
                        </span>
                      </div>
                      <div className="text-xl sm:text-2xl font-extrabold tabular-nums">
                        {item.time} Uhr · {item.title}
                      </div>
                      <p className={`${textScale.body} ${tokens.textSecondary} mt-1`}>
                        {item.detail}
                      </p>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleItem(item.id)}
                        aria-label={item.completed ? 'Als offen markieren' : 'Als erledigt markieren'}
                        className={`senior-tactile w-16 h-16 rounded-2xl border-2 flex items-center justify-center cursor-pointer ${
                          item.completed
                            ? tokens.isContrast
                              ? 'bg-[#FFE600] text-black border-[#FFE600]'
                              : 'bg-[#8D72CE] text-white border-[#7356B8]'
                            : tokens.secondaryButton
                        }`}
                      >
                        {item.completed ? (
                          <Check className="w-9 h-9" strokeWidth={3} />
                        ) : (
                          <span className="text-sm font-extrabold">Offen</span>
                        )}
                      </button>

                      {item.date && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteItem(item.id);
                            onPlayFeedback(`${item.title} entfernt`);
                          }}
                          aria-label={`${item.title} löschen`}
                          className={`senior-tactile w-12 h-16 rounded-2xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
