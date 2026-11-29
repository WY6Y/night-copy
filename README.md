# Night Copy

A Morse code (CW) trainer game for your web browser, Windows, macOS, Linux and Android. You learn to hear letters at real speed (Koch
method, Farnsworth spacing), then send them, through a short noir campaign of
arcade missions: INTERCEPT, RELAY, WORD RUSH, CONTACT, and the FAUX boss at
the end of each chapter. Side missions drill the hard parts: QSO LADDER (copy a real
QSO, a field at a time), KEYING SCOPE (your fist against the ideal trace), QUICK DRAW
(your slowest letters, against the clock), and DEAD DROP (one message a day, same for
everyone). Clean QSOs earn cards for your QSL WALL. Beat the last chapter and the
campaign ends with the fall of Dr. Faux... for now.

![Title](docs/screenshots/title.webp)

| | |
|---|---|
| ![Hub](docs/screenshots/hub.webp) | ![Intercept](docs/screenshots/intercept.webp) |
| The hub: missions, your Signal Map of learned letters, streak | INTERCEPT: hear the packet's letter, type it before it lands |
| ![Relay](docs/screenshots/relay.webp) | ![Coach](docs/screenshots/coach.webp) |
| RELAY: send to Vera on the keyboard, touch pads, or a real paddle | COACH: weak letters, slow letters, sending faults, trends |

## Ways to play

Do as little or as much as you like. Every option is the same game, free, with
no account and no sign-in. You don't need a radio or a license; a callsign is
optional (your name works).

