import React, { useMemo, useState } from 'react';
import { getScoreImage } from '../utils/assetManager';

interface Props {
  score: number;
}

export const HandwrittenScore: React.FC<Props> = ({ score }) => {
  const scoreData = useMemo(() => getScoreImage(score), [score]);
  const [error, setError] = useState(false);
  const containerRotation = useMemo(() => Math.random() * 8 - 4, []);

  if (error) {
    return (
      <span className="text-red-700 font-black text-7xl drop-shadow-sm" style={{ fontFamily: '"Comic Sans MS", cursive' }}>
        {score}
      </span>
    );
  }

  if (scoreData.type === 'full') {
    return (
      <div className="relative" style={{ transform: `rotate(${containerRotation}deg)` }}>
        <img
          src={scoreData.src as string}
          alt={score.toString()}
          className="h-32 object-contain"
          style={{ mixBlendMode: 'multiply' as const }}
          onError={() => setError(true)}
        />
      </div>
    );
  }

  return (
    <div className="flex items-end justify-center" style={{ transform: `rotate(${containerRotation}deg)` }}>
      {(scoreData.src as string[]).map((src, index) => {
        const randomY = Math.random() * 8 - 4;
        const randomRot = Math.random() * 12 - 6;
        return (
          <img
            key={index}
            src={src}
            alt="digit"
            className="h-24 w-auto object-contain -ml-3 first:ml-0"
            style={{ transform: `translateY(${randomY}px) rotate(${randomRot}deg)`, zIndex: 10 - index, mixBlendMode: 'multiply' as const }}
            onError={() => setError(true)}
          />
        );
      })}
    </div>
  );
};
