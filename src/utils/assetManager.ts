const ASSET_BASE = '/handwriting/default';

const CONFIG = {
  marksCount: 3,
  digitsCount: 1,
  fullScores: [] as number[]
};

export const getMarkImage = (isCorrect: boolean): string => {
  const type = isCorrect ? 'v' : 'x';
  const randomNum = Math.floor(Math.random() * CONFIG.marksCount) + 1;
  return `${ASSET_BASE}/marks/${type}_${randomNum}.svg`;
};

export const getScoreImage = (score: number): { type: 'full' | 'composite'; src: string | string[] } => {
  if (CONFIG.fullScores.includes(score)) {
    return { type: 'full', src: `${ASSET_BASE}/scores_full/${score}_1.svg` };
  }

  const digitImages = score
    .toString()
    .split('')
    .map((d) => `${ASSET_BASE}/digits/${d}_1.svg`);

  return { type: 'composite', src: digitImages };
};

