import { useEffect, useState } from 'react';
import { Delete, X } from 'lucide-react';
import { ASSET_IMAGES } from '../data/initialData';
import { LauncherSettings } from '../types/launcher';
import { getThemeTokens } from '../utils/themeClasses';

interface SettingsPinModalProps {
  settings: LauncherSettings;
  expectedPin: string;
  onUnlock: () => void;
  onCancel: () => void;
  onPlayFeedback: (spoken?: string) => void;
}

export function SettingsPinModal({
  settings,
  expectedPin,
  onUnlock,
  onCancel,
  onPlayFeedback,
}: SettingsPinModalProps) {
  const tokens = getThemeTokens(settings.theme);
  const [digits, setDigits] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const handleDigit = (d: string) => {
    if (digits.length >= 4) return;
    setErrorMessage('');
    const next = digits + d;
    setDigits(next);
    onPlayFeedback();

    if (next.length === 4) {
      if (next === expectedPin) {
        onUnlock();
      } else {
        setErrorMessage('Falsche PIN – bitte erneut versuchen.');
        onPlayFeedback('Falsche PIN');
        window.setTimeout(() => {
          setDigits('');
        }, 550);
      }
    }
  };

  const handleBackspace = () => {
    setErrorMessage('');
    setDigits((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setErrorMessage('');
    setDigits('');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      } else if (e.key === 'Backspace') {
        handleBackspace();
      } else if (/^\d$/.test(e.key)) {
        handleDigit(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Angehörigen-PIN eingeben"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        className={`w-full max-w-md rounded-3xl p-6 sm:p-8 flex flex-col items-center gap-5 shadow-2xl ${tokens.surface}`}
      >
        <div className="w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={ASSET_IMAGES.logo}
              alt="Milo Help.me Logo"
              className="h-12 w-auto object-contain shrink-0"
            />
            <div>
              <h2 className={`text-2xl font-extrabold leading-tight ${tokens.textPrimary}`}>
                Angehörigen-PIN
              </h2>
              <p className={`text-sm font-bold ${tokens.textSecondary}`}>
                4-stelligen Code eingeben
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Schließen"
            className={`senior-tactile w-12 h-12 rounded-2xl flex items-center justify-center cursor-pointer ${tokens.secondaryButton}`}
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* 4 PIN Indicators */}
        <div className="flex items-center justify-center gap-4 py-2" aria-live="polite">
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-14 h-16 rounded-2xl border-2 flex items-center justify-center transition-colors ${
                  errorMessage
                    ? 'border-[#B91C1C] bg-[#B91C1C]/10'
                    : filled
                      ? tokens.isContrast
                        ? 'border-[#FFE600] bg-[#FFE600]'
                        : 'border-[#7356B8] bg-[#8D72CE]'
                      : `${tokens.surfaceSubtle}`
                }`}
              >
                {filled && (
                  <span
                    className={`w-4 h-4 rounded-full ${
                      tokens.isContrast ? 'bg-black' : 'bg-white'
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {errorMessage ? (
          <p role="alert" className="text-base font-extrabold text-[#B91C1C] dark:text-red-400 text-center">
            {errorMessage}
          </p>
        ) : (
          <p className={`text-sm font-bold text-center ${tokens.textSecondary}`}>
            Standard-PIN: 1234 (in den Einstellungen änderbar)
          </p>
        )}

        {/* Giant Tactile Numeric Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full">
          {keys.map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              className={`senior-tactile min-h-[68px] rounded-2xl text-3xl font-extrabold tabular-nums cursor-pointer ${tokens.secondaryButton}`}
            >
              {digit}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            className={`senior-tactile min-h-[68px] rounded-2xl text-base font-extrabold cursor-pointer ${tokens.surfaceSubtle}`}
          >
            Leeren
          </button>

          <button
            type="button"
            onClick={() => handleDigit('0')}
            className={`senior-tactile min-h-[68px] rounded-2xl text-3xl font-extrabold tabular-nums cursor-pointer ${tokens.secondaryButton}`}
          >
            0
          </button>

          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Letzte Ziffer löschen"
            className={`senior-tactile min-h-[68px] rounded-2xl flex items-center justify-center cursor-pointer ${tokens.surfaceSubtle}`}
          >
            <Delete className="w-7 h-7" />
          </button>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className={`senior-tactile w-full min-h-[58px] rounded-2xl text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
        >
          Abbrechen
        </button>
      </div>
    </div>
  );
}
