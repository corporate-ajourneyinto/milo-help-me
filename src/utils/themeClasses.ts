import { FontScale, ThemeMode } from '../types/launcher';

export interface ThemeTokens {
  pageBg: string;
  surface: string;
  surfaceSubtle: string;
  surfaceHover: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  borderStrong: string;
  divider: string;
  accentButton: string;
  secondaryButton: string;
  headerBg: string;
  footerBg: string;
  inputBg: string;
  isContrast: boolean;
}

export function getThemeTokens(theme: ThemeMode): ThemeTokens {
  if (theme === 'contrast') {
    return {
      pageBg: 'bg-black text-white',
      surface: 'bg-[#111111] text-white border-2 border-[#FFE600]',
      surfaceSubtle: 'bg-[#181818] text-white border-2 border-[#FFE600]/80',
      surfaceHover: 'hover:bg-[#1E1E1E]',
      textPrimary: 'text-white',
      textSecondary: 'text-[#FFE600]',
      border: 'border-[#FFE600]',
      borderStrong: 'border-2 border-[#FFE600]',
      divider: 'border-[#FFE600]/40',
      accentButton:
        'bg-[#FFE600] text-black border-2 border-[#FFE600] hover:bg-[#FACC15] font-bold',
      secondaryButton:
        'bg-[#161616] text-white border-2 border-[#FFE600] hover:bg-[#242424] font-bold',
      headerBg: 'bg-black border-b-2 border-[#FFE600]',
      footerBg: 'bg-black border-t-2 border-[#FFE600]',
      inputBg:
        'bg-black text-white placeholder:text-neutral-400 border-2 border-[#FFE600]',
      isContrast: true,
    };
  }

  if (theme === 'dark') {
    return {
      pageBg: 'bg-[#1A2125] text-[#F8F7F4]',
      surface: 'bg-[#242E33] text-[#F8F7F4] border-2 border-[#3A484F]',
      surfaceSubtle: 'bg-[#2B373D] text-[#F8F7F4] border-2 border-[#3E4D55]',
      surfaceHover: 'hover:bg-[#2F3C43] hover:border-[#8D72CE]',
      textPrimary: 'text-[#F8F7F4] tracking-[0.01em]',
      textSecondary: 'text-[#C6D1D6]',
      border: 'border-[#3A484F]',
      borderStrong: 'border-2 border-[#4F6068]',
      divider: 'border-[#334047]',
      accentButton:
        'bg-[#8D72CE] text-white border-2 border-[#A68EE0] hover:bg-[#7A5EC0] font-bold',
      secondaryButton:
        'bg-[#2B373D] text-[#F8F7F4] border-2 border-[#4F6068] hover:bg-[#35434A] font-bold',
      headerBg: 'bg-[#1E262B] border-b-2 border-[#334047]',
      footerBg: 'bg-[#1E262B] border-t-2 border-[#334047]',
      inputBg:
        'bg-[#1A2125] text-[#F8F7F4] placeholder:text-[#98A8B0] border-2 border-[#4F6068]',
      isContrast: false,
    };
  }

  return {
    pageBg: 'bg-[#F8F7F4] text-[#43535A]',
    surface: 'bg-white text-[#43535A] border-2 border-[#DDD8CE] shadow-sm',
    surfaceSubtle: 'bg-[#F1EFEA] text-[#43535A] border-2 border-[#E2DDD3]',
    surfaceHover: 'hover:bg-[#FAF8F4] hover:border-[#8D72CE]',
    textPrimary: 'text-[#43535A]',
    textSecondary: 'text-[#5E7078]',
    border: 'border-[#DDD8CE]',
    borderStrong: 'border-2 border-[#C8C2B6]',
    divider: 'border-[#E6E1D8]',
    accentButton:
      'bg-[#8D72CE] text-white border-2 border-[#7356B8] hover:bg-[#7A5EC0] font-bold',
    secondaryButton:
      'bg-white text-[#43535A] border-2 border-[#C9C3B8] hover:bg-[#F1EFEA] font-bold',
    headerBg: 'bg-[#F8F7F4]/95 backdrop-blur-sm border-b-2 border-[#E4E0D7]',
    footerBg: 'bg-[#F8F7F4]/95 backdrop-blur-sm border-t-2 border-[#E4E0D7]',
    inputBg:
      'bg-white text-[#43535A] placeholder:text-[#7A8A92] border-2 border-[#C9C3B8]',
    isContrast: false,
  };
}

export function getTextScale(scale: FontScale) {
  if (scale === 'extra') {
    return {
      tileTitle: 'text-2xl sm:text-4xl font-extrabold leading-tight break-words',
      tileTextOnly: 'text-3xl sm:text-5xl font-extrabold leading-tight break-words',
      tileSubtitle: 'text-base sm:text-xl font-normal leading-snug',
      sectionTitle: 'text-2xl sm:text-3xl font-extrabold leading-tight',
      body: 'text-lg sm:text-2xl leading-relaxed',
      label: 'text-base sm:text-xl font-bold',
      clock: 'text-3xl sm:text-5xl font-extrabold tabular-nums tracking-tight',
    };
  }

  return {
    tileTitle: 'text-xl sm:text-3xl font-extrabold leading-tight break-words',
    tileTextOnly: 'text-2xl sm:text-4xl font-extrabold leading-tight break-words',
    tileSubtitle: 'text-sm sm:text-lg font-normal leading-snug',
    sectionTitle: 'text-xl sm:text-2xl font-extrabold leading-tight',
    body: 'text-base sm:text-xl leading-relaxed',
    label: 'text-base sm:text-lg font-bold',
    clock: 'text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight',
  };
}
