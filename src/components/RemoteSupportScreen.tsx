import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  HandHelping,
  Monitor,
  MonitorOff,
  MousePointerClick,
  Plus,
  Send,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import {
  FontScale,
  HomeTileCount,
  LauncherSettings,
  ScreenId,
  ThemeMode,
  TileDisplayMode,
} from '../types/launcher';
import {
  RemoteControlAction,
  RemoteHint,
  RemotePointer,
  RemoteRole,
  RemoteSessionStatus,
  SharedSeniorSnapshot,
} from '../types/remoteSupport';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { getShareBaseUrl } from '../utils/apiBase';
import { speakGerman } from '../utils/speech';
import { ResilientImage } from './ResilientImage';

interface RemoteSupportScreenProps {
  settings: LauncherSettings;
  role: RemoteRole;
  status: RemoteSessionStatus;
  sessionCode: string;
  helperName: string;
  pendingHelperName: string;
  allowControl: boolean;
  remoteSnapshot: SharedSeniorSnapshot | null;
  activePointer: RemotePointer | null;
  latestHint: RemoteHint | null;
  errorMessage: string;
  statusMessage: string;
  screenVideoActive: boolean;
  remoteVideoStream: MediaStream | null;
  initialJoinCode: string;
  onStartSeniorSession: () => void;
  onApproveHelper: (approved: boolean) => void;
  onSetAllowControl: (allowed: boolean) => void;
  onJoinAsHelper: (code: string, helperName: string) => void;
  onSendPointer: (xPercent: number, yPercent: number, label: string) => void;
  onSendHint: (text: string) => void;
  onSendControlAction: (action: RemoteControlAction) => void;
  onStartScreenVideoShare: () => void;
  onStopScreenVideoShare: () => void;
  onEndSession: () => void;
  onReturnHomeWithSession: () => void;
  onPlayFeedback: (spoken?: string) => void;
}

const QUICK_HINTS = [
  'Tippen Sie jetzt auf die grüne Taste „Anrufen“.',
  'Tippen Sie unten auf „Zurück zum Start“.',
  'Schauen Sie auf den gelben Kreis – dort können Sie tippen.',
  'Alles richtig gemacht! Super!',
];

const SCREEN_LABELS: Record<ScreenId, string> = {
  home: 'Startseite',
  phone: 'Anrufen',
  messages: 'Nachrichten',
  photos: 'Fotos',
  camera: 'Kamera',
  flashlight: 'Taschenlampe',
  weather: 'Wetter & Standort (GPS)',
  magnifier: 'Digitale Lupe',
  timer: 'Timer & Wecker',
  notes: 'Einkauf & Notizen',
  radio: 'Radio',
  schedule: 'Tagesplan',
  wellness: 'Gesundheit',
  intouch: 'Memory',
  assistant: 'Milo KI-Helfer',
  support: 'Fernhilfe',
  emergency: 'Notruf 112',
  settings: 'Einrichten',
};

