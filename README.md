# Screen Mirror (class project)

Live view of a second phone's screen on a host phone, over the same Wi-Fi.
One app, two roles. No third-party libraries.

## Get the APK from GitHub (no Android Studio needed)
Every push to `main` is built by GitHub Actions (`.github/workflows/build.yml`).
1. Open the repo's **Actions** tab, click the latest run, download **ScreenMirror-debug-apk**.
2. Unzip, copy `app-debug.apk` to both phones, and install it (allow "install unknown apps").
3. Or push a tag (`git tag v1.0 && git push origin v1.0`) and the APK is attached to a **Release**.

## Run it from source
1. Android Studio -> Open -> select the `ScreenMirror` folder. Let Gradle sync.
2. Install the same app on both phones (Run, once per phone).
3. **Sharing phone** (the one being watched): tap *Share my screen*, allow notifications, then tap *Start now* on Android's consent dialog. Note the IP shown on screen.
4. **Viewer phone** (host): type that IP, tap *Watch*. The other phone's screen appears live.
5. Stop with *Stop sharing* or the *Stop* button in the notification.

Both phones must be on the same Wi-Fi (a phone hotspot works too). If it will not connect, check that the Wi-Fi does not isolate clients (some school/guest networks do).

## How it works
```
Sharing phone                                  Viewer phone
MediaProjection -> VirtualDisplay              Socket (connect IP:8080)
   -> ImageReader (RGBA frames)                   -> read [length][JPEG]
   -> Bitmap -> JPEG (q50, ~10 fps, 540px wide)   -> BitmapFactory.decode
   -> ServerSocket :8080  ----- TCP ------>       -> ImageView
```
- `ScreenShareService` is a foreground service (type `mediaProjection`), so Android shows a persistent notification while sharing.
- Android shows a consent dialog every time capture starts. This is required and cannot be bypassed.
- Frame format: 4-byte length followed by JPEG bytes, repeated.

## Tuning (top of `ScreenShareService.kt`)
- `TARGET_WIDTH`: bigger = sharper, slower
- `FRAME_INTERVAL_MS`: 100 = ~10 fps
- `JPEG_QUALITY`: 50 is a good balance

## Limitations / future work
- One viewer at a time; no encryption or password (add TLS or a pairing code)
- JPEG frames use more bandwidth than video; WebRTC / H.264 would cut latency and data use
- Discovery is manual (type IP); could use QR code or NSD (mDNS)
- Does not capture DRM/secure windows (they appear black); this is an Android protection

## Privacy (good slide)
Sharing is always user-initiated, visible (notification), stoppable, and local-network only. Use it only on devices you own or with the owner's consent.

## Slide outline
1. Problem and goal
2. Demo (live)
3. Architecture diagram (above)
4. Key APIs: MediaProjection, VirtualDisplay, ImageReader, foreground service, sockets
5. Privacy and permissions
6. Results (latency, fps) and limitations
7. Future work
