
/**
 * ניהול מפתחות API - הוסף כאן את המפתחות שלך.
 * המערכת תבצע רוטציה ביניהם כדי למנוע חסימות.
 */
export const API_KEYS = [
  process.env.API_KEY || '',
  // "YOUR_SECOND_API_KEY_HERE",
  // "YOUR_THIRD_API_KEY_HERE",
];

export const RETRY_ATTEMPTS = 3;
