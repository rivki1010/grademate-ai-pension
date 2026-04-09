import React, { useMemo, useState } from 'react';
import { getMarkImage } from '../utils/assetManager';

interface Props {
  isCorrect: boolean;
  size?: number;
}

export const HandwrittenMark: React.FC<Props> = ({ isCorrect, size = 36 }) => {
  const imageSrc = useMemo(() => getMarkImage(isCorrect), [isCorrect]);
  const [error, setError] = useState(false);
  const style = useMemo(
    () => ({
      transform: `rotate(${Math.random() * 14 - 7}deg) scale(${0.88 + Math.random() * 0.25})`,
      filter: 'drop-shadow(1px 1px 1px rgba(0,0,0,0.15))',
      mixBlendMode: 'multiply' as const
    }),
    []
  );

  if (error) {
    return (
      <span className={`font-black ${isCorrect ? 'text-green-700' : 'text-red-700'}`} style={{ fontSize: size }}>
        {isCorrect ? '✓' : '✗'}
      </span>
    );
  }

  return (
    <img
      src={imageSrc}
      alt={isCorrect ? 'V' : 'X'}
      style={{ width: size, height: size, ...style }}
      className="object-contain select-none pointer-events-none"
      onError={() => setError(true)}
    />
  );
};

