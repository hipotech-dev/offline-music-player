# Hipo Music

## Android app

The Android app (`com.hipotech.offlinemusic`) wraps this web app with Capacitor and is built entirely by
GitHub Actions (`.github/workflows/android.yml`) — no Android Studio needed. The native project is generated on
every build by `scripts/android-setup.sh`; the native code lives in `native/android/`:

- `HipoNativePlugin.java` — scans the phone's music (MediaStore) and bridges the media session
- `PlaybackService.java` — foreground service + system MediaSession (lock-screen / notification controls)

Songs found on the phone are played in place (never copied). Logo sources are in `branding/`.

---

# Offline Music \u2014 a local-first music player PWA

> **Your music. Your device. No internet required.**

A Progressive Web App for playing music you already own, imported straight
from the Files app on iPhone/iPad (or any file picker on desktop). There is
no account, no server, no streaming, and no cloud database. Once you've
installed the app and imported some songs, it works completely offline \u2014
turn on Airplane Mode and keep listening.

---

## Contents

- [How it works](#how-it-works)
- [Sharing a song](#sharing-a-song)
- [Running locally](#running-locally)
- [Building for production](#building-for-production)
- [Deploying](#deploying)
- [Installing on iPhone/iPad](#installing-on-iphoneipad)
- [Testing offline](#testing-offline)
- [Where your data lives](#where-your-data-lives)
- [Known iOS / PWA limitations](#known-ios--pwa-limitations)
- [Clearing or resetting your library](#clearing-or-resetting-your-library)
- [Project structure](#project-structure)
- [Tech stack](#tech-stack)

---

## How it works

1. **Add Music** opens your device's file picker (backed by the Files app
   on iOS). You pick one or many audio files.
2. The app reads each file's basic tags (or falls back to the filename),
   copies the audio into storage it manages itself, and adds it to your
   library.
3. From there, everything \u2014 browsing, search, playlists, favorites, the
   queue, playback position \u2014 works entirely against local storage. No
   network request is ever required for any of it.

The app cannot reach into Apple's Music library or an arbitrary filesystem
path \u2014 no web app can. The only supported workflow is picking files
explicitly, which is also the most privacy-respecting one: nothing leaves
your device unless you explicitly export a backup file yourself.

## Sharing a song

Tap **Share** from a song's action menu, the multi-select toolbar (long-press
a row to select more than one), or the Now Playing "more options" menu.

Each song is rendered on-device (no network call) into a PNG "song card"
containing its artwork, title, artist, album, genre, year, and duration,
signed with a HIPO Entertainment Co Ltd ownership footer. From there you can:

- **Share to Apps** \u2014 hands the card(s) to the device's native share sheet,
  so you can send them to any installed app (Messages, WhatsApp, Mail,
  AirDrop, etc). Selecting multiple songs shares one image per song.
- **Save Image(s) to Device** \u2014 downloads the PNG(s) directly.
- **Copy Song Details** \u2014 copies the plain-text details (and ownership
  line) to the clipboard.

On browsers without the Web Share API, "Share to Apps" automatically falls
back to saving the image(s) instead.

## Running locally

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

This starts a Vite dev server (prints a local URL, typically
`http://localhost:5173`). Open it in a browser to work on the app. The dev
server also serves a dev-mode service worker so you can test offline
behavior without a full build (see [Testing offline](#testing-offline)).

## Building for production

```bash
npm run build
```

This runs a TypeScript typecheck, then builds the app and the service
worker into `dist/`. Preview the production build locally with:

```bash
npm run preview
```

## Deploying

`dist/` is a static site \u2014 it can be hosted anywhere that serves static
files over HTTPS (required for service workers and most storage APIs to
work): GitHub Pages, Netlify, Vercel, Render, Cloudflare Pages, S3 +
CloudFront, or your own server.

Two things make this app deployable to **any path**, not just a domain
root:

- The Vite `base` is set to `./`, so every built asset reference is
  relative.
- Routing uses a hash-based router (`/#/library/songs`, etc.) instead of
  real paths, so there's no server-side rewrite/fallback rule to configure
  for client-side routes to work on refresh.

So: build, upload the contents of `dist/` to whatever static host you like
(project subpaths like `https://you.github.io/your-repo/` work fine), and
it's live. No environment variables, no server process, no database to
provision.

## Installing on iPhone/iPad

1. Open the deployed site in **Safari** (installation must happen from
   Safari \u2014 other iOS browsers can't add a home-screen PWA with full
   capabilities).
2. Tap the **Share** icon (square with an arrow) in the toolbar.
3. Scroll down and tap **Add to Home Screen**.
4. Confirm the name and tap **Add**.
5. Open the app from the Home Screen icon you just created \u2014 it now
   launches full-screen, without Safari's UI chrome, exactly like a native
   app.

From here, tap **Add Music** to import songs from Files, and you're set.

## Testing offline

However you're testing (dev server, `npm run preview`, or a real deployed
site), the sequence to verify offline behavior is:

1. Load the app once while online, so the service worker installs and the
   app shell gets precached.
2. Import a few songs.
3. Turn on Airplane Mode (or, on desktop, use your browser's DevTools
   "Offline" network throttling option).
4. Fully close and reopen the app (force-quit the installed PWA on iOS, or
   hard-reload the tab on desktop).
5. Confirm: the app still opens, your library is still there, search still
   works, and playback still works \u2014 including resuming the song and
   position you left off on.

Worth testing deliberately, per the acceptance criteria this app was built
against: a large library import, an empty library, invalid/corrupted
files, duplicate files, and storage close to full. Each of these has
explicit, non-crashing handling in the import pipeline and player engine
(see `src/features/import/` and `src/services/audio/player.ts`).

## Where your data lives

Everything is stored using standard browser storage \u2014 conceptually:

- **Song audio files** \u2014 stored in the Origin Private File System (OPFS)
  when the browser supports it (Safari 16.4+ / iOS 16.4+, and most
  current desktop browsers), which avoids loading whole files into memory.
  On older browsers, audio falls back to being stored as Blobs directly in
  IndexedDB.
- **Song metadata, albums, artists, playlists, favorites, play history,
  settings, and playback state** \u2014 IndexedDB.
- **Artwork** \u2014 IndexedDB, as both a small generated thumbnail (for lists)
  and the original embedded image (for the Now Playing screen).

None of this is ever sent to a server. There is no analytics, no
advertising, and no account. See **Settings \u2192 About** in the app itself
for the same summary.

A **library backup** (Settings \u2192 Storage \u2192 Export Library Backup) saves
your playlists, favorites, play history, and settings as a JSON file you
can keep or move to another install of this app. It intentionally does
**not** include the audio files themselves \u2014 browsers can't reliably
bundle potentially many gigabytes of audio into a single downloadable
file, and your original files remain under your control in Files anyway.
Restoring a backup re-links playlists/favorites to your current library by
matching a content fingerprint of each song; anything not yet re-imported
stays out of playlists until you import it again.

## Known iOS / PWA limitations

Built and designed around what iOS Safari/WebKit actually supports today,
rather than pretending otherwise:

- **Background audio & lock-screen controls** use the Media Session API.
  WebKit's support for this has improved a lot but is still narrower than
  a native app's \u2014 behavior can vary by iOS version, and playback can be
  interrupted by the system more aggressively than in a native app. If a
  song stops unexpectedly, reopening the app resumes from the saved
  position.
- **Storage isn't unconditionally permanent.** The app requests
  [persistent storage](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)
  so iOS is less likely to evict your library under disk pressure, but iOS
  doesn't guarantee this the way it might on desktop, and can decline the
  request. The app never claims otherwise \u2014 see the storage note in
  Settings.
- **Embedded metadata parsing** covers MP3 (ID3v2), M4A/MP4/AAC (iTunes
  \"ilst\" atoms), FLAC (Vorbis comments + PICTURE block), and Ogg
  Vorbis/Opus (Vorbis comments, including cover art via
  `METADATA_BLOCK_PICTURE`) \u2014 title, artist, album, album artist,
  genre, year, track/disc number, and embedded cover art all render for
  these formats. Plain WAV and raw (unwrapped) `.aac` streams don't carry
  a tag format this reader supports, so those still fall back to a
  cleaned-up filename unless edited manually (Song menu \u2192 Edit Song Info).
- **Codec support** depends entirely on the browser, not this app. If a
  format won't play, the app tells you clearly rather than pretending to
  support something WebKit doesn't.

## Clearing or resetting your library

**Settings \u2192 Storage \u2192 Clear Library** removes every imported song,
playlist, and favorite from this device. It cannot be undone from within
the app (though your original files in Files are never touched \u2014 only
the app's own copy and its organization are deleted). Export a backup
first if you want to keep your playlists/favorites/history.

To remove a single song instead, use its context menu \u2192 **Remove from
Library**.

## Project structure

```text
src/
  app/            Route definitions and the responsive app shell
  components/     Shared UI (player bar, Now Playing, dialogs, rows, cards\u2026)
  pages/          Route-level screens (Home, Library, Playlist detail\u2026)
  features/
    import/       File validation, dedupe, the import pipeline + provider
    library/      Sorting
    search/       Local instant search
  services/
    storage/      IndexedDB schema, audio/artwork/settings persistence
    audio/        The player engine (wraps a single <audio> element) + shuffle
    metadata/     ID3v2 tag reading + filename fallback
    media-session/ Lock-screen / hardware media key integration
    backup/       Library backup export/import
    pwa/          Service worker registration
  stores/         Zustand stores (library, player, settings)
  hooks/          React hooks (artwork URL loading/caching)
  types/          Shared TypeScript data model
  utils/          Formatting, placeholder art, ambient color sampling
  workers/        The service worker source (sw.ts)
public/
  icons/          App icons (generated, see below)
  manifest.webmanifest
```

## Tech stack

React + TypeScript + Vite, `react-router-dom` (hash-based routing),
`zustand` for shared app state, `idb` as a small promise wrapper around
IndexedDB, and `vite-plugin-pwa` (in `injectManifest` mode, so the actual
service worker logic in `src/workers/sw.ts` is hand-written and fully
under this app's control rather than generated). No UI framework, no
webfonts (the type system intentionally leans on the OS's own system font,
the same choice Apple's own apps make, which also means zero extra
network requests for fonts). No analytics, no ad libraries, no backend.

App icons were generated locally from a simple vector mark (a ring +
center dot motif) rather than sourced from any external service, keeping
icon generation reproducible and dependency-free (see the note at the top
of `public/icons/` \u2014 regenerate with `python3` + Pillow if you change the
design).
