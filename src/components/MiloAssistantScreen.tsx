import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Camera,
  HelpCircle,
  Images,
  Mic,
  MicOff,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/initialData';
import { InTouchReminder } from '../types/intouch';
import {
  Contact,
  LauncherSettings,
  ScheduleItem,
  ScreenId,
  WellnessProgress,
} from '../types/launcher';
import {
  MiloAssistMode,
  MiloPhotoAnalysisResponse,
  MiloSuggestedAction,
  requestMiloAssist,
  requestMiloPhotoAnalysis,
  resizeImageFileToBase64,
} from '../utils/miloAssistantApi';
import { speakGerman, stopSpeech } from '../utils/speech';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';

interface MiloAssistantScreenProps {
  settings: LauncherSettings;
  seniorName: string;
  contacts: Contact[];
  schedule: ScheduleItem[];
  inTouchReminders: InTouchReminder[];
  wellnessProgress: WellnessProgress;
  totalExercisesCount: number;
  onNavigate: (screen: ScreenId, announceText: string) => void;
  onCallContact: (contact: Contact) => void;
  onUpdateSettings: (partial: Partial<LauncherSettings>) => void;
  onPlayFeedback: (spoken?: string) => void;
}

interface AssistantCard {
  id: string;
  question: string;
  answer: string;
  safetyLevel: 'normal' | 'caution' | 'warning';
  suggestedAction?: MiloSuggestedAction;
  photoResult?: MiloPhotoAnalysisResponse & { previewUrl: string };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: { [index: number]: { [index: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

const SCAM_EXAMPLES = [
  'Hallo Mama, mein Handy ist kaputt, das ist meine neue Nummer. Kannst du mir dringend Geld überweisen?',
  'Ihr Paket konnte nicht zugestellt werden. Bitte klicken Sie auf diesen Link und geben Sie Ihre Bankdaten ein.',
];

const EVERYDAY_EXAMPLES = [
  'Was kann ich heute Schnelles und Gesundes kochen?',
  'Die Schrift auf dem Handy ist mir etwas zu klein.',
  'Wie kann ich Anna anrufen?',
];

export function MiloAssistantScreen({
  settings,
  seniorName,
  contacts,
  schedule,
  inTouchReminders,
  wellnessProgress,
  totalExercisesCount,
  onNavigate,
  onCallContact,
  onUpdateSettings,
  onPlayFeedback,
}: MiloAssistantScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [activeMode, setActiveMode] = useState<MiloAssistMode>('general');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [questionDraft, setQuestionDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyProgress, setBusyProgress] = useState(0);
  const [busyStageText, setBusyStageText] = useState('');
  const [listeningMic, setListeningMic] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [lastRetryPayload, setLastRetryPayload] = useState<{
    question: string;
    mode: MiloAssistMode;
  } | null>(null);
  const [cards, setCards] = useState<AssistantCard[]>([]);

  // In-app live camera reader state (never leaves app on Android!)
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraUnavailable, setCameraUnavailable] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  };

  useEffect(() => {
    return () => {
      stopSpeech();
      stopCameraStream();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, []);

  // Manage in-app camera stream when photo reader panel is opened
  useEffect(() => {
    if (!cameraModalOpen) {
      stopCameraStream();
      setCameraUnavailable(false);
      return;
    }

    let active = true;
    async function startLiveCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) setCameraUnavailable(true);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        if (active) setCameraUnavailable(true);
      }
    }

    void startLiveCamera();
    return () => {
      active = false;
      stopCameraStream();
    };
  }, [cameraModalOpen]);

  // Smooth animated progress bar while Milo AI is analyzing
  useEffect(() => {
    if (!busy) {
      setBusyProgress(0);
      return;
    }
    setBusyProgress(16);
    const timer = window.setInterval(() => {
      setBusyProgress((prev) => {
        if (prev >= 92) return 92;
        const step = prev < 50 ? 9 : prev < 75 ? 5 : 2;
        return Math.min(92, prev + step);
      });
    }, 450);
    return () => window.clearInterval(timer);
  }, [busy]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const todaySchedule = schedule.filter((item) => !item.date || item.date === todayIso);

  const askMilo = async (questionText: string, modeOverride?: MiloAssistMode) => {
    const clean = questionText.trim();
    if (!clean || busy) return;

    const chosenMode = modeOverride ?? activeMode;
    setActiveMode(chosenMode);
    setCameraModalOpen(false);
    setBusy(true);
    setBusyStageText('Milo überlegt eine klare, verständliche Antwort…');
    setErrorMessage('');
    setLastRetryPayload({ question: clean, mode: chosenMode });
    setQuestionDraft('');
    stopSpeech();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const history = cards
        .slice(0, 3)
        .reverse()
        .flatMap((c) => [
          { role: 'user' as const, text: c.question },
          { role: 'assistant' as const, text: c.answer },
        ]);

      const result = await requestMiloAssist({
        seniorName,
        question: clean,
        mode: chosenMode,
        history,
        context: {
          contacts,
          todaySchedule,
          inTouchReminders,
          waterGlasses: wellnessProgress.waterGlasses,
          completedExercises: wellnessProgress.completedExerciseIds.length,
          totalExercises: totalExercisesCount,
          fontScale: settings.fontScale,
          speakAloud: settings.speakAloud,
        },
      });

      const nextCard: AssistantCard = {
        id: `milo-${Date.now()}`,
        question: clean,
        answer: result.answer,
        safetyLevel: result.safetyLevel,
        suggestedAction: result.suggestedAction,
      };
      setCards((prev) => [nextCard, ...prev].slice(0, 8));
      setLastRetryPayload(null);

      if (autoSpeak) {
        speakGerman(result.answer);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Milo KI-Helfer ist gerade nicht erreichbar. Bitte prüfen Sie die Verbindung zum Server.'
      );
    } finally {
      setBusy(false);
    }
  };

  const analyzeImageBase64 = async (
    base64: string,
    mimeType: string,
    previewUrl: string
  ) => {
    setCameraModalOpen(false);
    setBusy(true);
    setBusyStageText('Milo liest den Text auf Ihrem Foto und fasst ihn einfach zusammen…');
    setErrorMessage('');
    setLastRetryPayload(null);
    stopSpeech();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onPlayFeedback('Einen Moment bitte, ich lese das Foto vor');

    try {
      const analysis = await requestMiloPhotoAnalysis({
        seniorName,
        imageBase64: base64,
        mimeType,
      });

      const spokenText = `${analysis.title}. ${analysis.summary}`;
      const nextCard: AssistantCard = {
        id: `photo-${Date.now()}`,
        question: 'Brief / Packung vorlesen',
        answer: analysis.summary,
        safetyLevel: analysis.isMedicationOrMedical ? 'caution' : 'normal',
        photoResult: { ...analysis, previewUrl },
      };
      setCards((prev) => [nextCard, ...prev].slice(0, 8));

      if (autoSpeak) {
        speakGerman(spokenText);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Das Foto konnte gerade nicht ausgewertet werden. Bitte prüfen Sie die Internet- bzw. Server-Verbindung.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCaptureFromLiveCamera = () => {
    const video = videoRef.current;
    if (!video || !cameraReady || video.videoWidth === 0 || busy) return;

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const base64 = dataUrl.split(',')[1] || '';
    if (base64) {
      void analyzeImageBase64(base64, 'image/jpeg', dataUrl);
    }
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || busy) return;

    setCameraModalOpen(false);
    setBusy(true);
    setBusyStageText('Foto wird vorbereitet…');
    setErrorMessage('');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    try {
      const { base64, mimeType, previewUrl } = await resizeImageFileToBase64(file);
      await analyzeImageBase64(base64, mimeType, previewUrl);
    } catch (err) {
      setBusy(false);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Das Bild konnte nicht gelesen werden.'
      );
    }
  };

  const handleToggleMic = () => {
    if (listeningMic) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setListeningMic(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition }).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) {
      setErrorMessage(
        'Spracheingabe wird auf diesem Gerät gerade nicht unterstützt. Tippen Sie einfach auf eine der großen Hilfetasten oder schreiben Sie kurz unten.'
      );
      return;
    }

    stopSpeech();
    setErrorMessage('');
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'de-DE';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setListeningMic(false);
      if (transcript.trim()) {
        void askMilo(transcript.trim());
      }
    };

