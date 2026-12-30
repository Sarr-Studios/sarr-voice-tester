# Connecting the Phone to the PC — Wi-Fi, Tailscale, or WireGuard

The phone must be able to reach port **8790** on the PC. Pick **one** of these three options.

---

## Option 1 — Same Wi-Fi (simplest, at home)

No VPN needed when the phone and PC are on the same network.

1. On the PC: keep the bridge running (`START-BRIDGE.bat`).
2. Find the PC's local IPv4 address:

```powershell
ipconfig
```

Look for **IPv4 Address** under your Wi-Fi or Ethernet adapter, e.g. `192.168.1.50`.

3. In S.A.R.R Voice → **SETUP**, enter:

```text
http://192.168.1.50:8790
```

(Use your own number, not the example.)

4. Tap **PC ONLINE** to re-check until it turns green.

**If it doesn't connect:**

- Both devices must be on the same Wi-Fi and not on a guest network. Some routers have "AP isolation" / "client isolation" — turn it off or use Tailscale.
- On the PC, allow Node.js through Windows Firewall for **Private** networks.
- Make sure the bridge window is still open.

---

## Option 2 — Tailscale (recommended when you're away from home)

Tailscale is the easiest way to connect across different Wi-Fi networks or cellular. It creates a private encrypted network between your own devices — no router port forwarding needed.

### On the Windows PC

1. Install Tailscale for Windows: **https://tailscale.com/download/windows**
2. Open Tailscale and sign in (Google, Microsoft, GitHub, or email).
3. Make sure Tailscale is connected (the tray icon shows connected).
4. Find the PC's Tailscale IP. Open PowerShell and run:

```powershell
tailscale ip -4
```

It prints a `100.x.y.z` address (for example `100.81.87.120`).

5. Keep `START-BRIDGE.bat` running as usual. No changes needed — it already listens on port 8790 on all interfaces.

### On the Android phone

1. Install **Tailscale** from the Play Store.
2. Open it and **sign in with the same account** you used on the PC.
3. Turn the Tailscale switch **ON** (Android will show a VPN key icon in the status bar).

### In S.A.R.R Voice

1. Tap **SETUP**.
2. Enter the PC's Tailscale address:

```text
http://100.x.y.z:8790
```

3. Go back and wait for **PC ONLINE** (tap it to retry if needed).

Now it works from anywhere — home Wi-Fi, cellular, or another Wi-Fi — as long as both devices have Tailscale on. The free Tailscale personal plan is enough.

**Tip:** If you also use a WireGuard VPN on the phone, turn WireGuard off while using Tailscale. Android allows only one active VPN at a time.

---

## Option 3 — WireGuard (advanced; use if you already have a WireGuard server)

Use this if you (or the PC) already have a WireGuard server on your router, a VPS, or another always-on machine. If you don't have one, use Tailscale above — it is much less setup.

### What you need

- A WireGuard server the PC and phone can both connect to (for example a router with WireGuard, a VPS, or WireGuard running on the PC itself with UDP port forwarding).
- A config file for the Windows PC and a config file (or QR code) for the Android phone, both issued by that server.

### On Windows

1. Install **WireGuard for Windows**: **https://www.wireguard.com/install/**
2. Open WireGuard → **Add tunnel** → **Import tunnel(s) from file**, and pick your `.conf` file.
3. Click **Activate**. The tunnel should show as connected.
4. Find the PC's WireGuard address in the `[Interface]` section of its config — the `Address = 10.x.x.x/24` line. Use that `10.x.x.x` value below.

### On Android

1. Install **WireGuard** from the Play Store.
2. Tap **+** → **Import from file** (or **Create from QR code**) and add your phone's tunnel config.
3. Turn the tunnel **ON**.

### In S.A.R.R Voice

Enter the PC's WireGuard address:

```text
http://10.x.x.x:8790
```

(Replace `10.x.x.x` with the PC's address from step 4 above.)

### If the PC itself is the WireGuard server

Something like this (only if you're comfortable with networking):

- PC `[Interface]`: `Address = 10.8.0.1/24`, `ListenPort = 51820`, PC private key
- PC `[Peer]`: the phone's public key with `AllowedIPs = 10.8.0.2/32`
- Phone `[Interface]`: `Address = 10.8.0.2/24`, phone private key
- Phone `[Peer]`: PC public key, `Endpoint = <your home public IP or DDNS>:51820`, `AllowedIPs = 10.8.0.0/24`, `PersistentKeepalive = 25`
- Allow **UDP 51820** in Windows Firewall and forward **UDP 51820** on your home router to the PC.
- In the app use `http://10.8.0.1:8790` (the PC's WireGuard address).

Only forward the WireGuard port (UDP 51820). **Never forward port 8790** to the internet — the bridge is plain HTTP and is meant for your LAN or private VPN only.

---

## Which should I choose?

| Situation | Use |
| --- | --- |
| Phone and PC at home on the same Wi-Fi | **Same Wi-Fi** (Option 1) |
| Testing from anywhere / cellular / different Wi-Fi | **Tailscale** (Option 2) |
| You already run a WireGuard server | **WireGuard** (Option 3) |

You can switch between them anytime by changing the address in the app's **SETUP** screen.