function formatCodeGroups(code: string): string {
  const digits = code.replace(/\D/g, '');
  if (digits.length !== 6) return code;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function RemoteSupportScreen({
  settings,
  role,
  status,
  sessionCode,
  helperName,
  pendingHelperName,
  allowControl,
  remoteSnapshot,
  activePointer,
  latestHint,
  errorMessage,
  statusMessage,
  screenVideoActive,
  remoteVideoStream,
  initialJoinCode,
  onStartSeniorSession,
  onApproveHelper,
  onSetAllowControl,
  onJoinAsHelper,
  onSendPointer,
  onSendHint,
  onSendControlAction,
  onStartScreenVideoShare,
  onStopScreenVideoShare,
  onEndSession,
  onReturnHomeWithSession,
  onPlayFeedback,
}: RemoteSupportScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const [modeTab, setModeTab] = useState<'senior' | 'helper'>(
    initialJoinCode ? 'helper' : role === 'helper' ? 'helper' : 'senior'
  );
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [myHelperName, setMyHelperName] = useState('Anna');
  const [copiedLink, setCopiedLink] = useState(false);
  const [hintDraft, setHintDraft] = useState('');
  const [pointerLabel, setPointerLabel] = useState('Hier tippen');
  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (role === 'helper') setModeTab('helper');
    if (role === 'senior') setModeTab('senior');
  }, [role]);

  useEffect(() => {
    if (videoRef.current && remoteVideoStream) {
      videoRef.current.srcObject = remoteVideoStream;
      void videoRef.current.play().catch(() => {});
    }
  }, [remoteVideoStream]);

  const handleCopyInviteLink = async () => {
    if (!sessionCode) return;
    const url = `${getShareBaseUrl()}/?fernhilfe=${sessionCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      onPlayFeedback('Hilfe-Link kopiert');
      window.setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleMirroredClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = ((e.clientX - rect.left) / rect.width) * 100;
    const yPercent = ((e.clientY - rect.top) / rect.height) * 100;
    onSendPointer(xPercent, yPercent, pointerLabel || 'Hier tippen');
    onPlayFeedback('Zeigepunkt gesendet');
  };

  const handleAddRemoteContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    onSendControlAction({
      type: 'add_contact',
      name: newContactName.trim(),
      relation: newContactRelation.trim() || 'Familie',
      phone: newContactPhone.trim(),
    });
    setNewContactName('');
    setNewContactRelation('');
    setNewContactPhone('');
  };

  const isSessionActive = role !== 'none' && status !== 'idle';

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Fernhilfe & Bildschirm teilen
          </h1>
          <p className={`text-lg ${tokens.textSecondary} mt-1`}>
            Gemeinsam live auf das Smartphone schauen, Stellen markieren und Einstellungen einfach anpassen.
          </p>
        </div>

        {isSessionActive && (
          <button
            type="button"
            onClick={onEndSession}
            className="senior-tactile w-full sm:w-auto min-h-[60px] px-6 py-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white border-2 border-[#7F1D1D] flex items-center justify-center gap-2 text-xl font-extrabold cursor-pointer whitespace-nowrap"
          >
            <X className="w-6 h-6 shrink-0" strokeWidth={2.8} />
            <span>Fernhilfe beenden</span>
          </button>
        )}
      </div>

      {/* Role Selector (only when no active session) */}
      {!isSessionActive && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              setModeTab('senior');
              onPlayFeedback('Ich brauche Hilfe');
            }}
            className={`senior-tactile min-h-[76px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-xl sm:text-2xl font-extrabold cursor-pointer ${
              modeTab === 'senior' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <HandHelping className="w-7 h-7 shrink-0" />
            <span>Ich brauche Hilfe</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setModeTab('helper');
              onPlayFeedback('Jemandem helfen');
            }}
            className={`senior-tactile min-h-[76px] rounded-2xl px-6 py-4 flex items-center justify-center gap-3 text-xl sm:text-2xl font-extrabold cursor-pointer ${
              modeTab === 'helper' ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            <Monitor className="w-7 h-7 shrink-0" />
            <span>Jemandem helfen</span>
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="rounded-2xl p-5 bg-[#B91C1C] text-white border-2 border-[#7F1D1D] text-xl font-bold"
        >
          {errorMessage}
        </div>
      )}

      {statusMessage && !errorMessage && status === 'idle' && (
        <div role="status" className={`rounded-2xl p-5 text-xl font-bold ${tokens.surfaceSubtle}`}>
          {statusMessage}
        </div>
      )}

      {/* ==================== SENIOR VIEW ==================== */}
      {modeTab === 'senior' && (
        <div className="flex flex-col gap-6">
          {status === 'idle' && (
            <div className={`rounded-3xl p-6 sm:p-8 flex flex-col gap-6 ${tokens.surface}`}>
              <div className="flex items-start gap-4">
                <div
                  className={`w-16 h-16 rounded-2xl flex items-center justify-center shrink-0 ${
                    tokens.isContrast
                      ? 'bg-[#FFE600] text-black'
                      : 'bg-[#8D72CE] text-white'
                  }`}
                >
                  <ShieldCheck className="w-9 h-9" strokeWidth={2.4} />
                </div>
                <div>
                  <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                    Sicher Hilfe von der Familie bekommen
                  </h2>
                  <p className={`${textScale.body} ${tokens.textSecondary} mt-2`}>
                    Tippen Sie auf die große Taste unten. Sie erhalten einen 6-stelligen Code. Erst wenn Sie die Anfrage ausdrücklich annehmen, kann Ihre Vertrauensperson den Bildschirm sehen.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onStartSeniorSession();
                  onPlayFeedback('Hilfe-Code wird erstellt');
                }}
                className="senior-tactile w-full min-h-[92px] rounded-2xl px-6 py-5 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] text-2xl sm:text-3xl font-extrabold cursor-pointer"
              >
                Hilfe-Code erstellen
              </button>
            </div>
          )}

          {role === 'senior' && status === 'waiting_for_helper' && (
            <div className={`rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-6 ${tokens.surface}`}>
              <p className={`text-xl sm:text-2xl font-bold ${tokens.textSecondary}`}>
                Nennen Sie diesen Code am Telefon:
              </p>

              <div
                className={`px-8 py-6 rounded-3xl border-4 text-5xl sm:text-7xl font-extrabold tabular-nums tracking-widest ${
                  tokens.isContrast
                    ? 'bg-black text-[#FFE600] border-[#FFE600]'
                    : 'bg-[#F8F7F4] text-[#43535A] border-[#8D72CE] dark:bg-[#1A2125] dark:text-[#F8F7F4] dark:border-[#A68EE0]'
                }`}
              >
                {formatCodeGroups(sessionCode)}
              </div>

              <p className={`${textScale.body} ${tokens.textSecondary} max-w-xl`}>
                Warten auf Ihren Helfer… Sobald der Code eingegeben wird, fragen wir Sie hier noch einmal um Erlaubnis.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
                <button
                  type="button"
                  onClick={() => {
                    const digitsSpoken = sessionCode.split('').join(' ');
                    speakGerman(`Ihr Hilfe-Code lautet: ${digitsSpoken}`);
                  }}
                  className={`senior-tactile min-h-[72px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  <Volume2 className="w-7 h-7 shrink-0" />
                  <span>Code vorlesen</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  className={`senior-tactile min-h-[72px] rounded-2xl px-5 py-4 flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.accentButton}`}
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-7 h-7 shrink-0" />
                      <span>Link kopiert</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-7 h-7 shrink-0" />
                      <span>Helfer-Link kopieren</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {role === 'senior' && status === 'approval_needed' && (
            <div className={`rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center gap-6 ${tokens.surface}`}>
              <h2 className="text-3xl sm:text-4xl font-extrabold">
                {pendingHelperName} möchte Ihnen helfen
              </h2>
              <p className={`${textScale.body} ${tokens.textSecondary} max-w-xl`}>
                Wenn Sie annehmen, kann {pendingHelperName} Ihren Milo Help.me-Bildschirm live sehen und Ihnen Stellen zum Antippen zeigen.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
                <button
                  type="button"
                  onClick={() => {
                    onApproveHelper(true);
                    onPlayFeedback(`Hilfe von ${pendingHelperName} angenommen`);
                  }}
                  className="senior-tactile min-h-[88px] rounded-2xl px-6 py-5 bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] text-2xl sm:text-3xl font-extrabold cursor-pointer"
                >
                  Ja, Hilfe annehmen
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onApproveHelper(false);
                    onPlayFeedback('Anfrage abgelehnt');
                  }}
                  className={`senior-tactile min-h-[88px] rounded-2xl px-6 py-5 text-2xl sm:text-3xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                >
                  Ablehnen
                </button>
              </div>
            </div>
          )}

          {role === 'senior' && status === 'connected' && (
            <div className={`rounded-3xl p-6 sm:p-8 flex flex-col gap-6 ${tokens.surface}`}>
              <div>
                <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                  Verbunden mit {helperName}
                </h2>
                <p className={`${textScale.body} ${tokens.textSecondary} mt-1`}>
                  {helperName} sieht Ihren Milo Help.me-Bildschirm jetzt live und kann Ihnen Zeigepunkte senden.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    const next = !allowControl;
                    onSetAllowControl(next);
                    onPlayFeedback(
                      next
                        ? `${helperName} darf jetzt Einstellungen ändern`
                        : `${helperName} darf nur noch zuschauen und zeigen`
                    );
                  }}
                  className={`senior-tactile min-h-[84px] rounded-2xl px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer ${
                    allowControl ? tokens.accentButton : tokens.secondaryButton
                  }`}
                >
                  <div>
                    <div className="text-xl font-extrabold">
                      Darf mithelfen & einstellen
                    </div>
                    <div className="text-base opacity-85">
                      {allowControl
                        ? 'Freigegeben: Helfer kann Schrift, Tasten & Kontakte anpassen'
                        : 'Nur Zuschauen: Helfer kann nur zeigen & Tipps geben'}
                    </div>
                  </div>
                  <span className="text-xl font-extrabold whitespace-nowrap">
                    {allowControl ? 'Ein' : 'Aus'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (screenVideoActive) {
                      onStopScreenVideoShare();
                    } else {
                      onStartScreenVideoShare();
                    }
                  }}
                  className={`senior-tactile min-h-[84px] rounded-2xl px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer ${tokens.secondaryButton}`}
                >
                  <div className="flex items-center gap-3">
                    {screenVideoActive ? (
                      <MonitorOff className="w-7 h-7 shrink-0" />
                    ) : (
                      <Monitor className="w-7 h-7 shrink-0" />
                    )}
                    <div>
                      <div className="text-xl font-extrabold">
                        {screenVideoActive
                          ? 'Video-Freigabe stoppen'
                          : 'Geräte-Bildschirm als Video teilen'}
                      </div>
                      <div className="text-base opacity-85">
                        Zusätzlich zur Live-App-Spiegelung
                      </div>
                    </div>
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={onReturnHomeWithSession}
                className="senior-tactile w-full min-h-[84px] rounded-2xl px-6 py-5 bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] text-2xl font-extrabold cursor-pointer"
              >
                Zum Startbildschirm wechseln (Fernhilfe bleibt aktiv)
              </button>
            </div>
          )}
        </div>
      )}

      {/* ==================== HELPER VIEW ==================== */}
      {modeTab === 'helper' && (
        <div className="flex flex-col gap-6">
          {status === 'idle' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCode.replace(/\s+/g, '').length === 6) {
                  onJoinAsHelper(joinCode, myHelperName);
                }
              }}
              className={`rounded-3xl p-6 sm:p-8 flex flex-col gap-5 w-full ${tokens.surface}`}
            >
              <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                Mit dem Senioren-Gerät verbinden
              </h2>
              <p className={`${textScale.body} ${tokens.textSecondary}`}>
                Geben Sie Ihren Namen und den 6-stelligen Hilfe-Code vom Senioren-Gerät ein.
              </p>

              <label className="flex flex-col gap-2">
                <span className={`text-lg font-bold ${tokens.textSecondary}`}>
                  Ihr Name (wird dem Senior angezeigt)
                </span>
                <input
                  type="text"
                  value={myHelperName}
                  onChange={(e) => setMyHelperName(e.target.value)}
                  placeholder="z. B. Anna oder Markus"
                  className={`min-h-[60px] rounded-2xl px-5 py-3 text-xl ${tokens.inputBg}`}
                />
              </label>

              <label className="flex flex-col gap-2">
                <span className={`text-lg font-bold ${tokens.textSecondary}`}>
                  6-stelliger Hilfe-Code
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={7}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.replace(/[^\d\s]/g, ''))}
                  placeholder="z. B. 482 915"
                  className={`min-h-[68px] rounded-2xl px-5 py-3 text-3xl font-extrabold tabular-nums tracking-widest ${tokens.inputBg}`}
                />
              </label>

              <button
                type="submit"
                disabled={joinCode.replace(/\s+/g, '').length !== 6}
                className={`senior-tactile min-h-[76px] rounded-2xl px-6 py-4 text-2xl font-extrabold cursor-pointer ${
                  joinCode.replace(/\s+/g, '').length === 6
                    ? 'bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8]'
                    : 'bg-slate-300 text-slate-600 border-2 border-slate-300 cursor-not-allowed dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700'
                }`}
              >
                Verbindung anfragen
              </button>
            </form>
          )}

          {role === 'helper' && status === 'waiting_for_approval' && (
            <div className={`rounded-3xl p-8 text-center flex flex-col items-center gap-4 ${tokens.surface}`}>
              <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                Warte auf Bestätigung…
              </h2>
              <p className={`${textScale.body} ${tokens.textSecondary} max-w-xl`}>
                Bitte bitten Sie den Senior, jetzt auf seinem Bildschirm auf „Ja, Hilfe annehmen“ zu tippen.
              </p>
            </div>
          )}

          {role === 'helper' && status === 'connected' && remoteSnapshot && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left 7 Cols: Live Mirrored Screen + Click-to-Point */}
              <section className={`lg:col-span-7 rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                      Live-Bildschirm des Seniors
                    </h2>
                    <p className={`text-base ${tokens.textSecondary}`}>
                      Aktuelle Seite: {SCREEN_LABELS[remoteSnapshot.screen]} · Klicken Sie ins Bild, um „{pointerLabel}“ zu zeigen
                    </p>
                  </div>
                  <span className={`text-base font-bold ${tokens.textSecondary}`}>
                    {allowControl ? 'Fernsteuerung: Freigegeben' : 'Modus: Nur Zeigen'}
                  </span>
                </div>

                {/* Clickable Screen Mirror Canvas */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={handleMirroredClick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSendPointer(50, 50, pointerLabel || 'Hier tippen');
                    }
                  }}
                  aria-label="Live-Ansicht des Senioren-Bildschirms. Klicken Sie, um einen Zeigepunkt zu setzen."
                  className={`relative rounded-2xl overflow-hidden border-2 cursor-crosshair select-none min-h-[380px] ${
                    remoteSnapshot.settings.theme === 'contrast'
                      ? 'bg-black text-white border-[#FFE600]'
                      : remoteSnapshot.settings.theme === 'dark'
                        ? 'bg-[#0B1120] text-slate-50 border-slate-600'
                        : 'bg-[#F8F7F4] text-[#43535A] border-[#C9C3B8]'
                  }`}
                >
                  {remoteVideoStream ? (
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full min-h-[380px] object-contain bg-black"
                    />
                  ) : (
                    <div className="p-5 flex flex-col gap-4">
                      {/* Mirrored Mini Header */}
                      <div className="flex items-center justify-between border-b border-current/15 pb-3">
                        <span className="font-display text-xl font-extrabold">
                          Milo Help.me · {SCREEN_LABELS[remoteSnapshot.screen]}
                        </span>
                        <span className="text-sm font-bold opacity-80">
                          {remoteSnapshot.settings.displayMode === 'text_only'
                            ? 'Nur Text'
                            : remoteSnapshot.settings.displayMode === 'photo_focus'
                              ? 'Große Bilder'
                              : 'Bilder & Text'}{' '}
                          · {remoteSnapshot.settings.tileCount} Tasten
                        </span>
                      </div>

                      {/* Mirrored Screen Content Preview */}
                      {remoteSnapshot.screen === 'home' ? (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                          <div className="sm:col-span-7 grid grid-cols-2 gap-3">
                            {[
                              { label: 'Anrufen', sub: `${remoteSnapshot.contacts.length} Kontakte`, color: 'bg-[#8D72CE]' },
                              { label: 'Nachrichten', sub: `${remoteSnapshot.unreadMessages} neu`, color: 'bg-[#43535A]' },
                              { label: 'Fotos', sub: `${remoteSnapshot.photosCount} Bilder`, color: 'bg-[#F4B070] text-[#43535A]' },
                              { label: 'Gesundheit', sub: `${remoteSnapshot.wellnessProgress.completedExerciseIds.length} Übungen`, color: 'bg-[#5A7B6F]' },
                              { label: 'Kamera', sub: 'Foto machen', color: 'bg-[#7356B8]' },
                              { label: 'Taschenlampe', sub: 'Helles Licht', color: 'bg-[#36444A]' },
                            ]
                              .slice(0, remoteSnapshot.settings.tileCount)
                              .map((tile) => (
                                <div
                                  key={tile.label}
                                  className={`rounded-2xl p-4 text-white border-2 ${
                                    remoteSnapshot.settings.theme === 'contrast'
                                      ? 'bg-[#111111] border-[#FFE600]'
                                      : `${tile.color} border-black/15`
                                  }`}
                                >
                                  <div className="text-lg font-extrabold">{tile.label}</div>
                                  <div className="text-sm opacity-90">{tile.sub}</div>
                                </div>
                              ))}
                          </div>
                          <div className="sm:col-span-5 flex flex-col gap-2.5">
                            {remoteSnapshot.contacts.slice(0, 3).map((contact) => (
                              <div
                                key={contact.id}
                                className={`rounded-xl p-2.5 flex items-center gap-3 border ${
                                  remoteSnapshot.settings.theme === 'contrast'
                                    ? 'bg-[#161616] border-[#FFE600]'
                                    : 'bg-white/90 text-slate-900 border-slate-300 dark:bg-slate-800 dark:text-white dark:border-slate-600'
                                }`}
                              >
                                {remoteSnapshot.settings.displayMode !== 'text_only' && (
                                  <ResilientImage
                                    src={contact.photoUrl}
                                    alt={contact.name}
                                    fallbackLabel={contact.initials}
                                    fallbackColor={contact.accentColor}
                                    className="w-11 h-11 rounded-lg object-cover shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="font-extrabold truncate">{contact.name}</div>
                                  <div className="text-xs opacity-75">{contact.relation}</div>
                                </div>
                              </div>
                            ))}
                            <div className="rounded-xl p-3 bg-[#B91C1C] text-white font-extrabold text-center">
                              Notruf 112
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl p-6 border border-current/20 flex flex-col gap-3">
                          <div className="text-2xl font-extrabold">
                            Geöffnete Ansicht: {SCREEN_LABELS[remoteSnapshot.screen]}
                          </div>
                          <p className="text-base opacity-85">
                            Schriftgröße: {remoteSnapshot.settings.fontScale === 'extra' ? 'Sehr groß' : 'Groß'} · Vorlesen:{' '}
                            {remoteSnapshot.settings.speakAloud ? 'Ein' : 'Aus'} · Wasser:{' '}
                            {remoteSnapshot.wellnessProgress.waterGlasses} von 6 Gläsern
                          </p>
                          <p className="text-base opacity-85">
                            Gespeicherte Kontakte: {remoteSnapshot.contacts.map((c) => c.name).join(', ')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Active Pointer Echo */}
                  {activePointer && (
                    <div
                      style={{
                        left: `${activePointer.xPercent}%`,
                        top: `${activePointer.yPercent}%`,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center"
                    >
                      <div className="w-16 h-16 rounded-full border-4 border-[#FFE600] bg-[#FFE600]/30 shadow-lg flex items-center justify-center">
                        <MousePointerClick className="w-8 h-8 text-black" strokeWidth={2.6} />
                      </div>
                      <span className="mt-1 px-3 py-1 rounded-xl bg-black text-[#FFE600] text-sm font-extrabold whitespace-nowrap border border-[#FFE600]">
                        {activePointer.label}
                      </span>
                    </div>
                  )}
                </div>

                {/* Pointer Label Selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-base font-bold ${tokens.textSecondary}`}>
                    Text am Zeigepunkt:
                  </span>
                  {['Hier tippen', 'Schau hier', 'Hier zurück'].map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setPointerLabel(lbl)}
                      className={`senior-tactile min-h-[44px] px-4 py-2 rounded-xl text-base font-bold cursor-pointer whitespace-nowrap ${
                        pointerLabel === lbl ? tokens.accentButton : tokens.secondaryButton
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </section>

              {/* Right 5 Cols: Guidance Hints & Remote Settings */}
              <aside className="lg:col-span-5 flex flex-col gap-5">
                {/* Send Spoken + Visual Guidance Hints */}
                <div className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
                  <h3 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                    Hinweis auf den Bildschirm senden
                  </h3>

                  <div className="grid grid-cols-1 gap-2.5">
                    {QUICK_HINTS.map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        onClick={() => onSendHint(hint)}
                        className={`senior-tactile min-h-[52px] rounded-xl px-4 py-3 text-left text-base font-bold cursor-pointer ${tokens.secondaryButton}`}
                      >
                        {hint}
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!hintDraft.trim()) return;
                      onSendHint(hintDraft);
                      setHintDraft('');
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={hintDraft}
                      onChange={(e) => setHintDraft(e.target.value)}
                      placeholder="Eigenen Hinweis schreiben…"
                      className={`flex-1 min-h-[52px] rounded-xl px-4 py-2 text-base ${tokens.inputBg}`}
                    />
                    <button
                      type="submit"
                      disabled={!hintDraft.trim()}
                      className={`senior-tactile min-h-[52px] px-4 rounded-xl flex items-center justify-center cursor-pointer ${tokens.accentButton}`}
                      aria-label="Hinweis senden"
                    >
                      <Send className="w-5 h-5" />
                    </button>
                  </form>

                  {latestHint && (
                    <p className={`text-sm font-bold ${tokens.textSecondary}`}>
                      Zuletzt gesendet: „{latestHint.text}“
                    </p>
                  )}
                </div>

                {/* Remote Configuration Panel */}
                <div className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-4 ${tokens.surface}`}>
                  <h3 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
                    Einstellungen fernsteuern
                  </h3>

                  {!allowControl ? (
                    <p className={`text-base ${tokens.textSecondary}`}>
                      Aktuell ist nur Zuschauen & Zeigen aktiv. Der Senior kann oben in der blauen Leiste „Darf einstellen: Ein“ antippen, damit Sie Einstellungen direkt für ihn ändern können.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {/* Navigate Senior Screen */}
                      <div>
                        <div className={`text-sm font-bold mb-2 ${tokens.textSecondary}`}>
                          Seite beim Senior öffnen
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {(['home', 'phone', 'messages', 'photos', 'wellness', 'settings'] as ScreenId[]).map(
                            (targetScreen) => (
                              <button
                                key={targetScreen}
                                type="button"
                                onClick={() =>
                                  onSendControlAction({ type: 'navigate', screen: targetScreen })
                                }
                                className={`senior-tactile min-h-[46px] rounded-xl px-3 py-2 text-base font-bold cursor-pointer ${
                                  remoteSnapshot.screen === targetScreen
                                    ? tokens.accentButton
                                    : tokens.secondaryButton
                                }`}
                              >
                                {SCREEN_LABELS[targetScreen]}
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      {/* Display Mode */}
                      <div>
                        <div className={`text-sm font-bold mb-2 ${tokens.textSecondary}`}>
                          Tasten-Ansicht
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {(
                            [
                              ['photo_text', 'Bilder & Text'],
                              ['text_only', 'Nur Text'],
                              ['photo_focus', 'Große Bilder'],
                            ] as [TileDisplayMode, string][]
                          ).map(([val, lbl]) => (
                            <button
                              key={val}
                              type="button"
                              onClick={() =>
                                onSendControlAction({
                                  type: 'update_settings',
                                  partial: { displayMode: val },
                                })
                              }
                              className={`senior-tactile min-h-[46px] rounded-xl px-2 py-2 text-sm font-extrabold cursor-pointer ${
                                remoteSnapshot.settings.displayMode === val
                                  ? tokens.accentButton
                                  : tokens.secondaryButton
                              }`}
                            >
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Theme & Font Scale & Tile Count */}
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            ['light', 'Hell'],
                            ['contrast', 'Kontrast'],
                            ['dark', 'Dunkel'],
                          ] as [ThemeMode, string][]
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              onSendControlAction({
                                type: 'update_settings',
                                partial: { theme: val },
                              })
                            }
                            className={`senior-tactile min-h-[46px] rounded-xl px-2 py-2 text-sm font-extrabold cursor-pointer ${
                              remoteSnapshot.settings.theme === val
                                ? tokens.accentButton
                                : tokens.secondaryButton
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {(['large', 'extra'] as FontScale[]).map((scale) => (
                          <button
                            key={scale}
                            type="button"
                            onClick={() =>
                              onSendControlAction({
                                type: 'update_settings',
                                partial: { fontScale: scale },
                              })
                            }
                            className={`senior-tactile min-h-[46px] rounded-xl px-3 py-2 text-sm font-extrabold cursor-pointer ${
                              remoteSnapshot.settings.fontScale === scale
                                ? tokens.accentButton
                                : tokens.secondaryButton
                            }`}
                          >
                            {scale === 'extra' ? 'Schrift: Sehr groß' : 'Schrift: Groß'}
                          </button>
                        ))}
                        {([4, 6] as HomeTileCount[]).map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() =>
                              onSendControlAction({
                                type: 'update_settings',
                                partial: { tileCount: count },
                              })
                            }
                            className={`senior-tactile min-h-[46px] rounded-xl px-3 py-2 text-sm font-extrabold cursor-pointer ${
                              remoteSnapshot.settings.tileCount === count
                                ? tokens.accentButton
                                : tokens.secondaryButton
                            }`}
                          >
                            {count} Start-Tasten
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          onSendControlAction({
                            type: 'update_settings',
                            partial: { speakAloud: !remoteSnapshot.settings.speakAloud },
                          })
                        }
                        className={`senior-tactile min-h-[48px] rounded-xl px-4 py-2 flex items-center justify-between text-base font-extrabold cursor-pointer ${
                          remoteSnapshot.settings.speakAloud
                            ? tokens.accentButton
                            : tokens.secondaryButton
                        }`}
                      >
                        <span>Tasten vorlesen</span>
                        <span>{remoteSnapshot.settings.speakAloud ? 'Ein' : 'Aus'}</span>
                      </button>

                      {/* Remote Find-My-Phone Ringer */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onSendControlAction({ type: 'find_phone_ring', enabled: true })
                          }
                          className="senior-tactile min-h-[50px] rounded-xl px-3 py-2 bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A] text-sm sm:text-base font-extrabold cursor-pointer"
                        >
                          Handy klingeln lassen
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSendControlAction({ type: 'find_phone_ring', enabled: false })
                          }
                          className={`senior-tactile min-h-[50px] rounded-xl px-3 py-2 text-sm sm:text-base font-extrabold cursor-pointer ${tokens.secondaryButton}`}
                        >
                          Klingeln stoppen
                        </button>
                      </div>

                      {/* Remote Add Contact */}
                      <form onSubmit={handleAddRemoteContact} className="flex flex-col gap-2 pt-2 border-t border-current/15">
                        <span className={`text-sm font-bold ${tokens.textSecondary}`}>
                          Kontakt für den Senior hinzufügen
                        </span>
                        <input
                          type="text"
                          value={newContactName}
                          onChange={(e) => setNewContactName(e.target.value)}
                          placeholder="Name (z. B. Apotheke)"
                          className={`min-h-[46px] rounded-xl px-3 py-2 text-base ${tokens.inputBg}`}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newContactRelation}
                            onChange={(e) => setNewContactRelation(e.target.value)}
                            placeholder="Rolle"
                            className={`min-h-[46px] rounded-xl px-3 py-2 text-base ${tokens.inputBg}`}
                          />
                          <input
                            type="tel"
                            value={newContactPhone}
                            onChange={(e) => setNewContactPhone(e.target.value)}
                            placeholder="Nummer"
                            className={`min-h-[46px] rounded-xl px-3 py-2 text-base tabular-nums ${tokens.inputBg}`}
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={!newContactName.trim() || !newContactPhone.trim()}
                          className="senior-tactile min-h-[48px] rounded-xl px-4 py-2 bg-[#146C43] hover:bg-[#0F5132] text-white font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-5 h-5" />
                          <span>Kontakt anlegen</span>
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
