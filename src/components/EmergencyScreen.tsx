import { useEffect, useRef, useState } from 'react';
import { MapPin, MessageSquare, Phone, ShieldAlert } from 'lucide-react';
import { Contact, EmergencyPass, LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { buildLocationSmsHref, DeviceLocation } from '../utils/nativeDevice';
import { ResilientImage } from './ResilientImage';

interface EmergencyScreenProps {
  settings: LauncherSettings;
  emergencyPass: EmergencyPass;
  primaryContact?: Contact;
  currentLocation?: DeviceLocation | null;
  onRefreshLocation?: () => Promise<void>;
  onCallEmergency112: () => void;
  onCallContact: (contact: Contact) => void;
  onPlayFeedback: (spoken?: string) => void;
}

export function EmergencyScreen({
  settings,
  emergencyPass,
  primaryContact,
  currentLocation,
  onRefreshLocation,
  onCallEmergency112,
  onCallContact,
  onPlayFeedback,
}: EmergencyScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const [holdProgress, setHoldProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const intervalRef = useRef<number | null>(null);

  const stopHold = () => {
    setHolding(false);
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setHoldProgress(0);
  };

  const startHold = () => {
    if (holding) return;
    setHolding(true);
    onPlayFeedback('Bitte weiter gedrückt halten für Notruf 112');
    const startedAt = Date.now();
    const durationMs = 1800;

    intervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setHoldProgress(pct);
      if (pct >= 100) {
        stopHold();
        onCallEmergency112();
      }
    }, 50);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
      }
    };
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Safe Emergency Call Actions */}
      <div className="lg:col-span-7 flex flex-col gap-5">
        <div className="rounded-3xl bg-[#B91C1C] text-white border-2 border-[#7F1D1D] p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-10 h-10 text-white" strokeWidth={2.4} />
            </div>
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold">
                Notruf 112
              </h1>
              <p className="text-lg sm:text-xl text-white/95 mt-1">
                Zum Schutz vor Versehen: Taste 2 Sekunden gedrückt halten.
              </p>
            </div>
          </div>

          <button
            type="button"
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                startHold();
              }
            }}
            onKeyUp={stopHold}
            className="senior-tactile relative overflow-hidden w-full min-h-[104px] rounded-2xl bg-white text-[#991B1B] border-4 border-white px-6 py-5 flex items-center justify-center gap-4 text-2xl sm:text-3xl font-extrabold cursor-pointer select-none"
          >
            <div
              className="absolute inset-y-0 left-0 bg-amber-300/60 transition-[width] duration-75"
              style={{ width: `${holdProgress}%` }}
              aria-hidden="true"
            />
            <Phone className="relative z-10 w-9 h-9 shrink-0" strokeWidth={2.8} />
            <span className="relative z-10">
              {holding
                ? `Wird gewählt… ${holdProgress}%`
                : '112 gedrückt halten'}
            </span>
          </button>
        </div>

        {primaryContact && (
          <button
            type="button"
            onClick={() => onCallContact(primaryContact)}
            className={`senior-tactile rounded-3xl p-5 sm:p-6 flex items-center gap-5 text-left cursor-pointer ${tokens.surface} ${tokens.surfaceHover}`}
          >
            <ResilientImage
              src={primaryContact.photoUrl}
              alt={primaryContact.name}
              fallbackLabel={primaryContact.initials}
              fallbackColor={primaryContact.accentColor}
              className="w-24 h-24 rounded-2xl object-cover shrink-0 border-2 border-slate-300"
            />
            <div className="min-w-0 flex-1">
              <div className={`text-lg font-bold ${tokens.textSecondary}`}>
                Wichtigste Bezugsperson
              </div>
              <div className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
                {primaryContact.name} ({primaryContact.relation})
              </div>
              <div
                className={`mt-2 inline-flex items-center gap-2 font-extrabold text-xl ${
                  tokens.isContrast
                    ? 'text-[#FFE600]'
                    : 'text-[#146C43] dark:text-emerald-400'
                }`}
              >
                <Phone className="w-6 h-6 shrink-0" />
                <span>Direkt anrufen · {primaryContact.phone}</span>
              </div>
            </div>
          </button>
        )}

        {/* Current GPS Location Share Card in Emergency Screen */}
        <div className={`rounded-3xl p-5 sm:p-6 flex flex-col gap-3 ${tokens.surface}`}>
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#8D72CE] text-white flex items-center justify-center shrink-0">
              <MapPin className="w-7 h-7" />
            </div>
            <div className="min-w-0 flex-1">
              <div className={`text-base font-bold ${tokens.textSecondary}`}>
                Aktueller GPS-Standort
              </div>
              <div className={`text-xl font-extrabold leading-snug ${tokens.textPrimary}`}>
                {currentLocation?.formattedAddress || 'Noch nicht ermittelt'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentLocation ? (
              <button
                type="button"
                onClick={() => {
                  const first = emergencyPass.fullName.split(' ')[0] || 'Ich';
                  const href = buildLocationSmsHref(primaryContact?.phone || '', currentLocation, first);
                  onPlayFeedback(
                    primaryContact
                      ? `Notfall-SMS mit GPS-Standort an ${primaryContact.name} wird geöffnet`
                      : 'SMS mit aktuellem GPS-Standort wird geöffnet'
                  );
                  window.location.href = href;
                }}
                className="senior-tactile w-full min-h-[58px] px-4 py-3 rounded-2xl bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132] text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-5 h-5 shrink-0" />
                <span>Standort per SMS senden</span>
              </button>
            ) : null}

            {onRefreshLocation && (
              <button
                type="button"
                onClick={() => {
                  onPlayFeedback('Standort wird über GPS ermittelt');
                  void onRefreshLocation();
                }}
                className={`senior-tactile w-full min-h-[58px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${
                  currentLocation ? tokens.secondaryButton : `${tokens.accentButton} sm:col-span-2`
                }`}
              >
                <MapPin className="w-5 h-5 shrink-0" />
                <span>{currentLocation ? 'GPS aktualisieren' : 'GPS-Standort ermitteln'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right: Medical Emergency Pass */}
      <section
        aria-label="Notfallpass"
        className={`lg:col-span-5 rounded-3xl p-6 sm:p-7 flex flex-col gap-4 ${tokens.surface}`}
      >
        <h2 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
          Mein Notfallpass
        </h2>
        <p className={`text-base ${tokens.textSecondary}`}>
          Wichtige Angaben für Rettungskräfte und Ärzte:
        </p>

        <dl className={`divide-y ${tokens.divider} mt-1`}>
          <div className="py-3">
            <dt className={`text-base font-bold ${tokens.textSecondary}`}>Name</dt>
            <dd className={`${textScale.body} font-bold ${tokens.textPrimary}`}>
              {emergencyPass.fullName} (geb. {emergencyPass.birthYear})
            </dd>
          </div>
          <div className="py-3">
            <dt className={`text-base font-bold ${tokens.textSecondary}`}>Blutgruppe</dt>
            <dd className={`${textScale.body} font-bold ${tokens.textPrimary}`}>
              {emergencyPass.bloodType}
            </dd>
          </div>
          <div className="py-3">
            <dt className={`text-base font-bold ${tokens.textSecondary}`}>Allergien</dt>
            <dd className={`${textScale.body} font-bold ${tokens.textPrimary}`}>
              {emergencyPass.allergies || 'Keine bekannt'}
            </dd>
          </div>
          <div className="py-3">
            <dt className={`text-base font-bold ${tokens.textSecondary}`}>Medikamente</dt>
            <dd className={`${textScale.body} font-bold ${tokens.textPrimary}`}>
              {emergencyPass.medications || 'Keine angegeben'}
            </dd>
          </div>
          <div className="py-3">
            <dt className={`text-base font-bold ${tokens.textSecondary}`}>Wohnadresse</dt>
            <dd className={`${textScale.body} font-bold ${tokens.textPrimary}`}>
              {emergencyPass.address}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
