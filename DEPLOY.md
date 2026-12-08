# 🚀 Deploy Ludo Rooms — complete step-by-step

Goal: put this game on the internet so **anyone with the link can play** — no
install, no account, works on phones.

You will do 3 things:
1. **GitHub** — store your code online (free)
2. **Render** — run your game on a free server (free)
3. **Share** — send friends the link + room code

---

## STEP 1 — Get the project files on your computer

1. Download **`ludo-deploy.zip`** from the Arena workspace.
2. Extract it (right-click → Extract All / Unzip).
3. You should see these inside one folder:
   ```
   ludo/
     package.json
     server.js
     game.js
     render.yaml
     public/   (index.html, style.css, client.js)
     test/
     README.md
     DEPLOY.md
   ```
   ✅ Do NOT upload `node_modules` if you see it — Render installs that itself.

---

## STEP 2 — Put the code on GitHub

### Option A — easiest: upload through the website (no commands)

1. Go to **https://github.com** → sign in (create a free account if you don't have one).
2. Click the **＋** icon at the top-right corner → **New repository**.
3. Fill in:
   - **Repository name:** `ludo-rooms`
   - **Public** (selected) — Render free can connect to it easily
   - Leave **"Add a README file" UNCHECKED** (we already have files)
   - Click **Create repository**.
4. On the next page, click **"uploading an existing project"** link
   (or later: your repo → **Add file ▾ → Upload files**).
5. **Open the extracted `ludo` folder**, select **everything inside it**
   (Ctrl+A / Cmd+A — the files themselves, not the outer folder), and
   **drag them all** onto the GitHub upload area.
   ⚠️ Important: the files must sit at the **top level** of the repo
   (`package.json` visible directly, not `ludo/package.json`).
6. Click **Commit changes**.

### Option B — with git (if you have git installed)

```bash
cd ludo
git init
git add .
git commit -m "Ludo Rooms"
git branch -M main
# create the empty repo "ludo-rooms" on github.com first, then:
git remote add origin https://github.com/YOUR-NAME/ludo-rooms.git
git push -u origin main
```

---

## STEP 3 — Host it on Render (free)

1. Go to **https://render.com** → **Get Started / Sign Up** → choose
   **Continue with GitHub** (approve the authorization).
2. In the dashboard click **New ＋ → Web Service**.
3. Find your `ludo-rooms` repository → click **Connect**.
4. Fill the form:
   | Field | Value |
   |---|---|
   | **Name** | `ludo-rooms` (must be lowercase) |
   | **Region** | Singapore (best for India) |
   | **Runtime** | Node |
   | **Build Command** | `npm install` |
   | **Start Command** | `npm start` |
   | **Instance Type** | Free |
5. (If prompted about `render.yaml` — choose **Apply render.yaml**; it sets the same values.)
6. Click **Create Web Service**.
7. Wait 2–4 minutes while it says *Building* → *Deploying* → *Live*.
8. Render gives you a URL like:
   `https://ludo-rooms-xxxx.onrender.com`
   ✅ Open `https://your-url/health` — you should see `{"ok":true,...}`.

**Every time you edit files and push to GitHub, Render redeploys automatically.**

---

## STEP 4 — Play with everyone

1. Open your Render URL on your phone or computer.
2. Enter your name → **Create Room**.
3. Tap **📲 Invite friends on WhatsApp** → pick chats → Send.
   The message contains your link + room code (*made by hi 🙃*).
4. Friends tap the link → type their name → **Join** (they may need to
   type the code if the link didn't carry it — it's in your WhatsApp message).
5. Host taps **▶ Start Game**. Everyone taps 🎤 for voice. Have fun! 🎲

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Render build failed | Check the Logs tab — `package.json` must be at repo root (Step 2 warning) |
| Site says "cannot be reached" right after creating | First deploy still running — wait 2–4 min |
| Site slow / "not found" after a while | Free instances **sleep** after 15 min idle. First visit after sleeping takes ~30–50s to wake |
| Mic doesn't turn on | Must be the HTTPS Render URL (it is), and allow mic permission in the browser prompt |
| Friend can't join: "Game already in progress" | Invite everyone **before** starting the game |
| Want to change the code later | Edit files → push/upload to GitHub → Render redeploys in ~2 min |

### Optional: keep it awake all the time
Free instances sleep when nobody visits for 15 minutes. To keep them awake,
create a free ping job (e.g. on cron-job.org) that opens
`https://your-url/health` every 10 minutes.
