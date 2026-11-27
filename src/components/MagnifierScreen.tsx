import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Contrast,
  Flashlight,
  Pause,
  Play,
  RefreshCw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { setHardwareTorch } from '../utils/nativeDevice';

interface MagnifierScreenProps {
  settings: LauncherSettings;
  onPlayFeedback: (spoken?: string) => void;
}

const ZOOM_LEVELS = [1, 2, 4, 6] as const;

export function MagnifierScreen({ settings, onPlayFeedback }: MagnifierScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [zoom, setZoom] = useState<number>(2);
  const [torchOn, setTorchOn] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [frozenImage, setFrozenImage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError('');
    setCameraReady(false);
    stopCamera();
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Die Kamera wird auf diesem Gerät leider nicht unterstützt.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch {
      setCameraError(
        'Kamera konnte nicht gestartet werden. Bitte prüfen Sie die Kamera-Berechtigung in Android.'
      );
    }
  }, [stopCamera]);

  useEffect(() => {
    void startCamera();
    return () => {
      stopCamera();
      void setHardwareTorch(false);
    };
  }, [startCamera, stopCamera]);

  // Try applying hardware zoom when supported by camera track
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || typeof track.getCapabilities !== 'function') return;
    try {
      const caps = track.getCapabilities() as MediaTrackCapabilities & {
        zoom?: { min: number; max: number };
      };
      if (caps.zoom) {
        const clamped = Math.max(caps.zoom.min, Math.min(caps.zoom.max, zoom));
        void track.applyConstraints({
          advanced: [{ zoom: clamped } as MediaTrackConstraintSet],
        });
      }
    } catch {
      // CSS transform fallback handles zoom cleanly
    }
  }, [zoom, cameraReady]);

  const handleToggleTorch = async () => {
    const next = !torchOn;
    const res = await setHardwareTorch(next);
    if (res.supported) {
      setTorchOn(res.torchOn);
      onPlayFeedback(res.torchOn ? 'Lupen-Licht eingeschaltet' : 'Lupen-Licht ausgeschaltet');
    } else {
      setTorchOn(next);
      onPlayFeedback(
        next ? 'Helles Lupen-Licht eingeschaltet' : 'Lupen-Licht ausgeschaltet'
      );
    }
  };

  const handleToggleFreeze = () => {
    if (frozenImage) {
      setFrozenImage(null);
      onPlayFeedback('Live-Bild wieder aktiv');
      return;
    }
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setFrozenImage(canvas.toDataURL('image/jpeg', 0.92));
    onPlayFeedback('Bild eingefroren – Sie können jetzt in Ruhe lesen');
  };

  const handleStepZoom = (delta: number) => {
    const idx = ZOOM_LEVELS.indexOf(zoom as (typeof ZOOM_LEVELS)[number]);
    const nextIdx = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, (idx === -1 ? 1 : idx) + delta));
    const nextZoom = ZOOM_LEVELS[nextIdx];
    setZoom(nextZoom);
    onPlayFeedback(`Vergrößerung ${nextZoom}-fach`);
  };

  const filterStyle = highContrast ? 'grayscale(100%) contrast(210%) brightness(112%)' : 'none';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary} flex items-center gap-3`}>
            <Search className="w-8 h-8 text-[#8D72CE] shrink-0" />
            <span>Digitale Lupe</span>
          </h1>
          <p className={`text-lg mt-1 ${tokens.textSecondary}`}>
            Kleingedrucktes groß und scharf lesen – funktioniert auch ohne Internet.
          </p>
        </div>

        <span className={`px-4 py-2 rounded-2xl text-xl font-extrabold self-start sm:self-auto ${tokens.surfaceSubtle}`}>
          Vergrößerung: {zoom}×
        </span>
      </div>

      {cameraError && (
        <div
          role="alert"
          className="rounded-3xl p-5 bg-red-50 dark:bg-red-950/60 border-2 border-red-400 text-red-900 dark:text-red-100 text-lg font-bold flex flex-col gap-3"
        >
          <span>{cameraError}</span>
          <button
            type="button"
            onClick={() => void startCamera()}
            className={`senior-tactile w-full min-h-[56px] px-5 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer ${tokens.accentButton}`}
          >
            <RefreshCw className="w-5 h-5" />
            <span>Kamera erneut starten</span>
          </button>
        </div>
      )}

      {/* Live Magnifier Viewport */}
      <div
        className={`relative rounded-3xl overflow-hidden border-4 bg-black min-h-[320px] sm:min-h-[420px] flex items-center justify-center ${
          torchOn ? 'border-[#F4B070]' : 'border-[#8D72CE]'
        }`}
      >
        {frozenImage ? (
          <img
            src={frozenImage}
            alt="Eingefrorenes Lupenbild"
            style={{
              transform: `scale(${zoom})`,
              filter: filterStyle,
            }}
            className="w-full h-[340px] sm:h-[440px] object-cover transition-transform duration-200"
          />
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            style={{
              transform: `scale(${zoom})`,
              filter: filterStyle,
            }}
            className="w-full h-[340px] sm:h-[440px] object-cover transition-transform duration-200"
          />
        )}

        <div className="absolute top-3 left-3 px-4 py-1.5 rounded-xl bg-black/75 text-white text-base sm:text-lg font-extrabold">
          {frozenImage ? 'Standbild aktiv' : `Live · ${zoom}×`}
        </div>
      </div>

      {/* Zoom Preset Bar */}
      <div className="grid grid-cols-4 gap-2.5">
        {ZOOM_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => {
              setZoom(level);
              onPlayFeedback(`Vergrößerung ${level}-fach`);
            }}
            className={`senior-tactile w-full min-h-[60px] rounded-2xl text-xl font-extrabold cursor-pointer ${
              zoom === level ? tokens.accentButton : tokens.secondaryButton
            }`}
          >
            {level}×
          </button>
        ))}
      </div>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={handleToggleFreeze}
          className={`senior-tactile w-full min-h-[68px] px-5 py-3.5 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-3 cursor-pointer ${
            frozenImage
              ? 'bg-[#146C43] hover:bg-[#0F5132] text-white border-2 border-[#0F5132]'
              : tokens.accentButton
          }`}
        >
          {frozenImage ? <Play className="w-6 h-6 shrink-0" /> : <Pause className="w-6 h-6 shrink-0" />}
          <span>{frozenImage ? 'Weiter filmen' : 'Bild einfrieren'}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleToggleTorch()}
          className={`senior-tactile w-full min-h-[68px] px-5 py-3.5 rounded-2xl text-xl font-extrabold flex items-center justify-center gap-3 cursor-pointer ${
            torchOn
              ? 'bg-[#F4B070] hover:bg-[#EA9F59] text-[#43535A] border-2 border-[#D98F4A]'
              : tokens.secondaryButton
          }`}
        >
          <Flashlight className="w-6 h-6 shrink-0" />
          <span>{torchOn ? 'Licht: AN' : 'Licht einschalten'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !highContrast;
            setHighContrast(next);
            onPlayFeedback(next ? 'Lesekontrast eingeschaltet' : 'Normale Farben');
          }}
          className={`senior-tactile w-full min-h-[64px] px-5 py-3.5 rounded-2xl text-lg sm:text-xl font-extrabold flex items-center justify-center gap-3 cursor-pointer ${
            highContrast ? tokens.accentButton : tokens.secondaryButton
          }`}
        >
          <Contrast className="w-6 h-6 shrink-0" />
          <span>{highContrast ? 'Schwarz-Weiß-Kontrast: AN' : 'Schrift-Kontrast verstärken'}</span>
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => handleStepZoom(-1)}
            disabled={zoom <= ZOOM_LEVELS[0]}
            className={`senior-tactile w-full min-h-[64px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${tokens.secondaryButton}`}
          >
            <ZoomOut className="w-6 h-6 shrink-0" />
            <span>Kleiner</span>
          </button>
          <button
            type="button"
            onClick={() => handleStepZoom(1)}
            disabled={zoom >= ZOOM_LEVELS[ZOOM_LEVELS.length - 1]}
            className={`senior-tactile w-full min-h-[64px] px-4 py-3 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${tokens.secondaryButton}`}
          >
            <ZoomIn className="w-6 h-6 shrink-0" />
            <span>Größer</span>
          </button>
        </div>
      </div>
    </div>
  );
}
