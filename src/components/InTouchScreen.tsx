import { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  BookHeart,
  Check,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Volume2,
} from 'lucide-react';
import { INTOUCH_TOPICS, INTOUCH_VOICES } from '../data/intouchData';
import {
  FamilyStory,
  InTouchReminder,
  InTouchState,
  InTouchTurn,
  InTouchVoice,
  ReminderCategory,
} from '../types/intouch';
import { LauncherSettings } from '../types/launcher';
import {
  playBase64Wav,
  requestInTouchChat,
  requestInTouchTts,
  requestPreserveStory,
  stopInTouchAudio,
} from '../utils/intouchApi';
import { speakGermanWithVoice } from '../utils/speech';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';

interface InTouchScreenProps {
  settings: LauncherSettings;
  seniorName: string;
  inTouch: InTouchState;
  onUpdateVoice: (voice: InTouchVoice) => void;
  onUpdateCaregiver: (name: string, phone: string) => void;
  onAddReminder: (reminder: Omit<InTouchReminder, 'id'>) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onTriggerReminderCall: (reminder: InTouchReminder) => void;
  onResetMissedCounter: () => void;
  onSaveStory: (story: FamilyStory) => void;
  onPlayFeedback: (spoken?: string) => void;
}

type InTouchTab = 'call' | 'reminders' | 'stories';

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

const CALL_QUICK_PROMPTS = [
  'Mir geht es heute gut, danke der Nachfrage!',
  'Ich erinnere mich noch gut an früher…',
  'Erzähl mir bitte eine kleine Frage zum Nachdenken.',
];

