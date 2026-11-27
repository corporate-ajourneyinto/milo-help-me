import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Images } from 'lucide-react';
import { ASSET_IMAGES } from '../data/initialData';
import { AlbumPhoto, LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { ResilientImage } from './ResilientImage';

interface CameraScreenProps {
  settings: LauncherSettings;
  onSavePhoto: (photo: AlbumPhoto) => void;
  onOpenPhotos: () => void;
  onPlayFeedback: (spoken?: string) => void;
}

export function CameraScreen({
  settings,
  onSavePhoto,
  onOpenPhotos,
  onPlayFeedback,
}: CameraScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [justCaptured, setJustCaptured] = useState<string | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let active = true;

    async function startCamera() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (active) setCameraError(true);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });
        if (active && videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        if (active) setCameraError(true);
      }
    }

    void startCamera();

    return () => {
      active = false;
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleCapture = () => {
    let imageDataUrl: string = ASSET_IMAGES.familyGarden;

    if (cameraReady && videoRef.current && videoRef.current.videoWidth > 0) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        imageDataUrl = canvas.toDataURL('image/jpeg', 0.88);
      }
    }

    const now = new Date();
    const timeLabel = now.toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const newPhoto: AlbumPhoto = {
      id: `cam-${Date.now()}`,
      title: `Mein Foto um ${timeLabel} Uhr`,
      date: 'Heute aufgenommen',
      caption: `Mit der einfachen Kamera um ${timeLabel} Uhr aufgenommen.`,
      imageUrl: imageDataUrl,
    };

    onSavePhoto(newPhoto);
    setJustCaptured(imageDataUrl);
    onPlayFeedback('Foto wurde im Album gespeichert');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
          Einfache Kamera
        </h1>
        <button
          type="button"
          onClick={onOpenPhotos}
          className={`senior-tactile w-full sm:w-auto min-h-[60px] px-5 py-3 rounded-2xl flex items-center justify-center gap-3 text-xl font-bold cursor-pointer ${tokens.secondaryButton}`}
        >
          <Images className="w-6 h-6 shrink-0" />
          <span>Album öffnen</span>
        </button>
      </div>

      <div className={`rounded-3xl overflow-hidden ${tokens.surface}`}>
        <div className="relative aspect-[4/3] max-h-[480px] w-full bg-slate-950 flex items-center justify-center overflow-hidden">
          {!cameraError ? (
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraReady ? 'opacity-100' : 'opacity-0'}`}
            />
          ) : (
            <div className="relative w-full h-full">
              <ResilientImage
                src={ASSET_IMAGES.familyGarden}
                alt="Kamera-Vorschau"
                className="w-full h-full object-cover opacity-85"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-white">
                <p className="text-xl font-bold">
                  Vorschau-Modus (Keine Geräte-Kamera aktiv)
                </p>
                <p className="text-base text-white/90">
                  Tippen Sie unten auf „Foto aufnehmen“, um ein Testfoto im Album zu speichern.
                </p>
              </div>
            </div>
          )}

          {!cameraReady && !cameraError && (
            <p className="absolute text-white text-2xl font-bold px-6 text-center">
              Kamera wird vorbereitet…
            </p>
          )}
        </div>

        <div className="p-5 sm:p-7 flex flex-col gap-4">
          {justCaptured && (
            <div
              className={`rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 ${tokens.surfaceSubtle}`}
            >
              <div className="flex items-center gap-3">
                <CheckCircle2
                  className="w-8 h-8 text-[#146C43] dark:text-emerald-400 shrink-0"
                  strokeWidth={2.5}
                />
                <span className="text-xl font-bold">
                  Foto erfolgreich im Familienalbum gespeichert!
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenPhotos}
                className={`senior-tactile w-full sm:w-auto min-h-[52px] px-5 py-2 rounded-xl text-lg font-extrabold cursor-pointer ${tokens.accentButton}`}
              >
                Ansehen
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleCapture}
            className="senior-tactile w-full min-h-[92px] rounded-2xl px-6 py-5 bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] flex items-center justify-center gap-4 text-2xl sm:text-3xl font-extrabold cursor-pointer"
          >
            <Camera className="w-10 h-10 shrink-0" strokeWidth={2.4} />
            <span>Foto aufnehmen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
