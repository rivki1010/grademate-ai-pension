Handwriting Assets Structure
===========================

Current active style:
- `default`

Folders:
- `default/marks/v_1.svg ... v_N.svg`
- `default/marks/x_1.svg ... x_N.svg`
- `default/digits/0_1.svg ... 9_1.svg`
- Optional: `default/scores_full/100_1.svg`, etc.

How to add a real teacher style later:
1. Create a new folder, for example `teacher_a`.
2. Copy the same structure (`marks`, `digits`, optional `scores_full`).
3. Keep file names in the same naming pattern.
4. Update `src/utils/assetManager.ts` and change `ASSET_BASE` from:
   - `/handwriting/default`
   to:
   - `/handwriting/teacher_a`

Tips:
- Transparent PNG/SVG works best.
- Keep all marks dark (black/red pen) for realistic print overlay.
- Prefer aspect ratio close to square for marks and tall for digits.
