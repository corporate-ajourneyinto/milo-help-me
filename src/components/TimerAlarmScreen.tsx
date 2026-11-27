import { useState } from 'react';
import {
  AlarmClock,
  Bell,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { LauncherSettings, SeniorAlarm } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { openAndroidAlarms } from '../utils/nativeDevice';

interface TimerAlarmScreenProps {
  settings: LauncherSettings;
  timerSecondsLeft: number;
  timerRunning: boolean;
  timerLabel: string;
  alarms: SeniorAlarm[];
  onStartTimer: (seconds: number, label: string) => void;
  onToggleTimerPause: () => void;
  onResetTimer: () => void;
  onAddAlarm: (time: string, label: string) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
  onPlayFeedback: (spoken?: string) => void;
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimerAlarmScreen({
  settings,
  timerSecondsLeft,
  timerRunning,
  timerLabel,
  alarms,
  onStartTimer,
  onToggleTimerPause,
  onResetTimer,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
  onPlayFeedback,
}: TimerAlarmScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [alarmHour, setAlarmHour] = useState(7);
  const [alarmMinute, setAlarmMinute] = useState(30);
  const [alarmLabel, setAlarmLabel] = useState('Aufstehen');
  const [notice, setNotice] = useState('');

  const presets = [
    { minutes: 5, label: '5 Min', desc: 'Tee / Kurz' },
    { minutes: 10, label: '10 Min', desc: 'Kochen' },
    { minutes: 15, label: '15 Min', desc: 'Pause' },
    { minutes: 30, label: '30 Min', desc: 'Ofen / Ruhe' },
  ];

  const handleSaveAlarm = () => {
    const timeStr = `${String(alarmHour).padStart(2, '0')}:${String(alarmMinute).padStart(2, '0')}`;
    const cleanLabel = alarmLabel.trim() || 'Wecker';
    onAddAlarm(timeStr, cleanLabel);
    setNotice(`Wecker für ${timeStr} Uhr („${cleanLabel}“) gespeichert.`);
    onPlayFeedback(`Wecker auf ${timeStr} Uhr gestellt`);
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary} flex items-center gap-3`}>
          <Timer className="w-8 h-8 text-[#8D72CE] shrink-0" />
          <span>Küchen-Timer & Wecker</span>
        </h1>
        <p className={`text-lg mt-1 ${tokens.textSecondary}`}>
          Ein Tippen genügt – der Timer läuft weiter, auch wenn Sie zur Startseite zurückgehen.
        </p>
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-3xl p-4 border-2 text-lg font-extrabold ${
            tokens.isContrast
              ? 'bg-[#FFE600] text-black border-[#FFE600]'
              : 'bg-[#F3EFFB] text-[#43535A] border-[#8D72CE]'
          }`}
        >
          {notice}
        </div>
      )}

      {/* 1. KITCHEN & MEDICATION TIMER */}
      <section aria-label="Küchen-Timer" className={`rounded-3xl p-5 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
        <div className="text-center flex flex-col items-center gap-2">
          <div className={`text-lg font-bold ${tokens.textSecondary}`}>
            {timerSecondsLeft > 0 ? timerLabel || 'Timer läuft' : 'Zeit wählen zum Starten'}
          </div>
          <div className={`font-display text-6xl sm:text-7xl font-extrabold tabular-nums ${tokens.textPrimary}`}>
            {formatCountdown(timerSecondsLeft)}
          </div>
        </div>

        {/* 1-Tap Presets */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {presets.map((p) => (
            <button
              key={p.minutes}
              type="button"
              onClick={() => {
                onStartTimer(p.minutes * 60, `${p.minutes}-Minuten-Timer (${p.desc})`);
                setNotice('');
              }}
              className={`senior-tactile w-full min-h-[76px] rounded-2xl p-3 flex flex-col items-center justify-center text-center cursor-pointer ${tokens.accentButton}`}
            >
              <span className="text-2xl font-extrabold">{p.label}</span>
              <span className="text-sm font-bold opacity-90">{p.desc}</span>
            </button>
          ))}
        </div>

        {/* Timer Controls */}
        {timerSecondsLeft > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={onToggleTimerPause}
              className={`senior-tactile w-full min-h-[64px] px-5 py-3 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${
                timerRunning
                  ? 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A]'
                  : 'bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132]'
              }`}
            >
              {timerRunning ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6" />}
              <span>{timerRunning ? 'Pause' : 'Weiter'}</span>
            </button>

            <button
              type="button"
              onClick={() => onStartTimer(timerSecondsLeft + 60, timerLabel || 'Timer')}
              className={`senior-tactile w-full min-h-[64px] px-5 py-3 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.secondaryButton}`}
            >
              <Plus className="w-6 h-6" />
              <span>+ 1 Min</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onResetTimer();
                onPlayFeedback('Timer gestoppt');
              }}
              className="senior-tactile w-full min-h-[64px] px-5 py-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white border-2 border-[#991B1B] text-xl font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-6 h-6" />
              <span>Stopp</span>
            </button>
          </div>
        )}
      </section>

      {/* 2. BUILT-IN MILO ALARM CLOCK */}
      <section aria-label="Wecker in Milo" className={`rounded-3xl p-5 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className={`${textScale.tileTitle} ${tokens.textPrimary} flex items-center gap-2.5`}>
            <AlarmClock className="w-7 h-7 text-[#8D72CE] shrink-0" />
            <span>Mein Wecker</span>
          </h2>
          <button
            type="button"
            onClick={async () => {
              const ok = await openAndroidAlarms();
              if (ok) {
                onPlayFeedback('Android-Wecker wird geöffnet');
              } else {
                setNotice('Der System-Wecker öffnet sich direkt auf dem Android-Handy.');
              }
            }}
            className={`senior-tactile w-full sm:w-auto min-h-[52px] px-4 py-2.5 rounded-2xl text-base font-extrabold cursor-pointer ${tokens.secondaryButton}`}
          >
            Android-Uhr öffnen
          </button>
        </div>

        {/* Simple Hour / Minute Stepper */}
        <div className={`rounded-2xl p-4 sm:p-5 flex flex-col gap-4 ${tokens.surfaceSubtle}`}>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col items-center gap-2">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>Stunde</span>
              <div className="flex items-center gap-2 w-full">
                <button
                  type="button"
                  onClick={() => setAlarmHour((h) => (h + 23) % 24)}
                  className={`senior-tactile flex-1 min-h-[56px] rounded-2xl text-2xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  −
                </button>
                <span className={`font-display text-3xl sm:text-4xl font-extrabold tabular-nums min-w-[3.2rem] text-center ${tokens.textPrimary}`}>
                  {String(alarmHour).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setAlarmHour((h) => (h + 1) % 24)}
                  className={`senior-tactile flex-1 min-h-[56px] rounded-2xl text-2xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <span className={`text-base font-bold ${tokens.textSecondary}`}>Minute</span>
              <div className="flex items-center gap-2 w-full">
                <button
                  type="button"
                  onClick={() => setAlarmMinute((m) => (m + 55) % 60)}
                  className={`senior-tactile flex-1 min-h-[56px] rounded-2xl text-2xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  −
                </button>
                <span className={`font-display text-3xl sm:text-4xl font-extrabold tabular-nums min-w-[3.2rem] text-center ${tokens.textPrimary}`}>
                  {String(alarmMinute).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setAlarmMinute((m) => (m + 5) % 60)}
                  className={`senior-tactile flex-1 min-h-[56px] rounded-2xl text-2xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <input
            type="text"
            value={alarmLabel}
            onChange={(e) => setAlarmLabel(e.target.value)}
            placeholder="Name (z. B. Aufstehen, Tabletten)"
            className={`w-full min-h-[56px] rounded-2xl px-4 py-3 text-xl ${tokens.inputBg}`}
          />

          <button
            type="button"
            onClick={handleSaveAlarm}
            className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-2.5 cursor-pointer ${tokens.accentButton}`}
          >
            <Bell className="w-6 h-6 shrink-0" />
            <span>
              Wecker für {String(alarmHour).padStart(2, '0')}:{String(alarmMinute).padStart(2, '0')} Uhr speichern
            </span>
          </button>
        </div>

        {/* Active Alarms List */}
        {alarms.length === 0 ? (
          <p className={`text-lg ${tokens.textSecondary}`}>
            Noch kein Wecker gespeichert. Stellen Sie oben einfach die gewünschte Uhrzeit ein.
          </p>
        ) : (
          <div className="flex flex-col gap-3">
            {alarms.map((alarm) => (
              <div
                key={alarm.id}
                className={`rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${tokens.surfaceSubtle}`}
              >
                <div>
                  <div className={`font-display text-3xl font-extrabold tabular-nums ${tokens.textPrimary}`}>
                    {alarm.time} Uhr
                  </div>
                  <div className={`text-lg font-bold ${tokens.textSecondary}`}>
                    {alarm.label}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleAlarm(alarm.id);
                      onPlayFeedback(
                        alarm.enabled
                          ? `Wecker ${alarm.time} Uhr ausgeschaltet`
                          : `Wecker ${alarm.time} Uhr eingeschaltet`
                      );
                    }}
                    className={`senior-tactile w-full min-h-[54px] px-4 py-2 rounded-2xl text-lg font-extrabold cursor-pointer ${
                      alarm.enabled ? tokens.accentButton : tokens.secondaryButton
                    }`}
                  >
                    {alarm.enabled ? 'Ein' : 'Aus'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteAlarm(alarm.id);
                      onPlayFeedback('Wecker gelöscht');
                    }}
                    aria-label={`Wecker ${alarm.time} Uhr löschen`}
                    className={`senior-tactile w-full min-h-[54px] px-4 py-2 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${tokens.secondaryButton}`}
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>Löschen</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