    recognition.onerror = () => {
      setListeningMic(false);
      setErrorMessage('Ich konnte leider nichts verstehen. Bitte einfach nochmal versuchen oder unten eintippen.');
    };

    recognition.onend = () => {
      setListeningMic(false);
    };

    try {
      setListeningMic(true);
      recognition.start();
    } catch {
      setListeningMic(false);
    }
  };

  const handleExecuteAction = (action: MiloSuggestedAction) => {
    stopSpeech();
    if (action.type === 'navigate' && action.target) {
      onNavigate(action.target as ScreenId, action.label);
      return;
    }
    if (action.type === 'call_contact' && action.target) {
      const targetContact =
        contacts.find((c) => c.id === action.target) ?? contacts[0];
      if (targetContact) {
        onCallContact(targetContact);
      }
      return;
    }
    if (action.type === 'font_extra') {
      onUpdateSettings({ fontScale: 'extra' });
      onPlayFeedback('Schriftgröße wurde auf Sehr groß gestellt');
      return;
    }
    if (action.type === 'enable_speech') {
      onUpdateSettings({ speakAloud: true });
      speakGerman('Das Vorlesen ist jetzt eingeschaltet.');
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header with Milo Logo & Auto-Speak Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src={ASSET_IMAGES.logo}
            alt="Milo KI-Helfer"
            className="h-12 w-auto object-contain shrink-0"
          />
          <div>
            <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Milo KI-Helfer
            </h1>
            <p className={`text-base sm:text-lg font-bold ${tokens.textSecondary}`}>
              Ruhige Hilfe für Alltag, Handy, Briefe & Sicherheit
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !autoSpeak;
            setAutoSpeak(next);
            if (!next) stopSpeech();
            onPlayFeedback(next ? 'Antworten werden automatisch vorgelesen' : 'Automatisches Vorlesen aus');
          }}
          className={`senior-tactile w-full sm:w-auto min-h-[56px] px-5 py-3 rounded-2xl flex items-center justify-center gap-2.5 text-lg font-extrabold cursor-pointer ${
            autoSpeak ? tokens.accentButton : tokens.secondaryButton
          }`}
        >
          {autoSpeak ? <Volume2 className="w-6 h-6 shrink-0" /> : <VolumeX className="w-6 h-6 shrink-0" />}
          <span>{autoSpeak ? 'Antworten vorlesen: Ein' : 'Antworten vorlesen: Aus'}</span>
        </button>
      </div>

      {/* TOP PROMINENT PROGRESS BAR (immediately visible without scrolling!) */}
      {busy && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-3 border-2 ${
            tokens.isContrast
              ? 'bg-[#111111] text-white border-[#FFE600]'
              : 'bg-[#F3EFFB] text-[#43535A] border-[#8D72CE] dark:bg-[#2B243B] dark:text-[#F8F7F4]'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Sparkles className="w-7 h-7 text-[#8D72CE] animate-pulse shrink-0" />
              <span className="text-lg sm:text-xl font-extrabold leading-snug">
                {busyStageText || 'Milo arbeitet an Ihrer Antwort…'}
              </span>
            </div>
            <span className="text-lg font-extrabold tabular-nums shrink-0">
              {busyProgress}%
            </span>
          </div>

          <div className="w-full h-4 rounded-full bg-white/80 dark:bg-black/40 overflow-hidden border border-[#8D72CE]/40">
            <div
              className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                tokens.isContrast ? 'bg-[#FFE600]' : 'bg-[#8D72CE]'
              }`}
              style={{ width: `${busyProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* TOP ERROR BANNER (immediately visible without scrolling!) */}
      {errorMessage && (
        <div
          role="alert"
          className="rounded-3xl p-5 bg-[#B91C1C] text-white flex flex-col gap-3 text-lg font-bold"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-7 h-7 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          {lastRetryPayload && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void askMilo(lastRetryPayload.question, lastRetryPayload.mode)}
              className="senior-tactile w-full min-h-[54px] rounded-2xl bg-white text-[#43535A] font-extrabold text-lg cursor-pointer"
            >
              Nochmal versuchen
            </button>
          )}
        </div>
      )}

      {/* IN-APP LIVE CAMERA PHOTO READER PANEL */}
      {cameraModalOpen && (
        <section className={`rounded-3xl overflow-hidden border-2 ${tokens.surface}`}>
          <div className="p-4 sm:p-5 flex items-center justify-between gap-3 border-b border-current/10">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold">
                Brief oder Packung vor die Kamera halten
              </h2>
              <p className={`text-sm sm:text-base font-bold ${tokens.textSecondary}`}>
                Gutes Licht wählen und auf „Foto aufnehmen & vorlesen“ tippen
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCameraModalOpen(false)}
              aria-label="Kamera schließen"
              className={`senior-tactile w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer ${tokens.secondaryButton}`}
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {!cameraUnavailable ? (
            <div className="relative aspect-[4/3] max-h-[420px] w-full bg-black flex items-center justify-center overflow-hidden">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
              />
              {!cameraReady && (
                <p className="absolute text-white text-xl font-bold px-6 text-center">
                  Kamera wird geöffnet…
                </p>
              )}
            </div>
          ) : (
            <div className="p-6 text-center">
              <p className={`${textScale.body} ${tokens.textSecondary}`}>
                Die Live-Kamera konnte hier nicht direkt geöffnet werden. Sie können stattdessen einfach ein Foto über die Taste unten auswählen oder aufnehmen.
              </p>
            </div>
          )}

          <div className="p-4 sm:p-5 flex flex-col gap-3">
            {!cameraUnavailable && (
              <button
                type="button"
                disabled={!cameraReady || busy}
                onClick={handleCaptureFromLiveCamera}
                className="senior-tactile w-full min-h-[76px] rounded-2xl px-6 py-4 bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] flex items-center justify-center gap-3 text-xl sm:text-2xl font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-8 h-8 shrink-0" strokeWidth={2.5} />
                <span>Foto aufnehmen & vorlesen</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className={`senior-tactile w-full min-h-[60px] rounded-2xl px-5 py-3 flex items-center justify-center gap-2.5 text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
            >
              <Images className="w-6 h-6 shrink-0" />
              <span>Bild aus Galerie / Dateien wählen</span>
            </button>
          </div>
        </section>
      )}

      {/* TOP ANSWERS FEED (latest answer is immediately visible right at the top!) */}
      {cards.length > 0 && (
        <section aria-label="Antworten von Milo" className="flex flex-col gap-4">
          {cards.map((card) => (
            <article
              key={card.id}
              className={`rounded-3xl p-5 sm:p-7 flex flex-col gap-4 border-2 ${
                card.safetyLevel === 'warning'
                  ? 'bg-[#FEF2F2] text-[#43535A] border-[#B91C1C] dark:bg-[#3B1818] dark:text-[#F8F7F4] dark:border-red-500'
                  : card.safetyLevel === 'caution'
                    ? 'bg-[#FEF6ED] text-[#43535A] border-[#F4B070] dark:bg-[#332A22] dark:text-[#F8F7F4] dark:border-[#F4B070]'
                    : tokens.surface
              }`}
            >
              {card.safetyLevel === 'warning' && (
                <div className="rounded-2xl px-4 py-3 bg-[#B91C1C] text-white flex items-center gap-3 text-lg font-extrabold">
                  <AlertTriangle className="w-6 h-6 shrink-0" />
                  <span>Achtung – möglicher Betrug! Bitte nichts überweisen oder anklicken.</span>
                </div>
              )}

              {card.safetyLevel === 'caution' && !card.photoResult?.isMedicationOrMedical && (
                <div className="rounded-2xl px-4 py-2.5 bg-[#F4B070] text-[#43535A] flex items-center gap-2.5 text-base font-extrabold">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>Bitte vorsichtig prüfen – im Zweifel kurz die Familie fragen.</span>
                </div>
              )}

              <div className={`text-sm sm:text-base font-bold ${tokens.textSecondary}`}>
                Ihre Frage: „{card.question}“
              </div>

              {card.photoResult && (
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <img
                    src={card.photoResult.previewUrl}
                    alt={card.photoResult.title}
                    className="w-full sm:w-36 h-44 sm:h-36 object-cover rounded-2xl border-2 border-[#DDD8CE] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-2xl font-extrabold leading-tight">
                      {card.photoResult.title}
                    </h3>
                    <p className={`${textScale.body} font-medium mt-2`}>
                      {card.answer}
                    </p>
                  </div>
                </div>
              )}

              {!card.photoResult && (
                <p className={`${textScale.body} font-bold leading-relaxed`}>
                  {card.answer}
                </p>
              )}

              {card.photoResult && card.photoResult.keyPoints.length > 0 && (
                <ul className={`rounded-2xl p-4 flex flex-col gap-2 ${tokens.surfaceSubtle}`}>
                  {card.photoResult.keyPoints.map((pt) => (
                    <li key={pt} className="text-base sm:text-lg font-bold">
                      • {pt}
                    </li>
                  ))}
                </ul>
              )}

              {card.photoResult?.isMedicationOrMedical && (
                <div className="rounded-2xl px-4 py-3 bg-[#F4B070]/45 text-[#43535A] border border-[#D98F4A] text-base font-extrabold">
                  Hinweis: Bei Fragen zu Medikamenten oder Dosierungen wenden Sie sich bitte immer an Ihre Ärztin oder Apotheke.
                </div>
              )}

              {/* 1-Tap Direct Action Button + Read Aloud */}
              <div className="flex flex-col gap-3 pt-1">
                {card.suggestedAction && (
                  <button
                    type="button"
                    onClick={() => handleExecuteAction(card.suggestedAction!)}
                    className="senior-tactile w-full min-h-[68px] rounded-2xl px-6 py-4 bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer"
                  >
                    <span>{card.suggestedAction.label}</span>
                    <ArrowRight className="w-6 h-6 shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    speakGerman(
                      card.photoResult
                        ? `${card.photoResult.title}. ${card.answer}`
                        : card.answer
                    )
                  }
                  className={`senior-tactile w-full min-h-[56px] rounded-2xl px-5 py-3 flex items-center justify-center gap-2.5 text-lg font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  <Volume2 className="w-6 h-6 shrink-0" />
                  <span>Antwort nochmal vorlesen</span>
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* 4 Giant 1-Tap Senior Help Modes */}
      <section aria-label="Schnelle Hilfe wählen" className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void askMilo(
              'Was steht heute alles für mich an? Fasse bitte meine Termine, Erinnerungen und mein Wasserziel freundlich zusammen.',
              'daily_summary'
            )
          }
          className={`senior-tactile w-full min-h-[86px] rounded-3xl p-5 flex items-center gap-4 text-left cursor-pointer border-2 disabled:opacity-60 ${
            tokens.isContrast
              ? 'bg-[#111111] text-white border-[#FFE600]'
              : 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-[#7356B8]'
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <CalendarDays className="w-8 h-8" strokeWidth={2.4} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
              Was steht heute an?
            </div>
            <div className="text-sm sm:text-base text-white/95 mt-0.5">
              Termine, Tabletten & Wasser kurz vorgelesen
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setErrorMessage('');
            setCameraModalOpen(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
            onPlayFeedback('Kamera zum Vorlesen öffnen');
          }}
          className={`senior-tactile w-full min-h-[86px] rounded-3xl p-5 flex items-center gap-4 text-left cursor-pointer border-2 disabled:opacity-60 ${
            tokens.isContrast
              ? 'bg-[#111111] text-white border-[#FFE600]'
              : 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-[#D98F4A]'
          }`}
        >
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
              tokens.isContrast ? 'bg-[#FFE600] text-black' : 'bg-[#43535A]/15 text-[#43535A]'
            }`}
          >
            <Camera className="w-8 h-8" strokeWidth={2.4} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
              Brief / Packung vorlesen
            </div>
            <div className="text-sm sm:text-base font-bold opacity-90 mt-0.5">
              Foto machen – Milo erklärt es einfach
            </div>
          </div>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handlePhotoSelected(e)}
          className="hidden"
        />

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setCameraModalOpen(false);
            setActiveMode('scam_check');
            onPlayFeedback('Betrugs-Prüfung gewählt. Tippen oder sprechen Sie die verdächtige Nachricht ein.');
          }}
          className={`senior-tactile w-full min-h-[86px] rounded-3xl p-5 flex items-center gap-4 text-left cursor-pointer border-2 ${
            activeMode === 'scam_check'
              ? tokens.accentButton
              : `${tokens.surface} ${tokens.surfaceHover}`
          }`}
        >
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
              activeMode === 'scam_check'
                ? 'bg-white/20 text-white'
                : tokens.isContrast
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[#B91C1C] text-white'
            }`}
          >
            <ShieldCheck className="w-8 h-8" strokeWidth={2.4} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
              Ist eine Nachricht echt?
            </div>
            <div className="text-sm sm:text-base opacity-85 mt-0.5">
              Schutz vor Enkeltrick & falschen SMS
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setCameraModalOpen(false);
            setActiveMode('phone_help');
            onPlayFeedback('Handy-Hilfe gewählt. Fragen Sie mich einfach, was Sie machen möchten.');
          }}
          className={`senior-tactile w-full min-h-[86px] rounded-3xl p-5 flex items-center gap-4 text-left cursor-pointer border-2 ${
            activeMode === 'phone_help'
              ? tokens.accentButton
              : `${tokens.surface} ${tokens.surfaceHover}`
          }`}
        >
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
              activeMode === 'phone_help'
                ? 'bg-white/20 text-white'
                : tokens.isContrast
                  ? 'bg-[#FFE600] text-black'
                  : 'bg-[#43535A] text-[#F4B070]'
            }`}
          >
            <HelpCircle className="w-8 h-8" strokeWidth={2.4} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
              Handy- & Alltags-Hilfe
            </div>
            <div className="text-sm sm:text-base opacity-85 mt-0.5">
              Mit direktem Knopf zum richtigen Bereich
            </div>
          </div>
        </button>
      </section>

      {/* Voice Input & Simple Question Box */}
      <section className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            {activeMode === 'scam_check'
              ? 'Verdächtige Nachricht prüfen'
              : activeMode === 'phone_help'
                ? 'Wobei soll Milo am Handy helfen?'
                : 'Stellen Sie Milo eine Frage'}
          </h2>
          {activeMode !== 'general' && (
            <button
              type="button"
              onClick={() => setActiveMode('general')}
              className="text-sm font-extrabold text-[#6B4FB3] dark:text-[#C5B3EE] underline cursor-pointer shrink-0"
            >
              Alle Fragen
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleToggleMic}
          className={`senior-tactile w-full min-h-[78px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-xl sm:text-2xl font-extrabold cursor-pointer disabled:opacity-60 ${
            listeningMic
              ? 'bg-[#B91C1C] text-white border-2 border-[#7F1D1D]'
              : 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
          }`}
        >
          {listeningMic ? (
            <>
              <MicOff className="w-8 h-8 shrink-0" />
              <span>Ich höre zu… (Tippen zum Beenden)</span>
            </>
          ) : (
            <>
              <Mic className="w-8 h-8 shrink-0" />
              <span>Frage einsprechen</span>
            </>
          )}
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askMilo(questionDraft);
          }}
          className="flex flex-col gap-3"
        >
          <textarea
            rows={2}
            value={questionDraft}
            onChange={(e) => setQuestionDraft(e.target.value)}
            placeholder={
              activeMode === 'scam_check'
                ? 'Text der SMS oder WhatsApp hier einfügen oder abtippen…'
                : 'Oder hier kurz eintippen (z. B. „Wie rufe ich Anna an?“)'
            }
            className={`w-full rounded-2xl px-4 py-3 text-lg sm:text-xl ${tokens.inputBg}`}
          />
          <button
            type="submit"
            disabled={!questionDraft.trim() || busy}
            className={`senior-tactile w-full min-h-[62px] rounded-2xl px-6 py-3 flex items-center justify-center gap-2.5 text-xl font-extrabold cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
          >
            <Send className="w-6 h-6 shrink-0" />
            <span>
              {busy
                ? 'Milo denkt kurz nach…'
                : activeMode === 'scam_check'
                  ? 'Nachricht auf Betrug prüfen'
                  : 'Milo fragen'}
            </span>
          </button>
        </form>

        {/* Quick 1-Tap Example Chips */}
        <div className="flex flex-col gap-2 pt-1">
          <span className={`text-sm sm:text-base font-bold ${tokens.textSecondary}`}>
            {activeMode === 'scam_check'
              ? 'Beispiele zum Ausprobieren:'
              : 'Häufige Fragen (1 Tippen):'}
          </span>
          <div className="flex flex-col gap-2.5">
            {(activeMode === 'scam_check' ? SCAM_EXAMPLES : EVERYDAY_EXAMPLES).map((example) => (
              <button
                key={example}
                type="button"
                disabled={busy}
                onClick={() => void askMilo(example, activeMode)}
                className={`senior-tactile w-full min-h-[56px] rounded-2xl px-4 py-3 text-left text-base sm:text-lg font-bold leading-snug cursor-pointer disabled:opacity-50 ${tokens.secondaryButton}`}
              >
                „{example}“
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
