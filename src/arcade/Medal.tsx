import { MEDALS } from '../sprites/arcade';
import { PixelArt } from '../sprites/PixelArt';
import { Icon } from '../ui/Icon';
import { MEDAL_LABELS, type Medal } from './types';

export function MedalSprite({ medal, scale = 2, decorative }: { medal: Medal; scale?: number; decorative?: boolean }) {
  return <PixelArt layers={[MEDALS[medal]]} scale={scale} title={decorative ? undefined : MEDAL_LABELS[medal]} className="medal" />;
}

/** 0 à 3 étoiles. Le nombre est toujours annoncé. */
export function Stars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <span className="stars" role="img" aria-label={value > 0 ? `${value} étoile${value > 1 ? 's' : ''} sur 3` : 'Pas encore réussie'}>
      {[1, 2, 3].map((n) => (
        <span key={n} className={n <= value ? 'stars__on' : 'stars__off'}>
          <Icon name="star" size={size} />
        </span>
      ))}
    </span>
  );
}
