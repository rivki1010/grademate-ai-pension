<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1z2rfSfDqVCF4hu3aPCwra4qTR52v62nF

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. No API key is required for local library mode (`BYOK` is optional and entered in the app UI only)
3. Run the app:
   `npm run dev`

## Desktop Mode (Physical Scanner)

For real scanner access on Windows (WIA), run as Electron:

1. Install Electron:
   `npm i -D electron`
2. Start desktop mode:
   `npm run desktop:dev`

Notes:
- Browser mode cannot access physical scanners directly.
- Desktop mode exposes scanner API via `window.electronAPI`.

## Deploy to GitHub Pages

This repo includes a GitHub Actions workflow at `.github/workflows/deploy-pages.yml`.

1. Push the project to a GitHub repository.
2. Make sure your default branch is `main` (or update the workflow branch).
3. In GitHub, go to `Settings > Pages`.
4. Set `Source` to `GitHub Actions`.
5. Push to `main` and wait for the workflow to finish.

The app will be published at:
`https://<your-user>.github.io/<your-repo>/`

Implementation details:
- `vite.config.ts` uses `VITE_BASE_PATH` (defaults to `/`).
- The workflow sets `VITE_BASE_PATH=/<repo-name>/` during CI build.