export function InTouchScreen({
  settings,
  seniorName,
  inTouch,
  onUpdateVoice,
  onUpdateCaregiver,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onTriggerReminderCall,
  onResetMissedCounter,
  onSaveStory,
  onPlayFeedback,
}: InTouchScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [activeTab, setActiveTab] = useState<InTouchTab>('call');

  // Active 24/7 AI Call state
  const [callActive, setCallActive] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState(INTOUCH_TOPICS[0].title);
  const [turns, setTurns] = useState<InTouchTurn[]>([]);
  const [callSeconds, setCallSeconds] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [speakingTextId, setSpeakingTextId] = useState<string | null>(null);
  const [listeningMic, setListeningMic] = useState(false);
  const [userDraft, setUserDraft] = useState('');
  const [callError, setCallError] = useState('');
  const [savingStory, setSavingStory] = useState(false);
  const [storySavedMessage, setStorySavedMessage] = useState('');

  // Caregiver Reminder Form state
  const [remTime, setRemTime] = useState('15:30');
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] = useState<ReminderCategory>('Medikamente');
  const [remMessage, setRemMessage] = useState('');
  const [remAuthor, setRemAuthor] = useState(inTouch.caregiverName.split(' ')[0] || 'Anna');

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    if (!callActive) {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callActive]);

  useEffect(() => {
    return () => {
      stopInTouchAudio();
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
    };
  }, []);

  const speakWithWarmVoice = async (
    text: string,
    idForUi: string,
    voiceOverride?: InTouchVoice
  ) => {
    const chosenVoice = voiceOverride || inTouch.voice;
    setSpeakingTextId(idForUi);
    try {
      const base64Wav = await requestInTouchTts({
        text,
        voiceName: chosenVoice,
      });
      await playBase64Wav(base64Wav);
    } catch {
      // Fall back to distinct local voice profile if server TTS is unreachable
      speakGermanWithVoice(text, chosenVoice);
    } finally {
      setSpeakingTextId((curr) => (curr === idForUi ? null : curr));
    }
  };

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const rem = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  const getCurrentTimeLabel = () =>
    new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  const handleStartAiCall = async (topicOverride?: string) => {
    const topic = topicOverride || selectedTopic;
    setSelectedTopic(topic);
    setCallActive(true);
    setTurns([]);
    setCallError('');
    setStorySavedMessage('');
    setAiBusy(true);

    try {
      const reply = await requestInTouchChat({
        seniorName,
        topic,
        history: [],
        message: '',
      });
      const firstTurn: InTouchTurn = {
        id: `t-${Date.now()}`,
        role: 'assistant',
        text: reply,
        time: getCurrentTimeLabel(),
      };
      setTurns([firstTurn]);
      setAiBusy(false);
      await speakWithWarmVoice(reply, firstTurn.id);
    } catch (err) {
      setAiBusy(false);
      setCallError(
        err instanceof Error ? err.message : 'Verbindung zu Memory fehlgeschlagen.'
      );
    }
  };

  const handleSendUserUtterance = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || aiBusy) return;

    stopInTouchAudio();
    setCallError('');
    setUserDraft('');

    const userTurn: InTouchTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      time: getCurrentTimeLabel(),
    };
    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setAiBusy(true);

    try {
      const reply = await requestInTouchChat({
        seniorName,
        topic: selectedTopic,
        history: nextHistory,
        message: clean,
      });
      const aiTurn: InTouchTurn = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: reply,
        time: getCurrentTimeLabel(),
      };
      setTurns((prev) => [...prev, aiTurn]);
      setAiBusy(false);
      await speakWithWarmVoice(reply, aiTurn.id);
    } catch (err) {
      setAiBusy(false);
      setCallError(
        err instanceof Error ? err.message : 'Antwort konnte nicht geladen werden.'
      );
    }
  };

  const handleToggleMicrophone = () => {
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
      setCallError(
        'Spracherkennung wird in diesem Browser nicht unterstützt. Sie können unten auf eine Antwort tippen oder kurz schreiben.'
      );
      return;
    }

    stopInTouchAudio();
    setCallError('');
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'de-DE';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      setListeningMic(false);
      if (transcript.trim()) {
        void handleSendUserUtterance(transcript.trim());
      }
    };

    recognition.onerror = () => {
      setListeningMic(false);
      setCallError('Mikrofon konnte nichts verstehen. Bitte einfach nochmal versuchen oder unten eintippen.');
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

  const handlePreserveCurrentStory = async () => {
    if (turns.length === 0 || savingStory) return;
    setSavingStory(true);
    setCallError('');
    try {
      const distilled = await requestPreserveStory({
        seniorName,
        transcript: turns,
      });
      const dateStr = new Date().toLocaleDateString('de-DE', {
        day: 'numeric',
        month: 'long',
      });
      onSaveStory({
        id: `story-${Date.now()}`,
        title: distilled.title,
        date: dateStr,
        topic: distilled.topic,
        summary: distilled.summary,
        quote: distilled.quote,
      });
      setStorySavedMessage(
        `„${distilled.title}“ wurde im Familienbuch gespeichert.`
      );
      onPlayFeedback('Familiengeschichte gespeichert');
    } catch (err) {
      setCallError(
        err instanceof Error ? err.message : 'Geschichte konnte nicht gespeichert werden.'
      );
    } finally {
      setSavingStory(false);
    }
  };

  const handleEndCall = () => {
    stopInTouchAudio();
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    setListeningMic(false);
    setCallActive(false);
    onPlayFeedback('Memory Gespräch beendet');
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim() || !remMessage.trim() || !remTime.trim()) return;
    onAddReminder({
      time: remTime,
      title: remTitle.trim(),
      category: remCategory,
      caregiverName: remAuthor.trim() || 'Familie',
      message: remMessage.trim(),
      enabled: true,
    });
    setRemTitle('');
    setRemMessage('');
    onPlayFeedback('Neue Erinnerung gespeichert');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header + 3 Giant Tabs */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Memory · Täglicher Anruf & Erinnerungen
            </h1>
            <p className={`text-lg ${tokens.textSecondary} mt-1`}>
              Rund um die Uhr plaudern, Geschichten bewahren und freundliche Erinnerungs-Anrufe erhalten.
            </p>
          </div>
          <span className={`text-lg font-bold tabular-nums ${tokens.textSecondary}`}>
            {inTouch.reminders.filter((r) => r.enabled).length} aktive Erinnerungen · {inTouch.stories.length} Geschichten
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('call');
              onPlayFeedback('Täglicher Anruf');
            }}
            className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer whitespace-nowrap ${
              activeTab === 'call' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <Phone className="w-7 h-7 shrink-0" />
            <span>Täglicher Anruf</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('reminders');
              onPlayFeedback('Erinnerungen und Überwachung');
            }}
            className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer whitespace-nowrap ${
              activeTab === 'reminders' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <BellRing className="w-7 h-7 shrink-0" />
            <span>Erinnerungen</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('stories');
              onPlayFeedback('Familiengeschichten');
            }}
            className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer whitespace-nowrap ${
              activeTab === 'stories' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <BookHeart className="w-7 h-7 shrink-0" />
            <span>Geschichten</span>
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: 24/7 AI COMPANION CALL ==================== */}
      {activeTab === 'call' && !callActive && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className={`lg:col-span-7 rounded-3xl p-6 sm:p-8 flex flex-col gap-6 ${tokens.surface}`}>
            <div>
              <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                Jederzeit ein herzliches Gespräch (24/7)
              </h2>
              <p className={`${textScale.body} ${tokens.textSecondary} mt-2`}>
                Wählen Sie ein Thema oder tippen Sie direkt auf die große grüne Taste. Memory ruft mit warmer Stimme an, hört aufmerksam zu und bewahrt auf Wunsch Ihre schönsten Erinnerungen für die Familie.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {INTOUCH_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => setSelectedTopic(topic.title)}
                  className={`senior-tactile rounded-2xl p-5 text-left cursor-pointer ${
                    selectedTopic === topic.title
                      ? tokens.accentButton
                      : tokens.secondaryButton
                  }`}
                >
                  <div className="text-xl font-extrabold">{topic.title}</div>
                  <div className="text-base opacity-85 mt-1">{topic.subtitle}</div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleStartAiCall()}
              className="senior-tactile w-full min-h-[92px] rounded-2xl px-6 py-5 bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] flex items-center justify-center gap-4 text-2xl sm:text-3xl font-extrabold cursor-pointer"
            >
              <Phone className="w-9 h-9 shrink-0" strokeWidth={2.5} />
              <span>Memory jetzt anrufen</span>
            </button>
          </section>

          <aside className={`lg:col-span-5 rounded-3xl p-6 sm:p-7 flex flex-col gap-5 ${tokens.surface}`}>
            <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
              Vertraute Stimme wählen
            </h2>
            <p className={`text-base ${tokens.textSecondary}`}>
              Diese Stimme wird für Gespräche und für Ihre täglichen Erinnerungs-Anrufe verwendet:
            </p>

            <div className="flex flex-col gap-3">
              {INTOUCH_VOICES.map((v) => {
                const sampleText =
                  v.id === 'Kore'
                    ? 'Hallo, ich bin Kore. Ich spreche ruhig, warm und vertraut mit Ihnen.'
                    : v.id === 'Zephyr'
                      ? 'Hallo, ich bin Zephyr. Ich spreche sanft, hell und ganz deutlich.'
                      : 'Hallo, ich bin Puck. Schön, dass wir miteinander sprechen!';
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onUpdateVoice(v.id);
                      void speakWithWarmVoice(sampleText, `preview-${v.id}`, v.id);
                    }}
                    className={`senior-tactile min-h-[68px] rounded-2xl px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer ${
                      inTouch.voice === v.id ? tokens.accentButton : tokens.secondaryButton
                    }`}
                  >
                    <div>
                      <div className="text-xl font-extrabold">{v.label}</div>
                      <div className="text-base opacity-85">{v.description}</div>
                    </div>
                    <span className="text-lg font-extrabold whitespace-nowrap">
                      {speakingTextId === `preview-${v.id}`
                        ? 'Spricht…'
                        : inTouch.voice === v.id
                          ? 'Aktiv · Anhören'
                          : 'Anhören'}
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* ACTIVE 24/7 AI PHONE CALL VIEW */}
      {activeTab === 'call' && callActive && (
        <div className={`rounded-3xl p-6 sm:p-8 flex flex-col gap-6 ${tokens.surface}`}>
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-current/15 pb-5">
            <div>
              <p className={`text-lg font-bold ${tokens.textSecondary}`}>
                Memory Gespräch · {selectedTopic} · Stimme: {inTouch.voice}
              </p>
              <h2 className="text-3xl sm:text-4xl font-extrabold mt-1">
                {aiBusy
                  ? 'Memory überlegt kurz…'
                  : speakingTextId
                    ? 'Memory spricht…'
                    : listeningMic
                      ? 'Ich höre Ihnen zu…'
                      : 'Gespräch aktiv'}
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <span className="text-3xl font-extrabold tabular-nums text-center sm:text-right">
                {formatDuration(callSeconds)}
              </span>
              <button
                type="button"
                onClick={handleEndCall}
                className="senior-tactile w-full sm:w-auto min-h-[64px] px-6 py-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white border-2 border-[#7F1D1D] flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer"
              >
                <PhoneOff className="w-6 h-6 shrink-0" />
                <span>Auflegen</span>
              </button>
            </div>
          </div>

          {callError && (
            <div
              role="alert"
              className="rounded-2xl p-5 bg-[#B91C1C] text-white flex flex-wrap items-center justify-between gap-4 text-lg font-bold"
            >
              <span className="flex-1 min-w-[220px]">{callError}</span>
              <button
                type="button"
                disabled={aiBusy}
                onClick={() => {
                  const lastUserTurn = [...turns].reverse().find((t) => t.role === 'user');
                  if (turns.length === 0) {
                    void handleStartAiCall(selectedTopic);
                  } else if (lastUserTurn && turns[turns.length - 1]?.role === 'user') {
                    setTurns((prev) => prev.slice(0, -1));
                    void handleSendUserUtterance(lastUserTurn.text);
                  } else {
                    setCallError('');
                  }
                }}
                className="senior-tactile w-full sm:w-auto min-h-[52px] px-5 py-2.5 rounded-xl bg-white text-slate-950 font-extrabold text-lg cursor-pointer"
              >
                Nochmal versuchen
              </button>
            </div>
          )}

          {storySavedMessage && (
            <div
              role="status"
              className={`rounded-2xl p-4 flex items-center gap-3 text-xl font-bold ${tokens.surfaceSubtle}`}
            >
              <Check className="w-7 h-7 text-[#146C43] dark:text-emerald-400 shrink-0" />
              <span>{storySavedMessage}</span>
            </div>
          )}

          {/* Large Readable Call Transcript */}
          <div className="flex flex-col gap-4 max-h-[380px] overflow-y-auto pr-1">
            {turns.map((turn) => {
              const isAssistant = turn.role === 'assistant';
              return (
                <div
                  key={turn.id}
                  className={`flex flex-col ${isAssistant ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[92%] sm:max-w-[82%] rounded-3xl p-5 border-2 ${
                      isAssistant
                        ? tokens.surfaceSubtle
                        : tokens.isContrast
                          ? 'bg-[#FFE600] text-black border-[#FFE600]'
                          : 'bg-[#146C43] text-white border-[#0F5132]'
                    }`}
                  >
                    <p className={`${textScale.body} font-medium`}>{turn.text}</p>
                    <div className="mt-3 flex items-center justify-between gap-4">
                      <span className="text-sm font-bold opacity-80 tabular-nums">
                        {isAssistant ? 'Memory' : seniorName} · {turn.time}
                      </span>
                      {isAssistant && (
                        <button
                          type="button"
                          onClick={() => void speakWithWarmVoice(turn.text, turn.id)}
                          className={`senior-tactile min-h-[44px] px-4 py-1.5 rounded-xl flex items-center gap-2 text-base font-bold cursor-pointer ${tokens.secondaryButton}`}
                        >
                          <Volume2 className="w-5 h-5 shrink-0" />
                          <span>Nochmal hören</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Giant Microphone + Story Preservation Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={aiBusy}
              onClick={handleToggleMicrophone}
              className={`senior-tactile min-h-[84px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-2xl font-extrabold cursor-pointer ${
                listeningMic
                  ? 'bg-[#B91C1C] text-white border-2 border-[#7F1D1D]'
                  : 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
              }`}
            >
              {listeningMic ? (
                <>
                  <MicOff className="w-8 h-8 shrink-0" />
                  <span>Zuhören beenden</span>
                </>
              ) : (
                <>
                  <Mic className="w-8 h-8 shrink-0" />
                  <span>Jetzt sprechen</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={turns.length < 2 || savingStory}
              onClick={() => void handlePreserveCurrentStory()}
              className={`senior-tactile min-h-[84px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer disabled:opacity-50 ${tokens.secondaryButton}`}
            >
              <BookHeart className="w-7 h-7 shrink-0" />
              <span>
                {savingStory ? 'Wird gespeichert…' : 'Geschichte für Familie bewahren'}
              </span>
            </button>
          </div>

          {/* Simple Quick Answers + Optional Text Input */}
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {CALL_QUICK_PROMPTS.map((quick) => (
                <button
                  key={quick}
                  type="button"
                  disabled={aiBusy}
                  onClick={() => void handleSendUserUtterance(quick)}
                  className={`senior-tactile min-h-[58px] rounded-2xl px-4 py-3 text-left text-base sm:text-lg font-bold cursor-pointer ${tokens.secondaryButton}`}
                >
                  {quick}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSendUserUtterance(userDraft);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={userDraft}
                onChange={(e) => setUserDraft(e.target.value)}
                placeholder="Oder hier kurz antworten…"
                className={`flex-1 min-h-[62px] rounded-2xl px-5 py-3 text-xl ${tokens.inputBg}`}
              />
              <button
                type="submit"
                disabled={!userDraft.trim() || aiBusy}
                className={`senior-tactile w-full sm:w-auto min-h-[62px] px-7 py-3 rounded-2xl flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer disabled:opacity-50 ${tokens.accentButton}`}
              >
                <Send className="w-6 h-6 shrink-0" />
                <span>Antworten</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: ONE-WAY REMINDERS & 3-MISS MONITORING ==================== */}
      {activeTab === 'reminders' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Scheduled One-Way Reminders */}
          <section className="lg:col-span-7 flex flex-col gap-5">
            {/* Caregiver Monitoring Status Summary */}
            <div
              className={`rounded-3xl p-6 flex flex-wrap items-center justify-between gap-4 border-2 ${
                inTouch.consecutiveMissedCount >= 3
                  ? 'bg-[#B91C1C] text-white border-[#7F1D1D]'
                  : tokens.surface
              }`}
            >
              <div className="flex items-start gap-4">
                <ShieldAlert className="w-9 h-9 shrink-0 mt-0.5" strokeWidth={2.4} />
                <div>
                  <h2 className="text-2xl font-extrabold">
                    {inTouch.consecutiveMissedCount >= 3
                      ? 'SMS-Benachrichtigung an Angehörige gesendet'
                      : 'Tägliche Erinnerungs-Überwachung aktiv'}
                  </h2>
                  <p className="text-lg opacity-90 mt-1 tabular-nums">
                    Verpasste Anrufe in Folge: {inTouch.consecutiveMissedCount} von 3 · SMS-Kontakt: {inTouch.caregiverName} ({inTouch.caregiverPhone})
                  </p>
                </div>
              </div>

              {inTouch.consecutiveMissedCount > 0 && (
                <button
                  type="button"
                  onClick={onResetMissedCounter}
                  className="senior-tactile w-full sm:w-auto min-h-[54px] px-5 py-2.5 rounded-2xl bg-white text-slate-950 border-2 border-slate-300 text-lg font-extrabold cursor-pointer"
                >
                  Alles in Ordnung (Zurücksetzen)
                </button>
              )}
            </div>

            {/* Reminder Cards */}
            <div className="flex flex-col gap-4">
              {inTouch.reminders.map((rem) => (
                <div
                  key={rem.id}
                  className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <div className="text-2xl sm:text-3xl font-extrabold tabular-nums">
                        {rem.time} Uhr · {rem.title}
                      </div>
                      <p className={`text-base font-bold ${tokens.textSecondary} mt-0.5`}>
                        {rem.category} · Geschrieben von {rem.caregiverName} · Einweg-Anruf
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleReminder(rem.id)}
                        className={`senior-tactile min-h-[48px] px-4 py-2 rounded-xl text-base font-extrabold cursor-pointer whitespace-nowrap ${
                          rem.enabled ? tokens.accentButton : tokens.secondaryButton
                        }`}
                      >
                        {rem.enabled ? 'Aktiv' : 'Pausiert'}
                      </button>
                      <button
                        type="button"
                        aria-label={`${rem.title} löschen`}
                        onClick={() => onDeleteReminder(rem.id)}
                        className={`senior-tactile min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  <p className={`${textScale.body} ${tokens.textSecondary}`}>
                    „{rem.message}“
                  </p>

                  <button
                    type="button"
                    onClick={() => onTriggerReminderCall(rem)}
                    className="senior-tactile min-h-[62px] rounded-2xl px-5 py-3 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer"
                  >
                    <Phone className="w-6 h-6 shrink-0" />
                    <span>Erinnerungs-Anruf jetzt auslösen</span>
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Right 5 Cols: Caregiver Setup Form + SMS & Call Monitoring Log */}
          <aside className="lg:col-span-5 flex flex-col gap-5">
            <form
              onSubmit={handleCreateReminder}
              className={`rounded-3xl p-6 flex flex-col gap-4 ${tokens.surface}`}
            >
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                Neue Erinnerung schreiben
              </h2>
              <p className={`text-base ${tokens.textSecondary}`}>
                Angehörige schreiben den Text – Memory ruft zur gewünschten Uhrzeit automatisch an und liest die Nachricht vor.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className={`text-base font-bold ${tokens.textSecondary}`}>Uhrzeit</span>
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className={`min-h-[54px] rounded-2xl px-4 py-2 text-xl font-bold tabular-nums ${tokens.inputBg}`}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className={`text-base font-bold ${tokens.textSecondary}`}>Bereich</span>
                  <select
                    value={remCategory}
                    onChange={(e) => setRemCategory(e.target.value as ReminderCategory)}
                    className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg font-bold ${tokens.inputBg}`}
                  >
                    <option value="Medikamente">Medikamente</option>
                    <option value="Trinken">Trinken</option>
                    <option value="Termin">Termin</option>
                    <option value="Wohlfühlen">Wohlfühlen</option>
                  </select>
                </label>
              </div>

              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Titel (z. B. Nachmittags-Tee)"
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />

              <input
                type="text"
                value={remAuthor}
                onChange={(e) => setRemAuthor(e.target.value)}
                placeholder="Geschrieben von (z. B. Anna)"
                className={`min-h-[54px] rounded-2xl px-4 py-2 text-lg ${tokens.inputBg}`}
              />

              <textarea
                rows={3}
                value={remMessage}
                onChange={(e) => setRemMessage(e.target.value)}
                placeholder="Herzliche Nachricht, die vorgelesen wird…"
                className={`rounded-2xl px-4 py-3 text-lg ${tokens.inputBg}`}
              />

              <button
                type="submit"
                disabled={!remTitle.trim() || !remMessage.trim()}
                className="senior-tactile min-h-[62px] rounded-2xl px-5 py-3 bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-6 h-6" />
                <span>Erinnerung speichern</span>
              </button>
            </form>

            {/* SMS Caregiver Contact & Alerts Log */}
            <div className={`rounded-3xl p-6 flex flex-col gap-4 ${tokens.surface}`}>
              <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                SMS-Überwachung (bei 3 verpassten Anrufen)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={inTouch.caregiverName}
                  onChange={(e) =>
                    onUpdateCaregiver(e.target.value, inTouch.caregiverPhone)
                  }
                  placeholder="Name Angehörige"
                  className={`min-h-[50px] rounded-xl px-4 py-2 text-base font-bold ${tokens.inputBg}`}
                />
                <input
                  type="tel"
                  value={inTouch.caregiverPhone}
                  onChange={(e) =>
                    onUpdateCaregiver(inTouch.caregiverName, e.target.value)
                  }
                  placeholder="SMS-Telefonnummer"
                  className={`min-h-[50px] rounded-xl px-4 py-2 text-base font-bold tabular-nums ${tokens.inputBg}`}
                />
              </div>

              {inTouch.smsAlerts.length > 0 && (
                <div className="flex flex-col gap-2.5 pt-2">
                  <div className="text-base font-extrabold text-[#B91C1C] dark:text-red-400">
                    Gesendete SMS-Benachrichtigungen:
                  </div>
                  {inTouch.smsAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className={`rounded-2xl p-4 text-base ${tokens.surfaceSubtle}`}
                    >
                      <div className="font-extrabold tabular-nums">
                        SMS an {alert.recipientName} ({alert.recipientPhone}) · {alert.sentAt}
                      </div>
                      <p className={`${tokens.textSecondary} mt-1`}>{alert.message}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-current/15">
                <div className={`text-base font-bold mb-2 ${tokens.textSecondary}`}>
                  Letzte Erinnerungs-Anrufe:
                </div>
                {inTouch.callLogs.length === 0 ? (
                  <p className={`text-base ${tokens.textSecondary}`}>
                    Noch keine Anrufe protokolliert.
                  </p>
                ) : (
                  <ul className={`divide-y ${tokens.divider}`}>
                    {inTouch.callLogs.slice(0, 6).map((log) => (
                      <li
                        key={log.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-base"
                      >
                        <span className="font-bold truncate">
                          {log.time} · {log.reminderTitle}
                        </span>
                        <span
                          className={`font-extrabold whitespace-nowrap ${
                            log.outcome === 'answered'
                              ? 'text-[#146C43] dark:text-emerald-400'
                              : 'text-[#B91C1C] dark:text-red-400'
                          }`}
                        >
                          {log.outcome === 'answered' ? 'Gehört' : 'Verpasst'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ==================== TAB 3: PRESERVED FAMILY LEGACY STORIES ==================== */}
      {activeTab === 'stories' && (
        <div className="flex flex-col gap-5">
          <p className={`${textScale.body} ${tokens.textSecondary}`}>
            Schöne Erinnerungen aus Ihren Memory-Gesprächen – dauerhaft bewahrt für Kinder und Enkelkinder.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {inTouch.stories.map((story) => (
              <article
                key={story.id}
                className={`rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5 ${tokens.surface}`}
              >
                <div>
                  <div className={`text-base font-bold ${tokens.textSecondary}`}>
                    {story.topic} · {story.date}
                  </div>
                  <h2 className={`${textScale.tileTitle} ${tokens.textPrimary} mt-1`}>
                    {story.title}
                  </h2>
                  <p className={`${textScale.body} ${tokens.textSecondary} mt-3`}>
                    {story.summary}
                  </p>
                  {story.quote && (
                    <p className={`text-xl font-bold italic ${tokens.textPrimary} mt-4 pt-4 border-t ${tokens.divider}`}>
                      {story.quote}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void speakWithWarmVoice(
                      `${story.title}. ${story.summary}`,
                      story.id
                    )
                  }
                  className={`senior-tactile min-h-[60px] rounded-2xl px-5 py-3 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  <Volume2 className="w-6 h-6 shrink-0" />
                  <span>
                    {speakingTextId === story.id
                      ? 'Wird vorgelesen…'
                      : 'Geschichte vorlesen'}
                  </span>
                </button>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
