# Windows 11 Setup — OpenCode + S.A.R.R Voice Bridge

This sets up your laptop as the "PC" side of S.A.R.R Voice. Do the steps in order and keep a PowerShell window handy for the checks.

---

## Step 1 — Install OpenCode Desktop

1. Go to **https://opencode.ai/download**
2. Download the Windows installer for your PC:
   - Most PCs (Intel/AMD): **Windows x64** → `opencode-desktop-win-x64.exe`
   - Snapdragon / ARM PC: **Windows ARM64** → `opencode-desktop-win-arm64.exe`
   - Not sure? **Settings → System → About → System type** tells you.
3. Open the downloaded `.exe`, click **Install**, and let it finish. OpenCode opens by itself.
4. Finish OpenCode's startup:
   - Sign in or choose a model/provider you have access to
   - Open a folder (for example `C:\SarrVoice`)
   - Send a test message like `Say hello in five words` and confirm it answers

OpenCode Desktop runs a small local background service on `127.0.0.1:28894` (Windows uses port 28894 by default). The Sarr bridge finds it automatically — you do not need to write this port down.

Optional check in PowerShell (only if the `opencode` command is available):

```powershell
opencode service status
```

You should see an address like `http://127.0.0.1:28894`. If OpenCode won't stay running, reopen OpenCode Desktop and make sure the test chat works before continuing.

### Choose your AI (using ChatGPT)

S.A.R.R Voice does not lock you to one AI — it sends your question to OpenCode, and OpenCode answers with whichever model/provider **you** pick. If your tester uses **ChatGPT**, connect it in OpenCode:

1. In the OpenCode chat/command box, type `/connect`.
2. Choose **OpenAI**.
3. Pick **Sign in with ChatGPT** (uses a **ChatGPT Plus or Pro** plan; a browser opens for sign-in and permission) — or choose **API key** and paste an OpenAI API key instead.
4. After connecting, type `/models` and select an OpenAI model (or set it as the default in OpenCode).

From a terminal this is the same as `opencode auth login openai`, then `/models` inside OpenCode.

S.A.R.R Voice uses whatever model OpenCode answers with by default. To change it later, open OpenCode, select another model for the **Sarr Voice (phone)** session (or set your default model), and talk to Sarr again — no app or bridge reinstall needed.

---

## Step 2 — Install Node.js 20 or newer

1. Go to **https://nodejs.org/en/download**
2. Download the **Windows Installer (LTS)** for your PC and run it.
3. Keep the default options, especially **Add to PATH**.
4. Open a new PowerShell window and check:

```powershell
node -v
```

It should print `v20.x.x` or newer.

---

## Step 3 — Install whisper.cpp and the speech model

whisper.cpp transcribes your recorded voice locally on the PC.

1. Download the Windows x64 build of whisper.cpp:
   **https://github.com/ggml-org/whisper.cpp/releases/download/v1.7.6/whisper-bin-x64.zip**
2. Extract the zip. Open the `Release` folder inside it and copy **everything inside `Release`** to:

```text
C:\SarrVoice\whisper\
```

   Make sure this file exists after copying:

```text
C:\SarrVoice\whisper\whisper-cli.exe
```

   (If it ends up at `C:\SarrVoice\whisper\Release\whisper-cli.exe`, move the files up one level.)

3. Download the **`ggml-base.en.bin`** model (about 148 MB) and save it as:

```text
C:\SarrVoice\whisper\ggml-base.en.bin
```

   Direct link: **https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin**

   Or in PowerShell:

```powershell
New-Item -ItemType Directory -Force C:\SarrVoice\whisper | Out-Null
curl.exe -L -o C:\SarrVoice\whisper\ggml-base.en.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin
```

---

## Step 4 — Download this repo and start the bridge

1. Download this repository as a ZIP: green **Code** button on GitHub → **Download ZIP**
2. Extract it to `C:\SarrVoice\sarr-voice-tester` (you should see the `bridge` folder inside).
3. Open the `bridge` folder.
4. Optional: open `config.json` in Notepad to pick a different default voice or speech rate. Leave it alone if you're not sure.
5. Double-click **`START-BRIDGE.bat`**.

What happens on first run:

- It installs one small npm dependency (needs internet, takes a few seconds to a minute).
- **Windows Firewall may ask for permission** — click **Allow access** and make sure **Private networks** is checked.
- A black window stays open and should show something like:

```text
[bridge] Sarr Voice bridge listening on http://0.0.0.0:8790
[bridge] OpenCode at http://127.0.0.1:28894
[bridge] Speech-to-text: C:\SarrVoice\whisper\whisper-cli.exe
[bridge] OpenCode session: ses_...
```

Leave this window open while you test. Closing it stops the bridge.

6. Test the bridge on the PC: open **http://localhost:8790/health** in a browser. You should see a JSON response with `"ok": true` and `"service": "sarr-voice-bridge"`.

> If Windows shows "Windows protected your PC" when opening the `.bat`, choose **More info → Run anyway**.

---

## Step 5 — Find the PC's address for the phone

On the same Wi-Fi as your phone:

```powershell
ipconfig
```

Find the adapter you're using (Wi-Fi or Ethernet) and copy the **IPv4 Address**, for example `192.168.1.50`. Your bridge address is:

```text
http://192.168.1.50:8790
```

If you're connecting remotely (different Wi-Fi or cellular), use Tailscale or WireGuard first — see [`VPN-SETUP.md`](VPN-SETUP.md).

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| `OpenCode service password not found` | OpenCode Desktop isn't running or hasn't been set up yet. Open it, send a test chat, then close and restart `START-BRIDGE.bat`. |
| `npm install` fails | Make sure Node.js 20+ is installed and `node -v` works in a **new** PowerShell window. Check internet access. Then run `npm install` manually inside the `bridge` folder. |
| `whisper.cpp not found` warning | Check that `C:\SarrVoice\whisper\whisper-cli.exe` and `ggml-base.en.bin` exist exactly there. Text chat still works without whisper; only voice input needs it. |
| Bridge exits immediately or port 8790 is in use | Close any other bridge window and run `START-BRIDGE.bat` again. |
| Phone can't reach the PC | Keep the bridge window open, use `http://` (not https), confirm the IP with `ipconfig`, allow Node.js through the firewall, and make sure both devices are on the same Wi-Fi (not a guest network). See [`VPN-SETUP.md`](VPN-SETUP.md). |
| OpenCode answers slowly or not at all | Test OpenCode Desktop directly with a typed message. The bridge uses the same OpenCode service and model you picked there. |
| Windows firewall prompt was dismissed | Run this in an elevated PowerShell or allow Node.js in Windows Security → Firewall & network protection → Allow an app through firewall. |

When the bridge is running, move on to [`ANDROID-INSTALL.md`](ANDROID-INSTALL.md).
