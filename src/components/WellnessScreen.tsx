import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Footprints,
  HeartPulse,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  Wind,
} from 'lucide-react';
import {
  LauncherSettings,
  ScheduleItem,
  WellnessExercise,
  WellnessProgress,
} from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { speakGerman } from '../utils/speech';
import {
  getHardwareStepCount,
  requestStepPermission,
  StepCountStatus,
} from '../utils/nativeDevice';
import { ResilientImage } from './ResilientImage';

interface WellnessScreenProps {
  settings: LauncherSettings;
  exercises: WellnessExercise[];
  progress: WellnessProgress;
  schedule: ScheduleItem[];
  onToggleExerciseDone: (exerciseId: string) => void;
  onMarkExerciseDone: (exerciseId: string) => void;
  onSetWaterGlasses: (count: number) => void;
  onAddCalmBreath: () => void;
  onAddManualSteps?: (delta: number) => void;
  onToggleScheduleItem: (id: string) => void;
  onPlayFeedback: (spoken?: string) => void;
}

type WellnessTab = 'exercises' | 'breathing' | 'hydration';

interface BreathPhase {
  key: 'inhale' | 'hold' | 'exhale';
  label: string;
  spoken: string;
  seconds: number;
  scaleClass: string;
}

const BREATH_PHASES: BreathPhase[] = [
  {
    key: 'inhale',
    label: 'Langsam einatmen',
    spoken: 'Langsam durch die Nase einatmen',
    seconds: 4,
    scaleClass: 'scale-110',
  },
  {
    key: 'hold',
    label: 'Kurz halten',
    spoken: 'Kurz halten',
    seconds: 2,
    scaleClass: 'scale-110',
  },
  {
    key: 'exhale',
    label: 'Sanft ausatmen',
    spoken: 'Und ganz sanft wieder ausatmen',
    seconds: 6,
    scaleClass: 'scale-75',
  },
];

