import { useEffect, useState } from 'react';
import { Flashlight, Sun } from 'lucide-react';
import { LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { setHardwareTorch } from '../utils/nativeDevice';

interface FlashlightScreenProps {
  settings: LauncherSettings;
  onPlayFeedback: (spoken?: string) => void;
}

export function FlashlightScreen({
  settings,
  onPlayFeedback,
}: FlashlightScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const [lampOn, setLampOn] = useState(true);
  const [hardwareTorchActive, setHardwareTorchActive] = useState(false);

  useEffect(() => {
    let active = true;
    void setHardwareTorch(lampOn).then((res) => {
      if (active) {
        setHardwareTorchActive(res.supported && res.torchOn);
      }
    });
    return () => {
      active = false;
    };
  }, [lampOn]);

  // Always turn off physical camera LED when leaving the flashlight screen
  useEffect(() => {
    return () => {
      void setHardwareTorch(false);
    };
  }, []);

  const toggleLamp = () => {
    const next = !lampOn;
    setLampOn(next);
    onPlayFeedback(next ? 'Taschenlampe eingeschaltet' : 'Taschenlampe ausgeschaltet');
  };

  if (lampOn) {
    return (
      <div className="rounded-3xl bg-[#FFFDF2] text-slate-950 border-4 border-amber-400 p-8 sm:p-12 min-h-[480px] flex flex-col items-center justify-between text-center gap-8 shadow-sm">
        <div className="flex flex-col items-center gap-4 mt-4">
          <div className="w-24 h-24 rounded-full bg-amber-200 flex items-center justify-center border-2 border-amber-500">
            <Sun className="w-14 h-14 text-amber-800" strokeWidth={2.4} />
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-950">
            Licht ist AN
          </h1>
          <p className="text-xl sm:text-2xl text-slate-800 max-w-lg">
            {hardwareTorchActive
              ? 'Die echte Kamera-LED auf der Rückseite und der Bildschirm leuchten jetzt hell.'
              : 'Der Bildschirm leuchtet jetzt besonders hell als Taschenlampe.'}
          </p>
        </div>

        <button
          type="button"
          onClick={toggleLamp}
          className="senior-tactile w-full min-h-[96px] rounded-3xl px-8 py-5 bg-slate-950 hover:bg-slate-800 text-white border-2 border-slate-950 text-3xl font-extrabold cursor-pointer"
        >
          Licht ausschalten
        </button>
      </div>
    );
  }

  return (
    <div
      className={`rounded-3xl p-8 sm:p-12 min-h-[440px] flex flex-col items-center justify-between text-center gap-8 ${tokens.surface}`}
    >
      <div className="flex flex-col items-center gap-4 mt-4">
        <div className={`w-24 h-24 rounded-3xl flex items-center justify-center ${tokens.surfaceSubtle}`}>
          <Flashlight className="w-12 h-12" strokeWidth={2.2} />
        </div>
        <h1 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
          Taschenlampe ist AUS
        </h1>
        <p className={`${textScale.body} ${tokens.textSecondary} max-w-lg`}>
          Tippen Sie auf die große Taste, um die Kamera-LED und das helle Bildschirm-Licht einzuschalten.
        </p>
      </div>

      <button
        type="button"
        onClick={toggleLamp}
        className="senior-tactile w-full min-h-[96px] rounded-3xl px-8 py-5 bg-amber-400 hover:bg-amber-300 text-slate-950 border-2 border-amber-600 text-3xl font-extrabold cursor-pointer"
      >
        Licht einschalten
      </button>
    </div>
  );
}
