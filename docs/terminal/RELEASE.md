# CoinGyaan Terminal: release runbook (Windows CMD)

Every command here is for the standard Windows Command Prompt (cmd.exe), not PowerShell.

## Facts about this repository

- The site is static HTML. Cloudflare Pages (project `coingyaan`) deploys automatically on every `git push`, and the Pages Functions under `functions/` deploy with it.
  - A push to `main` is a **production** deploy.
  - A push to any other branch creates a **preview** at `https://<branch>.coingyaan.pages.dev`, if branch previews are enabled. Check this under Cloudflare dashboard, Workers and Pages, coingyaan, Settings, Builds, Branch control.
- There is **no** `package.json`, no `npm install`, no `npm test` and no `npm run build`. Tests run with Node's built-in runner, and nothing is built.
- Node 18 or newer is required for the tests and scripts.
- Terminal needs **no secrets and no environment variables**. It does not use KV, the cron worker or `REFRESH_KEY`. Never paste `REFRESH_KEY` or any other key into a command, a file or a chat.
- The repository path below is `C:\Users\mones\Downloads\coingyaan`. If yours differs, change the first `cd` line. Running `dir` there should list `index.html`, `functions` and `terminal`.
- The release files are expected in `C:\Users\mones\Downloads`:
  - `coingyaan-terminal-new-files.zip`
  - `terminal-existing-files.patch`

Labels: **[SAFE]** reads only. **[MODIFIES FILES]** changes your working copy or local git. **[PREVIEW DEPLOY]** pushes a branch and creates a preview only. **[PRODUCTION DEPLOY]** changes coingyaan.com.

## 1. Inspect the current state [SAFE]

```
cd /d C:\Users\mones\Downloads\coingyaan
dir
git status
git branch
git fetch origin
git log -3 --oneline origin/main
node --version
```

`git status` should be clean before you start. If it isn't, commit or stash your own work first.

## 2. Put the Terminal files on a release branch [MODIFIES FILES]

```
git switch main
git pull --ff-only origin main
git switch -c terminal-release
tar -xf C:\Users\mones\Downloads\coingyaan-terminal-new-files.zip -C C:\Users\mones\Downloads\coingyaan
git apply --3way --check C:\Users\mones\Downloads\terminal-existing-files.patch
git apply --3way C:\Users\mones\Downloads\terminal-existing-files.patch
git status
```

- The zip contains only new files.
- The patch adds lines to these files and removes nothing:
  - `index.html`
  - `intelligence/index.html`
  - `funding-rate/index.html`
  - `open-interest/index.html`
  - `assets/js/nav.js`
  - `assets/css/coingyaan.css`
  - `sitemap-pages.xml`

## 3. Run the tests [SAFE]

```
node --test tests\terminal\backend.test.mjs tests\terminal\calc.test.mjs tests\terminal\tools.test.mjs
```

All tests must pass.

Optional browser UI tests. Playwright installs into a folder outside the repo, so nothing is added to git:

```
npm install --prefix "%USERPROFILE%\cg-tools" playwright
set PLAYWRIGHT_MODULE=%USERPROFILE%\cg-tools\node_modules\playwright
set CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
node --test tests\terminal\ui.test.mjs
```

`set` lasts only for this CMD window. Screenshots go to `verification\screenshots`, which is git-ignored.

## 4. Local exchange check [SAFE, reads exchange APIs]

```
node scripts\terminal-verify.mjs
```

This shows whether the adapters work from your machine and saves raw responses under `verification\`. It cannot activate anything, because only the edge check in step 6 counts.

## 5. Commit and push the preview [PREVIEW DEPLOY]

```
git add .gitignore terminal assets\js\terminal-page.js assets\js\terminal-calc.js assets\js\nav.js assets\css\coingyaan.css functions\api\terminal.js functions\_lib\terminal scripts\terminal-verify.mjs scripts\terminal-activate.mjs tests\terminal docs\terminal index.html intelligence\index.html funding-rate\index.html open-interest\index.html sitemap-pages.xml
git status
git commit -m "Add CoinGyaan Terminal with phased venue activation"
git show --stat HEAD
git push -u origin terminal-release
```

- `git status` must show nothing else staged. `prototypes\` and `verification\` must not be included.
- After about 2 to 3 minutes, the preview is at `https://terminal-release.coingyaan.pages.dev/terminal/`. The exact URL is under Cloudflare dashboard, Workers and Pages, coingyaan, Deployments.
- On a preview, every venue is fetched and labelled PREVIEW and unverified. Nothing is shown on coingyaan.com yet.

## 6. Verify from Cloudflare's edge [SAFE]

```
node scripts\terminal-verify.mjs --remote https://terminal-release.coingyaan.pages.dev
```

- Open the `.md` report it names.
- Compare one asset per passing venue with the exchange's website.
- If a venue passes locally (step 4) but fails here, it is **not** live. That's the Cloudflare region or network, so leave it pending and investigate.

## 7. Activate the verified venues [MODIFIES FILES]

```
dir /b /o-d verification\terminal-report-edge-*.json
node scripts\terminal-activate.mjs verification\PASTE_NEWEST_REPORT_NAME.json hyperliquid bybit okx
git diff functions\_lib\terminal\activation.js
git add functions\_lib\terminal\activation.js
git commit -m "Terminal: activate edge-verified venues"
git push
```

- List only venues you checked by hand. `--all` activates every venue the report passed.
- Then re-run step 6 and check `https://terminal-release.coingyaan.pages.dev/terminal/` in a browser.

## 8. Release to production [PRODUCTION DEPLOY]

Do this only when steps 3, 6 and 7 are clean and at least one venue is activated.

```
git switch main
git pull --ff-only origin main
git merge --no-ff terminal-release -m "Release CoinGyaan Terminal"
git log -1 --oneline
git push origin main
```

Write down the hash printed by `git log -1 --oneline`, because it is your rollback point.

## 9. Verify production [SAFE]

Wait 2 to 3 minutes for Cloudflare to deploy, then:

```
node scripts\terminal-verify.mjs --production https://coingyaan.com
```

- It must end with `OK: only activated venues show values...`.
- Then open `https://coingyaan.com/terminal/` and check:
  - the nav order
  - the active and pending counts
  - that pending venues show no numbers

## 10. Rollback

- **Fastest, from the dashboard:** Cloudflare dashboard, Workers and Pages, coingyaan, Deployments. Choose the previous production deployment, then select **Rollback to this deployment**.
- **Switch one venue off** [PRODUCTION DEPLOY]:
  ```
  node scripts\terminal-activate.mjs --deactivate binance
  git add functions\_lib\terminal\activation.js
  git commit -m "Terminal: deactivate binance"
  git push origin main
  ```
- **Undo the whole release** [PRODUCTION DEPLOY]:
  ```
  git switch main
  git pull --ff-only origin main
  git revert -m 1 PASTE_MERGE_HASH
  git push origin main
  ```
