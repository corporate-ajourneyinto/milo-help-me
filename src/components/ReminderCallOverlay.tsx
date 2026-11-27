import { useCallback, useEffect, useState } from 'react';
import { BellRing, Phone, PhoneOff, Volume2 } from 'lucide-react';
import { InTouchReminder, InTouchVoice } from '../types/intouch';
import { LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import {
  playBase64Wav,
  playGentleRingtone,
  requestInTouchTts,
  stopInTouchAudio,
} from '../utils/intouchApi';
import { speakGermanWithVoice } from '../utils/speech';

interface ReminderCallOverlayProps {
  settings: LauncherSettings;
  reminder: InTouchReminder;
  voice: InTouchVoice;
  consecutiveMissedCount: number;
  onAnswered: (reminder: InTouchReminder) => void;
  onMissed: (reminder: InTouchReminder) => void;
}

export function ReminderCallOverlay({
  settings,
  reminder,
  voice,
  consecutiveMissedCount,
  onAnswered,
  onMissed,
}: ReminderCallOverlayProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [callState, setCallState] = useState<'ringing' | 'playing'>('ringing');
  const [secondsToMiss, setSecondsToMiss] = useState(25);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Gentle periodic ringtone while ringing
  useEffect(() => {
    if (callState !== 'ringing') return;
    playGentleRingtone();
    const ringInterval = window.setInterval(() => {
      playGentleRingtone();
    }, 3200);
    return () => window.clearInterval(ringInterval);
  }, [callState]);

  // Auto-miss countdown if senior does not pick up (pure state update)
  useEffect(() => {
    if (callState !== 'ringing') return;
    const countdown = window.setInterval(() => {
      setSecondsToMiss((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(countdown);
  }, [callState]);

  // Notify parent cleanly after render when countdown hits 0
  useEffect(() => {
    if (callState === 'ringing' && secondsToMiss === 0) {
      onMissed(reminder);
    }
  }, [callState, secondsToMiss, onMissed, reminder]);

  useEffect(() => {
    return () => {
      stopInTouchAudio();
    };
  }, []);

  const playReminderVoice = useCallback(async () => {
    setLoadingAudio(true);
    setAudioError('');
    setIsSpeaking(true);
    try {
      const base64Wav = await requestInTouchTts({
        text: reminder.message,
        voiceName: voice,
        style:
          'Warm, kind, familiar, unhurried German voice delivering a gentle daily wellbeing reminder phone call to a senior',
      });
      setLoadingAudio(false);
      await playBase64Wav(base64Wav);
      setIsSpeaking(false);
    } catch (err) {
      setLoadingAudio(false);
      setIsSpeaking(false);
      const msg = err instanceof Error ? err.message : 'Sprachausgabe nicht verfügbar.';
      setAudioError(msg);
      speakGermanWithVoice(reminder.message, voice);
    }
  }, [reminder.message, voice]);

  const handleAnswer = () => {
    setCallState('playing');
    void playReminderVoice();
  };

  const handleHangUpAfterListening = () => {
    stopInTouchAudio();
    onAnswered(reminder);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Memory Erinnerungs-Anruf: ${reminder.title}`}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
    >
      <div
        className={`w-full max-w-2xl rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-6 shadow-2xl ${tokens.surface}`}
      >
        <div
          className={`w-24 h-24 rounded-full flex items-center justify-center border-4 ${
            callState === 'ringing'
              ? 'bg-[#146C43] text-white border-emerald-300'
              : 'bg-[#8D72CE] text-white border-[#C5B3EE]'
          }`}
        >
          <BellRing className="w-12 h-12" strokeWidth={2.4} />
        </div>

        <div>
          <p className={`text-lg sm:text-xl font-bold ${tokens.textSecondary}`}>
            Memory Erinnerung · {reminder.category} · {reminder.time} Uhr
          </p>
          <h2 className="text-3xl sm:text-4xl font-extrabold mt-2">
            {reminder.title}
          </h2>
          <p className={`text-lg font-bold ${tokens.textSecondary} mt-1`}>
            Nachricht von {reminder.caregiverName} · Einweg-Anruf (keine Antwort nötig)
          </p>
        </div>

        {callState === 'ringing' ? (
          <>
            <p className={`${textScale.body} ${tokens.textSecondary} max-w-lg`}>
              Tippen Sie auf die große grüne Taste, um die freundliche Nachricht anzuhören.
            </p>
            <p className={`text-base font-bold tabular-nums ${tokens.textSecondary}`}>
              Klingelt noch {secondsToMiss} Sekunden · Bisher verpasst in Folge: {consecutiveMissedCount} von 3
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full mt-2">
              <button
                type="button"
                onClick={handleAnswer}
                className="senior-tactile min-h-[88px] rounded-2xl px-6 py-5 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] flex items-center justify-center gap-3 text-2xl font-extrabold cursor-pointer"
              >
                <Phone className="w-8 h-8 shrink-0" strokeWidth={2.5} />
                <span>Abnehmen & anhören</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  stopInTouchAudio();
                  onMissed(reminder);
                }}
                className={`senior-tactile min-h-[88px] rounded-2xl px-6 py-5 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
              >
                <PhoneOff className="w-7 h-7 shrink-0" />
                <span>Nicht abnehmen</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={`w-full rounded-2xl p-6 text-left ${tokens.surfaceSubtle}`}>
              <p className="text-2xl sm:text-3xl font-bold leading-relaxed">
                „{reminder.message}“
              </p>
              <p className={`text-base font-bold mt-4 ${tokens.textSecondary}`}>
                {loadingAudio
                  ? 'Warme Stimme wird vorbereitet…'
                  : isSpeaking
                    ? 'Wird gerade vorgelesen… Sie müssen nichts antworten.'
                    : 'Nachricht vorgelesen. Sie müssen nichts antworten.'}
              </p>
              {audioError && (
                <p className="text-base font-bold text-[#B91C1C] dark:text-red-400 mt-2">
                  Hinweis: {audioError}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full mt-1">
              <button
                type="button"
                disabled={loadingAudio}
                onClick={() => void playReminderVoice()}
                className={`senior-tactile min-h-[78px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
              >
                <Volume2 className="w-7 h-7 shrink-0" />
                <span>Nochmal anhören</span>
              </button>

              <button
                type="button"
                onClick={handleHangUpAfterListening}
                className="senior-tactile min-h-[78px] rounded-2xl px-6 py-4 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] flex items-center justify-center gap-3 text-2xl font-extrabold cursor-pointer"
              >
                <PhoneOff className="w-7 h-7 shrink-0" />
                <span>Danke, auflegen</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
