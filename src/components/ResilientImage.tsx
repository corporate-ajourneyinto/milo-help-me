import { useState } from 'react';
import { User } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  fallbackLabel?: string;
  fallbackColor?: string;
  className?: string;
}

export function ResilientImage({
  src,
  alt,
  fallbackLabel,
  fallbackColor = '#1E3A5F',
  className = '',
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        style={{ backgroundColor: fallbackColor }}
        className={`flex flex-col items-center justify-center text-white select-none ${className}`}
      >
        {fallbackLabel ? (
          <span className="font-display text-3xl font-extrabold tracking-wide">
            {fallbackLabel}
          </span>
        ) : (
          <User className="w-10 h-10 opacity-90" strokeWidth={2.2} />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
