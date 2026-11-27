import { useEffect, useState } from 'react';
import { Delete, Phone, PhoneOff, Volume2 } from 'lucide-react';
import { Contact, LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { ResilientImage } from './ResilientImage';

interface PhoneScreenProps {
  settings: LauncherSettings;
  contacts: Contact[];
  activeCallTarget: Contact | { name: string; relation: string; phone: string; photoUrl?: string; initials: string; accentColor: string } | null;
  pendingConfirmContact: Contact | null;
  onRequestCall: (contact: Contact) => void;
  onStartDirectNumberCall: (numberStr: string) => void;
  onConfirmCall: () => void;
  onCancelConfirm: () => void;
  onEndCall: () => void;
  onPlayFeedback: (spoken?: string) => void;
}

const DIAL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

export function PhoneScreen({
  settings,
  contacts,
  activeCallTarget,
  pendingConfirmContact,
  onRequestCall,
  onStartDirectNumberCall,
  onConfirmCall,
  onCancelConfirm,
  onEndCall,
  onPlayFeedback,
}: PhoneScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const [tab, setTab] = useState<'contacts' | 'keypad'>('contacts');
  const [dialedNumber, setDialedNumber] = useState('');
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callSeconds, setCallSeconds] = useState(0);

  useEffect(() => {
    if (!activeCallTarget) {
      setCallSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCallTarget]);

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const rem = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${rem}`;
  };

  // Active Call Full-Focus View
  if (activeCallTarget) {
    return (
      <div
        className={`rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-6 ${tokens.surface}`}
      >
        <div className={`text-xl font-bold ${tokens.textSecondary}`}>
          {callSeconds < 2 ? 'Verbindung wird hergestellt…' : 'Gespräch aktiv'}
        </div>

        <ResilientImage
          src={activeCallTarget.photoUrl}
          alt={activeCallTarget.name}
          fallbackLabel={activeCallTarget.initials}
          fallbackColor={activeCallTarget.accentColor}
          className={`w-36 h-36 sm:w-44 sm:h-44 rounded-3xl object-cover border-4 ${
            tokens.isContrast ? 'border-[#FFE600]' : 'border-[#146C43]'
          }`}
        />

        <div>
          <h1 className={`text-4xl sm:text-5xl font-extrabold ${tokens.textPrimary}`}>
            {activeCallTarget.name}
          </h1>
          <p className={`${textScale.body} ${tokens.textSecondary} mt-2`}>
            {activeCallTarget.relation} · {activeCallTarget.phone}
          </p>
          <p className="text-3xl sm:text-4xl font-extrabold tabular-nums mt-4">
            {formatDuration(callSeconds)}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl mt-4">
          <button
            type="button"
            onClick={() => {
              const next = !speakerOn;
              setSpeakerOn(next);
              onPlayFeedback(next ? 'Lautsprecher eingeschaltet' : 'Lautsprecher ausgeschaltet');
            }}
            className={`senior-tactile min-h-[76px] sm:min-h-[84px] rounded-2xl px-4 sm:px-6 py-4 flex items-center justify-center gap-3 text-xl sm:text-2xl font-bold cursor-pointer text-center leading-tight ${
              speakerOn ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <Volume2 className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" strokeWidth={2.4} />
            <span>
              {speakerOn ? 'Lautsprecher: Ein' : 'Lautsprecher: Aus'}
            </span>
          </button>

          <button
            type="button"
            onClick={onEndCall}
            className="senior-tactile min-h-[76px] sm:min-h-[84px] rounded-2xl px-4 sm:px-6 py-4 bg-[#B91C1C] hover:bg-[#991B1B] text-white border-2 border-[#991B1B] flex items-center justify-center gap-3 text-xl sm:text-2xl font-extrabold cursor-pointer"
          >
            <PhoneOff className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" strokeWidth={2.4} />
            <span>Auflegen</span>
          </button>
        </div>
      </div>
    );
  }

  // Calm Safety Confirmation before calling
  if (pendingConfirmContact) {
    return (
      <div
        className={`rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-6 ${tokens.surface}`}
      >
        <h1 className={`text-3xl sm:text-4xl font-extrabold ${tokens.textPrimary}`}>
          Möchten Sie {pendingConfirmContact.name} anrufen?
        </h1>

        <ResilientImage
          src={pendingConfirmContact.photoUrl}
          alt={pendingConfirmContact.name}
          fallbackLabel={pendingConfirmContact.initials}
          fallbackColor={pendingConfirmContact.accentColor}
          className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl object-cover border-2 border-slate-300"
        />

        <p className={`${textScale.body} ${tokens.textSecondary}`}>
          {pendingConfirmContact.relation} · {pendingConfirmContact.phone}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl mt-2">
          <button
            type="button"
            onClick={onConfirmCall}
            className="senior-tactile min-h-[88px] rounded-2xl px-6 py-5 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] flex items-center justify-center gap-3 text-2xl sm:text-3xl font-extrabold cursor-pointer"
          >
            <Phone className="w-8 h-8 shrink-0" strokeWidth={2.5} />
            <span>Ja, anrufen</span>
          </button>

          <button
            type="button"
            onClick={onCancelConfirm}
            className={`senior-tactile min-h-[88px] rounded-2xl px-6 py-5 text-2xl sm:text-3xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
          >
            Abbrechen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Large Segmented Tab Switch */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setTab('contacts');
            onPlayFeedback('Kontakte anzeigen');
          }}
          className={`senior-tactile min-h-[64px] sm:min-h-[68px] rounded-2xl px-3 sm:px-5 py-3 text-base sm:text-2xl font-extrabold leading-tight text-center break-words cursor-pointer min-w-0 flex items-center justify-center ${
            tab === 'contacts' ? tokens.accentButton : tokens.secondaryButton
          }`}
        >
          Familie & Kontakte
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('keypad');
            onPlayFeedback('Ziffernblock öffnen');
          }}
          className={`senior-tactile min-h-[64px] sm:min-h-[68px] rounded-2xl px-3 sm:px-5 py-3 text-base sm:text-2xl font-extrabold leading-tight text-center break-words cursor-pointer min-w-0 flex items-center justify-center ${
            tab === 'keypad' ? tokens.accentButton : tokens.secondaryButton
          }`}
        >
          Nummer wählen
        </button>
      </div>

      {tab === 'contacts' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {contacts.map((contact) => (
            <button
              key={contact.id}
              type="button"
              onClick={() => onRequestCall(contact)}
              className={`senior-tactile rounded-3xl p-4 sm:p-6 flex items-center gap-4 sm:gap-5 text-left cursor-pointer min-w-0 ${tokens.surface} ${tokens.surfaceHover}`}
            >
              {settings.displayMode !== 'text_only' && (
                <ResilientImage
                  src={contact.photoUrl}
                  alt={contact.name}
                  fallbackLabel={contact.initials}
                  fallbackColor={contact.accentColor}
                  className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl object-cover shrink-0 border-2 border-[#E4E0D7] dark:border-[#3A484F]"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className={`${textScale.tileTitle} ${tokens.textPrimary} truncate`}>
                  {contact.name}
                </div>
                <div className={`${textScale.tileSubtitle} ${tokens.textSecondary} mt-0.5`}>
                  {contact.relation}
                </div>
                <div className={`text-base sm:text-lg font-bold tabular-nums break-all ${tokens.textSecondary} mt-1`}>
                  {contact.phone}
                </div>
                <div
                  className={`mt-2.5 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-base sm:text-lg font-extrabold ${
                    tokens.isContrast
                      ? 'bg-[#FFE600] text-black'
                      : 'bg-[#8D72CE] text-white'
                  }`}
                >
                  <Phone className="w-5 h-5 shrink-0" strokeWidth={2.5} />
                  <span>Anrufen</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className={`rounded-3xl p-5 sm:p-8 max-w-xl mx-auto w-full ${tokens.surface}`}>
          <div
            className={`min-h-[76px] rounded-2xl px-5 py-4 flex items-center justify-between gap-4 mb-5 ${tokens.inputBg}`}
          >
            <span className="text-3xl sm:text-4xl font-extrabold tabular-nums tracking-wider truncate">
              {dialedNumber || 'Nummer eintippen'}
            </span>
            {dialedNumber.length > 0 && (
              <button
                type="button"
                aria-label="Letzte Ziffer löschen"
                onClick={() => {
                  setDialedNumber((prev) => prev.slice(0, -1));
                  onPlayFeedback('Gelöscht');
                }}
                className={`senior-tactile min-h-[52px] min-w-[52px] rounded-xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
              >
                <Delete className="w-7 h-7" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            {DIAL_KEYS.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => {
                  if (dialedNumber.length < 18) {
                    setDialedNumber((prev) => prev + digit);
                    onPlayFeedback(digit);
                  }
                }}
                className={`senior-tactile min-h-[72px] sm:min-h-[82px] rounded-2xl text-3xl sm:text-4xl font-extrabold tabular-nums cursor-pointer ${tokens.secondaryButton}`}
              >
                {digit}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={dialedNumber.trim().length === 0}
            onClick={() => onStartDirectNumberCall(dialedNumber.trim())}
            className={`senior-tactile mt-5 w-full min-h-[80px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-2xl sm:text-3xl font-extrabold cursor-pointer ${
              dialedNumber.trim().length > 0
                ? 'bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132]'
                : 'bg-slate-300 text-slate-600 border-2 border-slate-300 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
            }`}
          >
            <Phone className="w-8 h-8 shrink-0" strokeWidth={2.5} />
            <span>Nummer anrufen</span>
          </button>
        </div>
      )}
    </div>
  );
}
