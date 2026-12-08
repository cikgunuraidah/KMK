import { useState } from 'react';
import {
  Compass,
  Crown,
  Flame,
  ScrollText,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Anchor,
  Flower2,
} from 'lucide-react';

interface TeamCrestProps {
  name: string;
  primaryColor: string;
  secondaryColor?: string;
  avatarImage?: string;
  crestGlyph: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-16 h-16',
  xl: 'w-24 h-24',
};

const ICON_SIZE_MAP = {
  sm: 18,
  md: 24,
  lg: 32,
  xl: 46,
};

export function TeamCrest({
  name,
  primaryColor,
  secondaryColor = '#0EA5E9',
  avatarImage,
  crestGlyph,
  size = 'md',
}: TeamCrestProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const renderGlyph = () => {
    const iconSize = ICON_SIZE_MAP[size];
    const props = { size: iconSize, strokeWidth: 2, className: 'text-white drop-shadow' };
    switch (crestGlyph) {
      case 'crown':
        return <Crown {...props} />;
      case 'flame':
        return <Flame {...props} />;
      case 'shield':
        return <Shield {...props} />;
      case 'lotus':
        return <Flower2 {...props} />;
      case 'sword':
      case 'keris':
        return <Swords {...props} />;
      case 'compass':
        return <Compass {...props} />;
      case 'scroll':
        return <ScrollText {...props} />;
      case 'sun':
        return <Sun {...props} />;
      case 'ship':
        return <Anchor {...props} />;
      default:
        return <Sparkles {...props} />;
    }
  };

  if (avatarImage && !imgFailed) {
    return (
      <div
        className={`${SIZE_MAP[size]} rounded-xl overflow-hidden shrink-0 border-2 shadow-lg bg-slate-900`}
        style={{ borderColor: primaryColor }}
      >
        <img
          src={avatarImage}
          alt={`Avatar ${name}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_MAP[size]} rounded-xl shrink-0 flex items-center justify-center border-2 shadow-lg relative overflow-hidden`}
      style={{
        borderColor: primaryColor,
        background: `linear-gradient(135deg, ${primaryColor}33 0%, #0A1328 55%, ${secondaryColor}33 100%)`,
      }}
      aria-label={`Lambang ${name}`}
    >
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage: `radial-gradient(circle at 30% 30%, ${primaryColor}, transparent 70%)`,
        }}
      />
      <div className="relative z-10">{renderGlyph()}</div>
    </div>
  );
}