export function WellnessScreen({
  settings,
  exercises,
  progress,
  schedule,
  onToggleExerciseDone,
  onMarkExerciseDone,
  onSetWaterGlasses,
  onAddCalmBreath,
  onAddManualSteps,
  onToggleScheduleItem,
  onPlayFeedback,
}: WellnessScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [activeTab, setActiveTab] = useState<WellnessTab>('exercises');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [stepStatus, setStepStatus] = useState<StepCountStatus>({
    steps: 0,
    sensorAvailable: false,
    permissionGranted: false,
  });

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const st = await getHardwareStepCount();
      if (active) setStepStatus(st);
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const todayIso = new Date().toISOString().slice(0, 10);
  const manualSteps =
    progress.manualStepsDate === todayIso ? progress.manualStepsToday || 0 : 0;
  const totalStepsToday = stepStatus.steps + manualSteps;
  const stepGoal = settings.stepGoal || 3000;
  const stepPct = Math.min(100, Math.round((totalStepsToday / stepGoal) * 100));

  // Exercise Timer State
  const [timerRunning, setTimerRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(45);
  const halfWayAnnouncedRef = useRef(false);

  // Breathing Guide State
  const [breathingActive, setBreathingActive] = useState(false);
  const [breathVoiceOn, setBreathVoiceOn] = useState(true);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [phaseSecondsLeft, setPhaseSecondsLeft] = useState(BREATH_PHASES[0].seconds);

  const selectedExercise =
    selectedIndex !== null ? exercises[selectedIndex] : null;

  // Reset exercise timer when switching exercises
  useEffect(() => {
    setTimerRunning(false);
    halfWayAnnouncedRef.current = false;
    if (selectedExercise) {
      setSecondsLeft(selectedExercise.durationSeconds);
    }
  }, [selectedIndex, selectedExercise]);

  // Exercise countdown tick (pure state update only)
  useEffect(() => {
    if (!timerRunning || !selectedExercise) return;

    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [timerRunning, selectedExercise]);

  // Exercise milestones & completion side effects
  useEffect(() => {
    if (!timerRunning || !selectedExercise) return;

    const half = Math.floor(selectedExercise.durationSeconds / 2);
    if (secondsLeft === half && secondsLeft > 0 && !halfWayAnnouncedRef.current) {
      halfWayAnnouncedRef.current = true;
      speakGerman('Sehr gut! Schon die Hälfte geschafft. Ruhig weiteratmen.');
      return;
    }

    if (secondsLeft === 0) {
      setTimerRunning(false);
      onMarkExerciseDone(selectedExercise.id);
      speakGerman(
        `Wunderbar! Sie haben ${selectedExercise.title} geschafft. Gönnen Sie sich einen kurzen Moment Ruhe.`
      );
    }
  }, [secondsLeft, timerRunning, selectedExercise, onMarkExerciseDone]);

  // Breathing countdown tick (pure state update only)
  useEffect(() => {
    if (!breathingActive) return;

    const interval = window.setInterval(() => {
      setPhaseSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(interval);
  }, [breathingActive]);

  // Breathing phase transition & parent progress update
  useEffect(() => {
    if (!breathingActive || phaseSecondsLeft > 0) return;

    const nextIdx = (phaseIdx + 1) % BREATH_PHASES.length;
    if (nextIdx === 0) {
      onAddCalmBreath();
    }
    setPhaseIdx(nextIdx);
    setPhaseSecondsLeft(BREATH_PHASES[nextIdx].seconds);
    if (breathVoiceOn) {
      speakGerman(BREATH_PHASES[nextIdx].spoken);
    }
  }, [breathingActive, phaseSecondsLeft, phaseIdx, breathVoiceOn, onAddCalmBreath]);

  const handleSelectExercise = (idx: number) => {
    setSelectedIndex(idx);
    const ex = exercises[idx];
    onPlayFeedback(`Übung öffnen: ${ex.title}`);
  };

  const handleStartPauseExercise = () => {
    if (!selectedExercise) return;
    if (secondsLeft === 0) {
      setSecondsLeft(selectedExercise.durationSeconds);
      halfWayAnnouncedRef.current = false;
      setTimerRunning(true);
      speakGerman(`Wir starten ${selectedExercise.title}. ${selectedExercise.steps[0]}`);
      return;
    }
    const next = !timerRunning;
    setTimerRunning(next);
    if (next) {
      speakGerman(`Wir starten ${selectedExercise.title}. ${selectedExercise.steps[0]}`);
    } else {
      onPlayFeedback('Übung pausiert');
    }
  };

  const handleToggleBreathing = () => {
    const next = !breathingActive;
    setBreathingActive(next);
    if (next) {
      setPhaseIdx(0);
      setPhaseSecondsLeft(BREATH_PHASES[0].seconds);
      if (breathVoiceOn) {
        speakGerman(BREATH_PHASES[0].spoken);
      }
    } else {
      onPlayFeedback('Atem-Übung angehalten');
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const rem = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  const completedCount = progress.completedExerciseIds.length;
  const currentPhase = BREATH_PHASES[phaseIdx];

  return (
    <div className="flex flex-col gap-6">
      {/* Top Section Heading & Giant Tab Switcher */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Gesundheit & Wohlfühlen
          </h1>
          <span className={`text-lg font-bold tabular-nums ${tokens.textSecondary}`}>
            {completedCount} von {exercises.length} Übungen · {progress.waterGlasses} von 6 Gläsern Wasser
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('exercises');
              setBreathingActive(false);
              onPlayFeedback('Sanfte Übungen');
            }}
            className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer whitespace-nowrap ${
              activeTab === 'exercises' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <HeartPulse className="w-7 h-7 shrink-0" strokeWidth={2.4} />
            <span>Übungen</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('breathing');
              setTimerRunning(false);
              onPlayFeedback('Atem-Ruhe');
            }}
            className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer whitespace-nowrap ${
              activeTab === 'breathing' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <Wind className="w-7 h-7 shrink-0" strokeWidth={2.4} />
            <span>Atem-Ruhe</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('hydration');
              setTimerRunning(false);
              setBreathingActive(false);
              onPlayFeedback('Wasser und Tagesplan');
            }}
            className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer whitespace-nowrap ${
              activeTab === 'hydration' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <Droplets className="w-7 h-7 shrink-0" strokeWidth={2.4} />
            <span>Wasser & Plan</span>
          </button>
        </div>
      </div>

      {/* Gentle Android Step Counter & Daily Movement Goal */}
      <section aria-label="Schrittzähler" className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[#5A7B6F] text-white flex items-center justify-center shrink-0">
              <Footprints className="w-8 h-8" />
            </div>
            <div>
              <div className={`text-base font-bold ${tokens.textSecondary}`}>
                Schrittzähler heute (sanftes Ziel: {stepGoal.toLocaleString('de-DE')})
              </div>
              <div className={`font-display text-3xl sm:text-4xl font-extrabold tabular-nums ${tokens.textPrimary}`}>
                {totalStepsToday.toLocaleString('de-DE')} Schritte
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onPlayFeedback(
                `Sie haben heute bereits ${totalStepsToday} Schritte geschafft. Das sind ${stepPct} Prozent von Ihrem Tagesziel.`
              )
            }
            className={`senior-tactile w-full sm:w-auto min-h-[54px] px-4 py-2.5 rounded-2xl text-base sm:text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.accentButton}`}
          >
            <Volume2 className="w-5 h-5" />
            <span>Vorlesen</span>
          </button>
        </div>

        <div className="w-full h-4 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            style={{ width: `${stepPct}%` }}
            className="h-full rounded-full bg-[#5A7B6F] transition-[width] duration-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {stepStatus.sensorAvailable && !stepStatus.permissionGranted && (
            <button
              type="button"
              onClick={async () => {
                const st = await requestStepPermission();
                setStepStatus(st);
                onPlayFeedback(
                  st.permissionGranted
                    ? 'Schrittzähler-Sensor aktiviert'
                    : 'Berechtigung für Schrittzähler nicht erteilt'
                );
              }}
              className={`senior-tactile w-full min-h-[54px] px-4 py-2.5 rounded-2xl text-base font-extrabold cursor-pointer ${tokens.accentButton}`}
            >
              Android-Schrittzähler aktivieren
            </button>
          )}
          {onAddManualSteps && (
            <button
              type="button"
              onClick={() => {
                onAddManualSteps(250);
                onPlayFeedback('250 Schritte für Ihren Spaziergang hinzugefügt. Sehr gut!');
              }}
              className={`senior-tactile w-full min-h-[54px] px-4 py-2.5 rounded-2xl text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.secondaryButton}`}
            >
              <Plus className="w-5 h-5" />
              <span>+ 250 Schritte (Spaziergang)</span>
            </button>
          )}
        </div>
      </section>

      {/* TAB 1: VISUAL SENIOR EXERCISES */}
      {activeTab === 'exercises' && !selectedExercise && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {exercises.map((exercise, idx) => {
            const isDone = progress.completedExerciseIds.includes(exercise.id);

            return (
              <button
                key={exercise.id}
                type="button"
                onClick={() => handleSelectExercise(idx)}
                className={`senior-tactile rounded-3xl overflow-hidden text-left flex flex-col cursor-pointer ${
                  isDone
                    ? tokens.isContrast
                      ? 'bg-[#142614] text-white border-2 border-[#FFE600]'
                      : 'bg-emerald-50 text-slate-950 border-2 border-emerald-600 dark:bg-emerald-950/40 dark:text-slate-50 dark:border-emerald-500'
                    : `${tokens.surface} ${tokens.surfaceHover}`
                }`}
              >
                {settings.displayMode !== 'text_only' && (
                  <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <ResilientImage
                      src={exercise.imageUrl}
                      alt={exercise.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                      {exercise.title}
                    </div>
                    <p className={`${textScale.tileSubtitle} ${tokens.textSecondary} mt-1`}>
                      {exercise.benefit} · {exercise.postureLabel} · {exercise.durationSeconds} Sek.
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span
                      className={`text-lg sm:text-xl font-extrabold flex items-center gap-2 ${
                        isDone
                          ? tokens.isContrast
                            ? 'text-[#FFE600]'
                            : 'text-[#146C43] dark:text-emerald-400'
                          : tokens.textPrimary
                      }`}
                    >
                      {isDone && <Check className="w-6 h-6 shrink-0" strokeWidth={3} />}
                      <span>{isDone ? 'Heute geschafft' : 'Jetzt ansehen'}</span>
                    </span>
                    <ChevronRight className="w-7 h-7 shrink-0 opacity-75" strokeWidth={2.5} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 1 DETAIL: VISUAL STEP-BY-STEP GUIDED EXERCISE */}
      {activeTab === 'exercises' && selectedExercise && selectedIndex !== null && (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setSelectedIndex(null);
                onPlayFeedback('Zurück zu allen Übungen');
              }}
              className={`senior-tactile w-full min-h-[60px] px-5 py-3 rounded-2xl flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
            >
              <ArrowLeft className="w-6 h-6 shrink-0" strokeWidth={2.6} />
              <span>Alle Übungen</span>
            </button>

            <button
              type="button"
              onClick={() =>
                speakGerman(
                  `${selectedExercise.title}. ${selectedExercise.safetyTip}. ${selectedExercise.steps.join(' ')}`
                )
              }
              className={`senior-tactile w-full min-h-[60px] px-5 py-3 rounded-2xl flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
            >
              <Volume2 className="w-6 h-6 shrink-0" />
              <span>Anleitung vorlesen</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Visual Demonstration Photo */}
            <div className={`lg:col-span-6 rounded-3xl overflow-hidden flex flex-col ${tokens.surface}`}>
              <div className="aspect-[4/3] w-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <ResilientImage
                  src={selectedExercise.imageUrl}
                  alt={`Anleitung: ${selectedExercise.title}`}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-5 sm:p-6 flex flex-col gap-3 flex-1 justify-between">
                <div>
                  <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                    {selectedExercise.title}
                  </h2>
                  <p className={`text-lg font-bold ${tokens.textSecondary} mt-1`}>
                    {selectedExercise.postureLabel} · {selectedExercise.benefit}
                  </p>
                </div>

                <p className={`text-lg font-bold ${tokens.textPrimary} pt-2 border-t ${tokens.divider}`}>
                  Hinweis: {selectedExercise.safetyTip}
                </p>
              </div>
            </div>

            {/* Steps & Guided Visual Timer */}
            <div className={`lg:col-span-6 rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-6 ${tokens.surface}`}>
              <div>
                <h3 className={`${textScale.sectionTitle} ${tokens.textPrimary} mb-4`}>
                  So geht die Übung
                </h3>

                <ol className="flex flex-col gap-4">
                  {selectedExercise.steps.map((step, stepIdx) => (
                    <li key={step} className="flex items-start gap-4">
                      <span
                        className={`w-11 h-11 rounded-2xl flex items-center justify-center text-xl font-extrabold shrink-0 tabular-nums ${
                          tokens.isContrast
                            ? 'bg-[#FFE600] text-black'
                            : 'bg-[#8D72CE] text-white'
                        }`}
                      >
                        {stepIdx + 1}
                      </span>
                      <span className={`${textScale.body} ${tokens.textPrimary} pt-1`}>
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Guided Timer Box */}
              <div className={`rounded-2xl p-5 flex flex-col gap-4 ${tokens.surfaceSubtle}`}>
                <div className="flex items-center justify-between gap-4">
                  <span className={`text-xl font-bold ${tokens.textSecondary}`}>
                    {secondsLeft === 0
                      ? 'Geschafft!'
                      : timerRunning
                        ? 'Übung läuft…'
                        : 'Übungs-Uhr'}
                  </span>
                  <span className="text-4xl font-extrabold tabular-nums">
                    {formatTimer(secondsLeft)}
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-4 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full transition-[width] duration-500 ${
                      tokens.isContrast ? 'bg-[#FFE600]' : 'bg-[#8D72CE]'
                    }`}
                    style={{
                      width: `${Math.round(
                        ((selectedExercise.durationSeconds - secondsLeft) /
                          selectedExercise.durationSeconds) *
                          100
                      )}%`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleStartPauseExercise}
                    className="senior-tactile min-h-[72px] rounded-2xl px-5 py-4 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] flex items-center justify-center gap-3 text-2xl font-extrabold cursor-pointer"
                  >
                    {timerRunning ? (
                      <>
                        <Pause className="w-7 h-7 shrink-0" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-7 h-7 shrink-0" />
                        <span>{secondsLeft === 0 ? 'Nochmal' : 'Starten'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleExerciseDone(selectedExercise.id);
                      const alreadyDone = progress.completedExerciseIds.includes(
                        selectedExercise.id
                      );
                      onPlayFeedback(
                        alreadyDone ? 'Markierung entfernt' : 'Übung als erledigt gespeichert'
                      );
                    }}
                    className={`senior-tactile min-h-[72px] rounded-2xl px-5 py-4 flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer ${
                      progress.completedExerciseIds.includes(selectedExercise.id)
                        ? tokens.accentButton
                        : tokens.secondaryButton
                    }`}
                  >
                    <Check className="w-7 h-7 shrink-0" strokeWidth={2.8} />
                    <span>
                      {progress.completedExerciseIds.includes(selectedExercise.id)
                        ? 'Erledigt'
                        : 'Geschafft'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Giant Next / Previous Exercise Bar */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <button
              type="button"
              onClick={() =>
                handleSelectExercise(
                  (selectedIndex - 1 + exercises.length) % exercises.length
                )
              }
              className={`senior-tactile min-h-[72px] sm:min-h-[76px] rounded-2xl px-3 sm:px-5 py-3.5 flex items-center justify-center gap-1.5 sm:gap-2 text-base sm:text-2xl font-extrabold leading-tight text-center cursor-pointer min-w-0 ${tokens.secondaryButton}`}
            >
              <ChevronLeft className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" strokeWidth={2.8} />
              <span>Vorherige</span>
            </button>
            <button
              type="button"
              onClick={() =>
                handleSelectExercise((selectedIndex + 1) % exercises.length)
              }
              className={`senior-tactile min-h-[72px] sm:min-h-[76px] rounded-2xl px-3 sm:px-5 py-3.5 flex items-center justify-center gap-1.5 sm:gap-2 text-base sm:text-2xl font-extrabold leading-tight text-center cursor-pointer min-w-0 ${tokens.accentButton}`}
            >
              <span>Nächste Übung</span>
              <ChevronRight className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" strokeWidth={2.8} />
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: VISUAL BREATHING CALM GUIDE */}
      {activeTab === 'breathing' && (
        <div
          className={`rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-7 ${tokens.surface}`}
        >
          <div className="max-w-xl">
            <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
              Ruhig atmen & entspannen
            </h2>
            <p className={`${textScale.body} ${tokens.textSecondary} mt-2`}>
              Folgen Sie einfach dem großen Kreis: Wenn er größer wird, atmen Sie ein. Wenn er kleiner wird, atmen Sie aus.
            </p>
          </div>

          {/* Giant Visual Breathing Circle */}
          <div className="py-8 flex items-center justify-center">
            <div
              className={`w-56 h-56 sm:w-64 sm:h-64 rounded-full flex flex-col items-center justify-center transition-transform duration-[2200ms] ease-in-out border-4 ${
                breathingActive ? currentPhase.scaleClass : 'scale-95'
              } ${
                tokens.isContrast
                  ? 'bg-[#1D1D1D] border-[#FFE600] text-white'
                  : currentPhase.key === 'exhale' && breathingActive
                    ? 'bg-[#FEF6ED] border-[#F4B070] text-[#43535A] dark:bg-[#3A2E24] dark:border-[#F4B070] dark:text-[#F8F7F4]'
                    : 'bg-[#F3EFFB] border-[#8D72CE] text-[#43535A] dark:bg-[#2C253D] dark:border-[#8D72CE] dark:text-[#F8F7F4]'
              }`}
            >
              <span className="text-5xl sm:text-6xl font-extrabold tabular-nums leading-none">
                {breathingActive ? phaseSecondsLeft : '4–2–6'}
              </span>
              <span className="text-xl sm:text-2xl font-extrabold mt-3 px-4">
                {breathingActive ? currentPhase.label : 'Bereit'}
              </span>
            </div>
          </div>

          <p className={`text-xl font-bold tabular-nums ${tokens.textSecondary}`}>
            Heute geschafft: {progress.calmBreaths} ruhige Atemzüge
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
            <button
              type="button"
              onClick={handleToggleBreathing}
              className="senior-tactile min-h-[84px] rounded-2xl px-6 py-4 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] flex items-center justify-center gap-3 text-2xl font-extrabold cursor-pointer"
            >
              {breathingActive ? (
                <>
                  <Pause className="w-8 h-8 shrink-0" />
                  <span>Anhalten</span>
                </>
              ) : (
                <>
                  <Play className="w-8 h-8 shrink-0" />
                  <span>Atem-Übung starten</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !breathVoiceOn;
                setBreathVoiceOn(next);
                onPlayFeedback(next ? 'Atem-Stimme eingeschaltet' : 'Atem-Stimme ausgeschaltet');
              }}
              className={`senior-tactile min-h-[84px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${
                breathVoiceOn ? tokens.accentButton : tokens.secondaryButton
              }`}
            >
              <Volume2 className="w-7 h-7 shrink-0" />
              <span>{breathVoiceOn ? 'Stimme: Ein' : 'Stimme: Aus'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: HYDRATION TRACKER & DAILY HEALTH SCHEDULE */}
      {activeTab === 'hydration' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Giant Visual Water Glass Counter */}
          <section className={`lg:col-span-6 rounded-3xl p-6 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                  Wasser trinken
                </h2>
                <p className={`text-lg font-bold tabular-nums ${tokens.textSecondary} mt-1`}>
                  {progress.waterGlasses} von 6 Gläsern heute
                </p>
              </div>
              {progress.waterGlasses > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onSetWaterGlasses(0);
                    onPlayFeedback('Gläser zurückgesetzt');
                  }}
                  className={`senior-tactile min-h-[48px] px-4 py-2 rounded-xl flex items-center gap-2 text-base font-bold cursor-pointer whitespace-nowrap ${tokens.secondaryButton}`}
                >
                  <RotateCcw className="w-5 h-5" />
                  <span>Neu</span>
                </button>
              )}
            </div>

            <p className={`${textScale.body} ${tokens.textSecondary}`}>
              Tippen Sie auf ein Glas, wenn Sie ein Glas Wasser oder Tee getrunken haben:
            </p>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {[1, 2, 3, 4, 5, 6].map((glassNum) => {
                const filled = glassNum <= progress.waterGlasses;
                return (
                  <button
                    key={glassNum}
                    type="button"
                    aria-pressed={filled}
                    onClick={() => {
                      const nextCount =
                        glassNum === progress.waterGlasses ? glassNum - 1 : glassNum;
                      onSetWaterGlasses(nextCount);
                      onPlayFeedback(
                        nextCount === 6
                          ? 'Wunderbar! Alle 6 Gläser Wasser heute geschafft.'
                          : `${nextCount} von 6 Gläsern getrunken`
                      );
                    }}
                    className={`senior-tactile min-h-[104px] sm:min-h-[116px] rounded-2xl p-3 sm:p-4 flex flex-col items-center justify-center gap-2 cursor-pointer border-2 min-w-0 ${
                      filled
                        ? tokens.isContrast
                          ? 'bg-[#FFE600] text-black border-[#FFE600]'
                          : 'bg-[#8D72CE] text-white border-[#7356B8]'
                        : tokens.secondaryButton
                    }`}
                  >
                    <Droplets
                      className={`w-8 h-8 sm:w-9 sm:h-9 ${filled ? 'fill-current' : ''}`}
                      strokeWidth={2.2}
                    />
                    <span className="text-base sm:text-xl font-extrabold tabular-nums">
                      Glas {glassNum}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Daily Medication & Health Reminders */}
          <section className={`lg:col-span-6 rounded-3xl p-6 sm:p-7 flex flex-col gap-4 ${tokens.surface}`}>
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Tagesplan & Tabletten
            </h2>

            <div className="flex flex-col gap-3">
              {schedule.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleScheduleItem(item.id)}
                  aria-pressed={item.completed}
                  className={`senior-tactile rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 text-left cursor-pointer border-2 ${
                    item.completed
                      ? tokens.isContrast
                        ? 'bg-[#162916] text-white border-[#FFE600]'
                        : 'bg-emerald-50 text-slate-950 border-emerald-600 dark:bg-emerald-950/50 dark:text-slate-50 dark:border-emerald-500'
                      : `${tokens.surfaceSubtle} ${tokens.surfaceHover}`
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xl font-extrabold tabular-nums">
                      {item.time} Uhr · {item.title}
                    </div>
                    <p className={`text-base ${tokens.textSecondary} mt-0.5`}>
                      {item.detail}
                    </p>
                  </div>

                  <div
                    className={`w-14 h-14 rounded-xl border-2 flex items-center justify-center shrink-0 ${
                      item.completed
                        ? tokens.isContrast
                          ? 'bg-[#FFE600] text-black border-[#FFE600]'
                          : 'bg-[#146C43] text-white border-[#0F5132]'
                        : tokens.secondaryButton
                    }`}
                  >
                    {item.completed ? (
                      <Check className="w-8 h-8" strokeWidth={3} />
                    ) : (
                      <span className="text-sm font-extrabold">Offen</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
