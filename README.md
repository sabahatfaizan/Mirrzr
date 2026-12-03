# Mirrzr (class project)

Live view of a second phone's screen on a host phone, over the same Wi-Fi.
One app, two roles.

## Get the APK from GitHub (no Android Studio needed)
Every push to `main` is built by GitHub Actions (`.github/workflows/build.yml`).
1. Open the repo's **Actions** tab, click the latest run, download **ScreenMirror-debug-apk**.
2. Unzip, copy `app-debug.apk` to both phones, and install it (allow "install unknown apps").
3. Or push a tag (`git tag v1.1 && git push origin v1.1`) and the APK is attached to a **Release** — this is also what the in-app updater checks (see below).

## In-app updater
The app checks `github.com/sabahatfaizan/Mirrzr`'s latest Release on launch. If the tag is newer than the installed version, a banner offers **Update**: it downloads the release APK and hands it to Android's own installer. Android requires a one-tap "install this app" confirmation the first time (same kind of OS safety prompt as the screen-capture consent) — after that it won't ask again for future updates.
To ship an update: bump `versionCode`/`versionName` in `app/build.gradle.kts`, push to `main`, then `git tag vX.Y && git push origin vX.Y`. Every build is signed with the committed `keystore/debug.keystore`, so updates install over the old copy instead of needing a reinstall.

## Run it from source
1. Android Studio -> Open -> select the `mirrzr` folder. Let Gradle sync.
2. Install the same app on both phones (Run, once per phone).
3. **Sharing phone** (the one being watched): open the **Share** tab, tap *Start sharing*, allow notifications if asked, then tap *Start now* on Android's consent dialog. The address shown in the status pill is what the other phone types in.
4. **Viewer phone** (host): open the **Watch** tab, type that address, tap *Connect*. The other phone's screen appears live. Mirrzr remembers the last address you typed.
5. Stop with the *Stop* button in the app, or the *Stop* action in the notification.

Both phones must be on the same Wi-Fi (a phone hotspot works too). If it will not connect, check that the Wi-Fi does not isolate clients (some school/guest networks do).

## How it works
```
Sharing phone                                  Viewer phone
MediaProjection -> VirtualDisplay              Socket (connect address:8080)
   -> ImageReader (RGBA frames)                   -> read [length][JPEG]
   -> Bitmap -> JPEG (q55, ~10 fps, 540px wide)   -> BitmapFactory.decode
   -> ServerSocket :8080  ----- TCP ------>       -> ImageView
```
Frame format: 4-byte length followed by JPEG bytes, repeated.

## Permissions and notification — what's fixed by Android, not by this app
Two things here cannot be removed, hidden, or moved to install time, on any Android version or device, even the owner's own:
- **The consent dialog.** Every time screen capture starts, Android shows a one-tap "Start now" dialog. This is how `MediaProjection` works at the OS level — there's no persistent grant like camera or location permission.
- **The notification.** While `mediaProjection` capture is running, Android requires a visible, ongoing notification. This is an anti-stalkerware protection Android enforces for every app, with no setting to turn it off.

What the app does to keep this as light as possible: one tap to grant, a low-importance silent notification with no sound or vibration, and no re-prompting while sharing stays on. Nothing else about sharing is hidden from the phone's owner — that's intentional.

## Design
- App icon and in-app mark: the Cznnect logo mark, mirrored horizontally.
- Theme: blue-to-lavender gradient header (matches the Cznnect light theme), rounded cards, status pill that changes color (grey idle, amber connecting, green live, red error).
- Share and Watch live in one screen behind a segmented toggle; the last-used address is remembered.

## Tuning (top of `ScreenShareService.kt`)
- `TARGET_WIDTH`: bigger = sharper, slower
- `FRAME_INTERVAL_MS`: 100 = ~10 fps
- `JPEG_QUALITY`: 55 is a good balance

## Limitations / future work
- One viewer at a time; no encryption or password (add TLS or a pairing code)
- JPEG frames use more bandwidth than video; WebRTC / H.264 would cut latency and data use
- Discovery is manual (type the address); could use QR code or NSD (mDNS)
- Does not capture DRM/secure windows (they appear black); this is an Android protection

## Privacy (good slide)
Sharing is always user-initiated, visible (notification), stoppable, and local-network only. Use it only on devices you own or with the owner's consent.

## Slide outline
1. Problem and goal
2. Demo (live)
3. Architecture diagram (above)
4. Key APIs: MediaProjection, VirtualDisplay, ImageReader, foreground service, sockets
5. Privacy and permissions (why the dialog and notification can't be removed)
6. Results (latency, fps) and limitations
7. Future work
