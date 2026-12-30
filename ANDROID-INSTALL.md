# Android Install & Use — S.A.R.R Voice

## Install the app

1. On your Android phone, download the installer:
   **https://github.com/Sarr-Studios/sarr-voice-tester/raw/main/packages/SarrVoice.apk**

   (On the phone you can open this page in Chrome; or download `packages/SarrVoice.apk` on the PC and copy it to the phone over USB.)
2. Tap the downloaded APK. Android may ask permission to install unknown apps — allow it for Chrome/Files, then tap **Install**.
3. Open **S.A.R.R Voice**.
4. Allow **microphone** access when asked (required for TALK).

The same APK is attached to the repo's Releases page. Checksum: see `packages/SarrVoice.apk.sha256`.

## Connect it to your Windows PC

Make sure the bridge is running on the PC (the black `START-BRIDGE.bat` window is still open) and both devices are connected — either on the same Wi-Fi or through Tailscale/WireGuard (see [`VPN-SETUP.md`](VPN-SETUP.md)).

1. On the PC, find the bridge address you will use:
   - Same Wi-Fi: `http://<PC-IPv4>:8790` (e.g. `http://192.168.1.50:8790`)
   - Tailscale: `http://100.x.y.z:8790` (PC's Tailscale IP)
   - WireGuard: `http://<PC-WireGuard-IP>:8790`
2. In the app, tap **SETUP** in the top-right.
3. Set the bridge address (use `http://`, not `https://`, and include `:8790`), save, and go back.
4. The top-right indicator should turn **PC ONLINE** (green dot). If it says **LINK LOST** or **CHECKING**, tap it to retry and check the troubleshooting table below.

## Talk to Sarr

1. Tap **TALK** and speak.
2. Tap **STOP** when you're done (or just stop talking — it auto-sends after about 5 seconds of silence; the pause length is adjustable in Settings).
3. **Sarr is thinking…** appears with the brain animation, then the reply plays aloud with the voice wave and appears as a bubble in the chat.
4. Tap any Sarr reply to replay it.

Other things to try:

- **Voices** — Settings → Change voice: 12 neural voices (female and male).
- **Open mic** — Settings: automatically listens again after each reply. Use headphones or car audio for best results (barge-in lets you interrupt).
- **Type or attach** — type in the text box and press SEND, or attach an image; replies can include images.
- **Demo mode** — Settings → Demo mode ON. Works with no PC, no OpenCode, and no network: uses phone speech recognition + sample replies + phone TTS. Great for checking the interface.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `PC OFFLINE` / `LINK LOST` | Is the `START-BRIDGE.bat` window still open on the PC? Does `http://localhost:8790/health` load on the PC? Is the URL exactly `http://<PC-IP>:8790`? |
| Phone can't reach the PC on same Wi-Fi | Are both on the **same** Wi-Fi (not guest)? Windows firewall: allow Node.js on private networks. Try the PC's IP from `ipconfig`. |
| Works on Wi-Fi but not away from home | Set up Tailscale on both PC and phone and use the `100.x.y.z` address — see [`VPN-SETUP.md`](VPN-SETUP.md). |
| TALK does nothing or "Didn't catch that" | Check microphone permission. Speak after tapping TALK; the TALK button turns into STOP and the wave moves. |
| Reply is a connection error | Check the PC bridge window for the red error line. `whisper.cpp/model missing` means Step 3 of the Windows guide isn't complete. `OpenCode` error means OpenCode Desktop isn't running or its test chat fails. |
| Audio plays but no text / text but no audio | Try another voice in Settings; check PC internet (Edge TTS is online). |

## Privacy

- Voice recordings go only to your own PC bridge. Transcriptions are done locally with whisper.cpp.
- Reply text is sent to Microsoft's Edge TTS service to generate the spoken audio.
- No Sarr Studios account or cloud server is involved.

Questions or bugs: email **contact@sarrstudios.com** with your phone model, Android version, and whether you're on Wi-Fi, Tailscale, or WireGuard.
