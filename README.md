# S.A.R.R Voice — Tester Package

Thanks for helping test **S.A.R.R Voice**. This repo has everything you need to run the Android app against OpenCode on a Windows 11 laptop: the installer, the PC bridge, and step-by-step guides.

## What's in this repo

| Path | What it is |
| --- | --- |
| [`packages/SarrVoice.apk`](packages/SarrVoice.apk) | Android installer for S.A.R.R Voice (**1.0 Beta**, build 37) |
| [`ANDROID-INSTALL.md`](ANDROID-INSTALL.md) | Install the APK, set the bridge address, and use the app |
| [`WINDOWS-SETUP.md`](WINDOWS-SETUP.md) | Install OpenCode Desktop, Node.js, whisper.cpp, and start the PC bridge on Windows 11 |
| [`VPN-SETUP.md`](VPN-SETUP.md) | Connect the phone and PC on the same Wi-Fi, or over Tailscale / WireGuard |
| [`bridge/`](bridge/) | The PC bridge (`sarr-bridge.mjs`), its config, and `START-BRIDGE.bat` |
| [`bridge/config.json`](bridge/config.json) | Default voice and speech rate — safe to edit |

## What you need

- **Windows 11 laptop** (x64 or ARM64) with internet access
- **Android phone** with a microphone
- **OpenCode Desktop** installed and working on the laptop (free)
- About 15–20 minutes

**This is a BETA build.** The Android app (`1.0 Beta`, build 37) shows a small BETA badge in the header and a faint BETA watermark behind the screen.

## Choose your AI

S.A.R.R Voice works with whatever AI you connect to OpenCode. For **ChatGPT**, open OpenCode, type `/connect`, choose **OpenAI**, then **Sign in with ChatGPT** (ChatGPT Plus or Pro) or paste an OpenAI API key, and pick a model with `/models`. Full steps are in [`WINDOWS-SETUP.md`](WINDOWS-SETUP.md#choose-your-ai-using-chatgpt).

## Setup order

1. **Windows:** follow [`WINDOWS-SETUP.md`](WINDOWS-SETUP.md)
   - Install OpenCode Desktop and finish its setup
   - Install Node.js 20+
   - Install whisper.cpp + the `ggml-base.en` model
   - Download this repo, then run `bridge\START-BRIDGE.bat`
2. **Phone:** install `packages/SarrVoice.apk` using [`ANDROID-INSTALL.md`](ANDROID-INSTALL.md)
3. **Connection:** pick same Wi-Fi, Tailscale, or WireGuard in [`VPN-SETUP.md`](VPN-SETUP.md)
4. In the app, open **SETUP** and enter your bridge address, e.g. `http://192.168.1.50:8790`
5. Wait for **PC ONLINE**, tap **TALK**, and speak

## How it works

```
Android phone (S.A.R.R Voice)
   │  voice recording + text over your LAN or VPN (HTTP :8790)
   ▼
PC bridge (sarr-bridge.mjs)
   ├─ whisper.cpp  → speech to text, locally on the PC
   ├─ OpenCode     → writes the reply
   └─ Microsoft Edge TTS → speech audio back to the phone
```

- Your voice recording goes only to your own PC.
- Speech-to-text runs locally with whisper.cpp.
- Reply text is spoken through Microsoft's online Edge neural voices.
- No Sarr Studios server, account, or cloud storage is involved.

## No PC? Try Demo mode

The app has **Demo mode** (Settings → Demo mode). It runs on the phone with sample replies and the same visuals, no PC or OpenCode needed.

## Privacy and safety

- The bridge uses plain HTTP over your local network or VPN. Do **not** forward port `8790` on your router or expose it to the internet.
- Test on a PC and network you control.
- See the app's privacy policy here: https://sarrstudios.com/privacy.html

## Need help?

Email **contact@sarrstudios.com** with what step you're on and a screenshot of any error. Mention whether you're testing on the same Wi-Fi, Tailscale, or WireGuard.
