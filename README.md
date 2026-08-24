# ⏰ Alarm Clock

A full-featured alarm clock web app: Express + SQLite backend, React (Vite)
frontend, custom ringtones with preview and upload, snooze/fade-in/volume
controls, 12/24-hour format, light/dark/system themes — designed mobile-first
and structured to become an installable PWA later with minimal changes.

## Project layout

```
/                root scripts (dev/build/start via concurrently)
/server          Express API + SQLite (better-sqlite3) + ringtone uploads
  index.js       app entry, static serving, prod SPA fallback
  db.js          schema + row helpers
  default-ringtones.js  generates the 5 built-in WAV ringtones on first run
  routes/        alarms, ringtones (multer upload), settings
/client          React (Vite) frontend
  src/App.jsx    state, alarm firing loop, ringing queue, CRUD
  src/components UI components (wheel time picker, ringing screen, etc.)
```

## Getting started

Requires Node.js 18+.

```bash
# 1. Install everything (root + server + client)
npm run setup

# 2. Development: runs Express on :3001 and Vite on :5173 together
npm run dev
#    -> open http://localhost:5173

# 3. Production build: Vite builds the client, Express serves it on :3001
npm run build
npm start
#    -> open http://localhost:3001
```

On first startup the server seeds the database with **5 built-in ringtones**
(procedurally generated royalty-free WAV files written to
`server/uploads/ringtones/`). To use real audio instead, drop your files in
that folder and update `server/default-ringtones.js` accordingly.

The SQLite database lives at `server/data/alarm-clock.db`; uploaded ringtones
persist in `server/uploads/ringtones/`. Both survive restarts.

## Features

- Create / edit / delete / duplicate alarms; enable-disable toggle per alarm
- Repeat schedules: one-time (auto-disables after firing), every day,
  weekdays, weekends, or custom day-of-week selection
- Sorted list with next-alarm banner and a live countdown ("Rings in 3h 12m")
- Overlapping alarms stack into a ringing queue (handled one by one)
- 5 built-in ringtones + custom uploads (mp3/wav/ogg/m4a/aac/flac, max 10 MB),
  preview playback with stop button, delete for user-uploaded sounds only
- Ringing screen with Snooze (per-alarm duration 1–30 min, optional max snooze
  count after which only Dismiss remains) and Dismiss
- Per-alarm volume (0–100%) and optional ~30 s fade-in
- Wheel-style time picker, device-local timezone, 12 h/24 h toggle
- Settings: theme (system/light/dark), time format, default snooze, default
  ringtone, notification permission
- Browser notifications when an alarm fires while the tab is backgrounded

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/alarms` | List all alarms |
| POST | `/api/alarms` | Create alarm |
| GET/PUT/DELETE | `/api/alarms/:id` | Read / update / delete one alarm |
| POST | `/api/alarms/:id/duplicate` | Duplicate an alarm |
| GET | `/api/ringtones` | List ringtones |
| POST | `/api/ringtones` | Multipart upload (`file`, optional `name`) |
| DELETE | `/api/ringtones/:id` | Delete user-uploaded ringtone |
| GET | `/api/settings` | Get global settings |
| PUT | `/api/settings` | Update settings |

## Important: background alarm firing

The app now works like a real clock on supported platforms:

- **While any window is open** (even a background tab): the page detects the
  trigger locally and shows the full-screen ringing UI; a system notification
  is also sent if the tab is hidden.
- **With every window closed** (desktop Chrome/Edge/Firefox, Android): the
  server-side scheduler (`server/scheduler.js`) checks every 20 s for due
  alarms and sends a **Web Push** to all subscribed devices. The service
  worker (`client/public/sw.js`) shows a persistent, noisy notification with
  working **Snooze / Dismiss** buttons — snoozing is scheduled server-side
  (`snoozes` table), so it re-fires even with the app closed.
- **iOS**: push only works for apps **installed to the Home Screen**
  (Share → Add to Home Screen), per Apple's web platform rules.
- Enable it via **Settings → Enable background alarms** (grants notification
  permission + registers the push subscription).

Notes / limitations:
- Web Push requires HTTPS in production (works on `localhost` for dev).
- The scheduler uses the **server's local timezone**. Running the server on
  your own machine (or a server in your timezone) gives correct results; if
  you deploy to another timezone, store a UTC offset per alarm as a follow-up.
- Push delivery timing is best-effort (typically within seconds, occasionally
  a minute or two under battery saver).

## Converting to an installable PWA (roadmap)

1. **Manifest** – add `client/public/manifest.json` (name, icons, colors,
   `"display": "standalone"`) and link it in `client/index.html`. This makes
   the app installable on Android/desktop immediately.
2. **Service worker** – register a SW (`vite-plugin-pwa` is the easiest path
   with Vite) for offline caching of the app shell, static assets, and
   previously loaded ringtone files.
3. **Background alarms** – a service worker alone cannot schedule future work
   reliably. For guaranteed firing with the app closed you need:
   - **Push notifications**: schedule the push server-side (or use a job queue)
     so FCM/APNs wake the service worker at ring time, or
   - **Periodic Background Sync** (Chromium-only, still not guaranteed timing)
     as a best-effort fallback.
   The notification code in `App.jsx` (`fire()`) is the hook where push-triggered
   notifications would plug in.
4. **iOS specifics** – installed iOS PWAs get limited background support;
   alarms will still require the app to be open or a push-based backend.
5. **Audio unlock** – keep the existing user-gesture handling; installed PWAs
   may additionally need the audio element primed during a gesture.
