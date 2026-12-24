# Daruma: setup

## 1. Put it on GitHub Pages
1. Create a public repo on GitHub (for example `daruma`).
2. In this folder, run:
   ```powershell
   git add .
   git commit -m "Daruma v1"
   git remote add origin https://github.com/<you>/daruma.git
   git push -u origin main
   ```
3. On GitHub, go to Settings, then Pages. Set Source to "Deploy from a branch", branch `main`, folder `/ (root)`.
4. After a minute the app is live at `https://<you>.github.io/daruma/`.

## 2. Install on the iPhone
1. Open the Pages URL in **Safari**.
2. Tap Share, then **Add to Home Screen**, then Add.
3. Open Daruma from the home screen. It works offline from then on.

## 3. Connect Google Sheets backup (optional)
1. Create a new Google Sheet.
2. Open Extensions, then Apps Script. Replace the code with `apps-script/Code.gs` and save.
3. Open Project settings (the gear), go to Script properties, and add the property `TOKEN`. For its value, use a long random secret.
4. Click Deploy, then New deployment. Choose type **Web app**, execute as **Me**, with access for **Anyone**. Deploy and allow access.
5. Copy the web app URL that ends in `/exec`.
6. In Daruma, open Settings. Paste the URL and the token, then tap **Save and back up**. The Sheet gets `Habits` and `Log` tabs.

Anyone who has both the URL and the token can read or overwrite your backup, so keep both private.
When you change `Code.gs`, use Deploy, then Manage deployments, then Edit, with version **New version**. This keeps the same URL.

## Updating the app
Edit the files. Then change `VERSION` in `sw.js` (for example `daruma-2`), commit, and push. Phones load the new version the next time the app opens and closes.

## Local preview
```powershell
python -m http.server 8765 --bind 127.0.0.1
```
Then open `http://localhost:8765/`.

## Test
```powershell
node apps-script/Code.test.mjs
```