| | What it takes | Good for |
|---|---|---|
| **1. Just play** | Open **https://wy6y.github.io/night-copy/** | Trying it on anything: computer, phone, tablet, Chromebook |
| **2. Keep it handy** | In that page: **Add to Home Screen** (phone) or the **Install** icon in Chrome/Edge's address bar | Daily practice. Opens like an app, full screen |
| **3. Desktop app** | One download from [Releases](../../releases) | Windows, Mac or Linux, progress saved on your disk |
| **4. Android app** | One APK from [Releases](../../releases) | A full-screen phone app with the Back button and battery saving |
| **5. A real paddle** | A USB paddle adapter ([build one](#a-real-paddle)) | Sending with a real key instead of the keyboard or touch pads |
| **6. Build it yourself** | Rust and Node, see [Build](#build) | Tinkerers |

Not sure? Start with 1. You can move up later and bring your progress with you
(SAVE BACKUP / RESTORE in SETUP).

## Play in your browser

**https://wy6y.github.io/night-copy/**: nothing to install, on any computer,
phone or tablet with a current browser (Chrome, Edge, Firefox or Safari).

- Your progress is kept in that browser, on that device. Use **SAVE BACKUP** in
  SETUP now and then, and **RESTORE** to carry it to another browser or device.
- On iPhone and iPad, add it to your Home Screen (Share > Add to Home Screen).
  Safari can clear a website's data after a week without a visit; the Home
  Screen app keeps it.
- On a computer, Chrome and Edge can install it as an app: the **Install**
  icon at the right end of the address bar.
- A real paddle works in Chrome, Edge and Firefox (Firefox asks permission
  first). Safari can't use one; key with the on-screen pads or the keyboard there.

## Install (Windows 10/11)

1. Open [Releases](../../releases) and download `Night.Copy_x.y.z_x64-setup.exe`.
2. Run it. The installer is not code-signed, so Windows may show **"Windows
   protected your PC"**. Click **More info**, then **Run anyway**.
3. Start **Night Copy** from the Start menu. On first run it asks for your
   callsign (your name is fine if you don't have one).

It installs for your user only (no admin prompt). Progress is saved in
`%APPDATA%\net.wy6y.nightcopy\`. Uninstall from Settings > Apps.

## Install (macOS 11 or later, Apple Silicon or Intel)

1. From [Releases](../../releases), download `Night.Copy_x.y.z_universal.dmg`,
   open it, and drag **Night Copy** to Applications.
2. The app isn't notarized by Apple, so the first launch is blocked. Open it
   once (it will say it can't be opened), then go to **System Settings >
   Privacy & Security**, scroll down, and click **Open Anyway** next to
   Night Copy. After that it opens normally.
3. For a MIDI paddle on a Mac, see [A real paddle](#a-real-paddle).

Progress is saved in `~/Library/Application Support/net.wy6y.nightcopy/`.

## Install (Linux, x86_64)

From [Releases](../../releases), either:

- `Night.Copy_x.y.z_amd64.AppImage`: `chmod +x` it and run it, or
- `Night.Copy_x.y.z_amd64.deb` (Debian, Ubuntu, Mint): `sudo apt install ./Night*.deb`.

Progress is saved in `~/.local/share/net.wy6y.nightcopy/`.

## Install (Android 7 or later)

1. On the phone, open [Releases](../../releases) and download
   `Night.Copy_x.y.z_android.apk`.
2. Open the download. Android asks you to allow installs from your browser
   ("Install unknown apps"): allow it, then tap **Install**. If Play Protect
   says it doesn't recognise the app, tap **More details > Install anyway**.
3. Start **Night Copy**. It plays full screen, upright or sideways.

Progress is saved inside the app, so uninstalling it erases your progress.
Updates install over the top and keep it.

## A real paddle

Build the USB adapter in [WY6Y/cw-paddle-pico](https://github.com/WY6Y/cw-paddle-pico)
(a Raspberry Pi Pico 2, a 3.5 mm jack, three wires; prebuilt firmware and a
printable case), or use any USB MIDI device named "... CW Paddle" that sends
Note 20 for dit and Note 21 for dah.

- **Easiest, any computer:** plug it in, play in the browser
  ([link above](#play-in-your-browser)) in Chrome or Edge, then SETUP > CONNECT PADDLE.
- **Windows app:** SETUP > CONNECT PADDLE.
- **macOS and Linux apps:** the app's built-in web engine (WebKit) has no Web MIDI.
  Either use the browser version, or, with Night Copy running, open
  `http://127.0.0.1:51600/` in Chrome or Edge and play there (same saved
  progress as the app), then SETUP > CONNECT PADDLE. Leave the app's own window
  on the title screen.
- **Android:** not tried yet. Plug the paddle in with a USB OTG adapter, then
  SETUP > CONNECT PADDLE.

## Playing

- Headphones help. Start with INTERCEPT: hear a letter, type it.
  90% over 30+ letters unlocks the next one.
- Sending (RELAY, CONTACT): `Z` / `[` dit, `X` / `]` dah, Space as a straight
  key, `-` / `+` keyer speed, `H` to hear the target, or a real paddle (below).
- On Android, tap the DIT and DAH pads to send. Back does what `Esc` does.
- SETUP (`S` on the hub) has speed, tone, volumes, frame rate (60 by default;
  30 on Android, to save battery) and your callsign. In the browser version it
  also has SAVE BACKUP and RESTORE.
  `F11` toggles fullscreen. `Esc` leaves a mission.

## Layout

| Path | What |
|---|---|
| `core/` | Rust timing core, built to `web/core.wasm`: CW renderer, iambic keyer, decoder, Koch scheduler |
| `server/` | Rust library (axum + SQLite): progress, session log, static files |
| `web/` | The game (WebGL2, Web Audio) |
| `pages/` | `build.js` for the browser version, published to GitHub Pages by the Release workflow |
| `desktop/` | Tauri v2 app: runs the server on 127.0.0.1 and opens a native web view. `gen/android/` is its Android project |

## Build

The packages are built by GitHub Actions on Windows, macOS and Linux: push a
tag `vX.Y.Z` (matching `version` in `desktop/tauri.conf.json`) and the
workflow attaches the `.exe`, `.dmg`, `.AppImage`, `.deb` and Android `.apk`
to a Release. The APK is signed with the key in the repository secrets
`ANDROID_KEYSTORE` (the `.jks` file, base64) and `ANDROID_KEYSTORE_PASSWORD`
(alias `nightcopy`). Every APK must be signed with that same key, or phones
refuse to install the update over the old version.
Locally:

    cd desktop
    npx @tauri-apps/cli@2 build

Android (needs the Android SDK and NDK, `ANDROID_HOME` and `NDK_HOME` set, and
JDK 17 or later). For a signed APK, put `keyAlias`, `password` and `storeFile`
in `desktop/gen/android/keystore.properties` (it is not committed):

    cd desktop
    npm install
    npx tauri android build --apk --target aarch64 armv7

Rebuild the core after changing it:

    cd core && cargo build --release --target wasm32-unknown-unknown
    copy target\wasm32-unknown-unknown\release\cybercw_core.wasm ..\web\core.wasm

See `CREDITS.md` for music, fonts and art. Copyright WY6Y, all rights reserved.
