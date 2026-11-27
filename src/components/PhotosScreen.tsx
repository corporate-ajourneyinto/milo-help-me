import { useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { AlbumPhoto, LauncherSettings } from '../types/launcher';
import { getTextScale, getThemeTokens } from '../utils/themeClasses';
import { speakGerman } from '../utils/speech';
import { ResilientImage } from './ResilientImage';

interface PhotosScreenProps {
  settings: LauncherSettings;
  photos: AlbumPhoto[];
  onOpenCamera: () => void;
  onPlayFeedback: (spoken?: string) => void;
}

export function PhotosScreen({
  settings,
  photos,
  onOpenCamera,
  onPlayFeedback,
}: PhotosScreenProps) {
  const tokens = getThemeTokens(settings.theme);
  const textScale = getTextScale(settings.fontScale);
  const [index, setIndex] = useState(0);

  if (photos.length === 0) {
    return (
      <div className={`rounded-3xl p-8 text-center flex flex-col items-center gap-5 ${tokens.surface}`}>
        <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
          Noch keine Fotos im Album
        </h1>
        <button
          type="button"
          onClick={onOpenCamera}
          className="senior-tactile w-full sm:w-auto min-h-[76px] px-8 py-4 rounded-2xl bg-[#8D72CE] hover:bg-[#7A5EC0] text-white border-2 border-[#7356B8] text-2xl font-extrabold flex items-center justify-center gap-3 cursor-pointer"
        >
          <Camera className="w-8 h-8" />
          <span>Neues Foto machen</span>
        </button>
      </div>
    );
  }

  const safeIndex = Math.min(index, photos.length - 1);
  const current = photos[safeIndex];

  const handlePrev = () => {
    const nextIdx = (safeIndex - 1 + photos.length) % photos.length;
    setIndex(nextIdx);
    onPlayFeedback(`Bild ${nextIdx + 1} von ${photos.length}: ${photos[nextIdx].title}`);
  };

  const handleNext = () => {
    const nextIdx = (safeIndex + 1) % photos.length;
    setIndex(nextIdx);
    onPlayFeedback(`Bild ${nextIdx + 1} von ${photos.length}: ${photos[nextIdx].title}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className={`${textScale.sectionTitle} ${tokens.textPrimary}`}>
            Familienalbum
          </h1>
          <p className={`text-lg font-bold tabular-nums ${tokens.textSecondary}`}>
            Bild {safeIndex + 1} von {photos.length} · {current.date}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCamera}
          className={`senior-tactile w-full sm:w-auto min-h-[60px] px-5 py-3 rounded-2xl flex items-center justify-center gap-3 text-xl font-extrabold cursor-pointer ${tokens.secondaryButton}`}
        >
          <Camera className="w-6 h-6 shrink-0" />
          <span>Neues Foto</span>
        </button>
      </div>

      <div className={`rounded-3xl overflow-hidden ${tokens.surface}`}>
        <div className="aspect-[4/3] max-h-[500px] w-full bg-slate-900 overflow-hidden">
          <ResilientImage
            src={current.imageUrl}
            alt={current.title}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className={`${textScale.tileTitle} ${tokens.textPrimary}`}>
              {current.title}
            </h2>
            <p className={`${textScale.body} ${tokens.textSecondary} mt-1`}>
              {current.caption}
            </p>
          </div>

          <button
            type="button"
            onClick={() => speakGerman(`${current.title}. ${current.caption}`)}
            className={`senior-tactile w-full sm:w-auto min-h-[60px] px-5 py-3 rounded-2xl flex items-center justify-center gap-2 text-xl font-bold cursor-pointer shrink-0 ${tokens.secondaryButton}`}
          >
            <Volume2 className="w-6 h-6 shrink-0" />
            <span>Vorlesen</span>
          </button>
        </div>
      </div>

      {/* Giant Previous / Next Controls */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={handlePrev}
          className={`senior-tactile min-h-[76px] sm:min-h-[82px] rounded-2xl px-3 sm:px-5 py-3.5 flex items-center justify-center gap-1.5 sm:gap-3 text-lg sm:text-2xl font-extrabold leading-tight cursor-pointer min-w-0 ${tokens.secondaryButton}`}
        >
          <ChevronLeft className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" strokeWidth={2.8} />
          <span>Vorheriges</span>
        </button>
        <button
          type="button"
          onClick={handleNext}
          className={`senior-tactile min-h-[76px] sm:min-h-[82px] rounded-2xl px-3 sm:px-5 py-3.5 flex items-center justify-center gap-1.5 sm:gap-3 text-lg sm:text-2xl font-extrabold leading-tight cursor-pointer min-w-0 ${tokens.accentButton}`}
        >
          <span>Nächstes</span>
          <ChevronRight className="w-6 h-6 sm:w-8 sm:h-8 shrink-0" strokeWidth={2.8} />
        </button>
      </div>
    </div>
  );
}
