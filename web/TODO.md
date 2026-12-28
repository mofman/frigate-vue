# Frontend rebuild: Vue 3 + modern CSS

Tracks the move from the React/Tailwind frontend to Vue. The core viewing
experience (dashboard, unified camera view, review) comes first. Everything
else is in the backlog at the bottom.

Legend: `[x]` done, `[ ]` to do, `[~]` partly done (see note).

## Phase 0: Scaffold and integration

- [x] Vite + Vue 3 + TypeScript (`vue-tsc`), ESLint (`eslint-plugin-vue`), Prettier
- [x] Same dev proxy table and `PROXY_HOST` workflow as before
- [x] `/BASE_PATH/` build so nginx ingress rewriting keeps working
- [x] Dockerfile web build step updated (no Monaco workers)
- [x] CI script names kept (`lint`, `build`, `e2e:build`, `e2e`, `i18n:extract:ci`)
- [x] Self-hosted fonts (Inter, JetBrains Mono): no CDN calls from an NVR

## Phase 1: Design system and shell

- [x] Tokens from the redesign template in `src/styles/tokens.css`, no raw colors in components
- [x] Cascade layers, reset, focus ring, reduced motion
- [x] UI kit: IconButton, OverlayButton, SegmentedToggle, CountPill, StatusDot, DetectionTag, SnapshotBadge, PopoverMenu (Popover API), MenuItem, ToggleSwitch, LoadingSpinner, SkeletonBlock, EmptyState
- [x] Shell: rail sidebar that becomes a bottom tab bar on phones, page header, status bar with CPU / GPU / storage / uptime and health
- [x] Account menu with logout
- [ ] Language picker in the account menu
- [ ] Light theme (tokens are ready for a `[data-theme]` override)

## Phase 2: Data layer

- [x] fetch wrapper with CSRF header, credentials and login redirect
- [x] `useQuery` stale-while-revalidate cache that keeps previous data on key change
- [x] Single `/ws` connection with camera_activity expansion and topic subscriptions
- [x] Camera activity (objects, motion, enabled, offline) and feature toggles over ws
- [x] i18n via i18next reusing `public/locales`, plus `npm run i18n:check`
- [ ] Respect `ui.time_format` / `ui.date_style` everywhere (done for times, not dates)

## Phase 3: Players

- [x] MSE session ported from the React player (codec negotiation, buffering, catch-up rate, stall detection, reconnect)
- [x] WebRTC session
- [x] jsmpeg session (canvas sized by CSS, no resize observer)
- [x] Refcounted live stream pool with linger, park and resume
- [x] Transport fallback chain MSE > WebRTC > jsmpeg without unmounting
- [x] HLS recording player that only rebuilds its source when a seek leaves the loaded window
- [x] Two-way talk (microphone backchannel over WebRTC)
- [x] Playback speed, volume, snapshot and picture in picture on the recording bar
- [ ] Recording playback quality picker (main / sub / auto)
- [x] Player stats overlay
- [x] Record now (on demand event), snapshot download, admin camera switches in the settings menu
- [ ] Live transcription overlay

## Phase 4: Dashboard

- [x] Fit-all grid sized so every camera is visible, scrolling list mode
- [x] Smart streaming (still image until activity, then live) and always-on mode
- [x] Tile overlay: status dot, name, clock, detection chips, snapshot / record / expand
- [x] Recent activity panel, becomes a thumbnail strip on tablets
- [x] Tile expands into the camera view with a View Transition, reusing its live stream
- [x] Camera groups (picker, ?group= links, admin create / edit / delete)
- [x] Tile menu: camera power, tile audio, stats, notification snoozing
- [ ] Drag to reorder groups and tiles
- [ ] Birdseye tile
- [ ] Drag to reorder / custom layouts

## Phase 5: Unified camera view and seamless switching

- [x] CameraStage: persistent live, recording and preview layers, never unmounted
- [x] Frame hold: the current frame freezes on screen until the next layer has painted
- [x] Fixed stage geometry from the camera config, no layout shift between sources
- [x] Live stays warm for 60s after leaving it, so returning to live is a resume
- [x] Recordings pre-attached while live, so the first scrub back is a seek
- [x] Live / recording hysteresis, mode decided once on release instead of on every drag move
- [x] Live edge measured against now and the latest recording, not a stale window end
- [x] Recordings that catch up to the edge hand over to live automatically
- [x] Camera switching inside the view keeps the page mounted and the timestamp
- [x] Canvas timeline: motion, recording gaps, review spans, ticks; hourly cached data
- [x] Playhead dragging with auto-scroll, tap to seek on touch, zoom levels
- [x] Timeline follows the playhead on a hold line (track slides beneath it), scrolling detaches, jump pill to return; clicks land exactly, edge auto-scroll only while dragging
- [x] Keyboard: space, left / right arrows, L for live, F for fullscreen
- [x] Stage controls: play / pause / skip, jump to live, detect / record / snapshot toggles, mute, stream picker, low bandwidth, background play, fullscreen
- [x] Camera strip follows the stage: smart live thumbnails while live, preview frames at the same moment while playing or scrubbing a recording
- [x] Date range beyond the last 24 hours
- [x] Export and share-timestamp actions
- [x] Export selection on the timeline: draggable start / end grips, export bar with presets, name, stream and extra cameras, preview loop, E / I / O keys, one-click export of a review item
- [x] Timeline / Events / Detail side panel
- [ ] Debug replay
- [x] PTZ controls (pad, presets, click and box zoom, keyboard)
- [ ] Pinch / wheel zoom on the stage

## Phase 6: Review

- [x] Alerts / detections tabs with unreviewed counts
- [x] Camera filter, show reviewed toggle, mark all reviewed
- [x] Cards grouped by day with hover preview clips and infinite scroll
- [x] Opening a card plays it in the camera view
- [x] Label and zone filters (camera view and dashboard activity)
- [ ] Motion review tab
- [ ] Multi-select with bulk actions

## Phase 7: Auth

- [x] Login page (`/login`) and return to the original page afterwards
- [ ] First time login help text

## Phase 8: Tests

- [x] Unit tests: VOD seek mapping, live / recording hysteresis, grid layout, query keys
- [x] E2E (desktop and mobile): dashboard, camera view, review, shell
- [x] E2E with real media (ffmpeg fixtures, fake go2rtc MSE): asserts no frame without content during switches, no layout shift, one live connection across live > recording > live, tile handoff without reconnecting
- [ ] Verify against a real Frigate server: run `PROXY_HOST=<host>:5000 npm run dev` and work through the checklist below

### Manual checklist against a live server

- [ ] Dashboard tiles go live on activity and hover; "Always" keeps them live
- [ ] Opening a tile is instant and keeps playing (no spinner)
- [ ] Scrub back an hour, play, then press Live: no black frame either way
- [ ] Leave the view on recent footage for several minutes: no periodic flash
- [ ] Switch cameras while viewing a recording: same moment on the new camera
- [ ] Phone layout: tab bar, stage, timeline, review cards
- [ ] Behind auth (port 8971): login, redirect back, logout

## Phase 9: Admin pages (system, logs, config editor)

Reached from the account menu (admins only); the status bar chips link to
the matching System tab. All three routes are admin only and lazy loaded.

- [x] Account menu: Health and Metrics, Logs, Configuration Editor, Restart Frigate
- [x] Restart: confirm dialog, then a waiting overlay that polls `/api/version` and reloads (60s fallback)
- [x] Status bar CPU / GPU / storage chips and the health label link to `/system#general`, `#storage`, `#health`
- [x] Admin route guard (`meta.admin`), viewers go back to the dashboard
- [x] Config editor on CodeMirror 6: YAML highlighting from the code tokens, schema validation / hover / completion (`codemirror-json-schema`), Mod-S saves
- [x] Save, Save and restart, Copy; the server's validation message shows above the editor; safe mode validates on load
- [x] Unsaved changes guard (route leave and tab close)
- [x] Config editor chunk kept lean: the schema library's markdown-it + shiki renderer is swapped for `components/config/schemaMarkdown.ts` in `vite.config.ts` (about 220 kB gzip, lazy, was 300)
- [x] System tabs in the URL hash, visited tabs stay mounted, live points from the `stats` topic on top of `/stats/history`
- [x] Own SVG charts (`components/charts`): threshold bars, multi line chart with hover readout, usage bar. No chart library
- [x] General: detectors, GPUs / NPUs, other processes; vainfo / nvidia-smi dialog
- [x] Storage: recordings, cache and shm, shm frame lifetime and size warning, per camera table with main / sub stream split
- [x] Cameras: overall and per camera fps and CPU, connection quality, ffprobe dialog
- [x] Enrichments: inference time and rate per enrichment
- [x] Health: registry notices (acknowledge, mute, hidden list, show all again, severity filter) and the hardware pane (detection, hwaccel, enrichments, camera connections, re-check)
- [x] Logs: frigate / go2rtc / nginx in the hash, last 200 lines then a live stream, older lines on scroll up, level filter, copy, download, line details
- [x] Health: browser side config checks, from the settings section messages flagged `health`
- [ ] Health: stream checks (ffprobe every camera; the stream rules are now in `utils/streamIssues.ts`)
- [ ] Cameras: keyframe analysis in the probe dialog
- [ ] Logs: websocket message feed tab
- [ ] Status bar notices summary (the old bar listed active notices)

## Phase 10: Settings

At `/settings?page=<id>&camera=<name>`. Admins get every page, viewers only UI
settings and Notifications.

- [x] Config logic in `src/settings/` (diffs, overrides, section configs, validation), framework free and unit tested
- [x] Schema driven form (`components/settings/form`) for all global, camera, system and enrichment sections
- [x] Drafts survive moving between pages; Save, Undo, Save all with a preview, Reset, leave guard
- [x] Masks and zones (SVG editor), motion tuner, camera management with clone and delete, profiles
- [x] Users, roles, go2rtc streams, triggers, UI settings, Frigate+, media sync, region grid
- [x] Links from the rail, the phone account menu, Explore and Health
- [ ] UI settings: custom dashboard layouts with import / export (the dashboard has no custom layouts yet)
- [ ] Verify against a real Frigate server. Back up `config.yml`, change a global value, a camera override, a zone and a user, then compare the YAML

## Backlog: pages not yet rebuilt

These were removed with the React app and can be recovered from git history
(`git show 8d4e6b52d:web/src/...` is the last commit with the React app).
Those with a sidebar slot show as disabled items until they land.

- [x] Explore: label summary, results grid with date and offset paging, filters in the URL, typed `key:value` search, saved searches, semantic and similarity search, multi-select delete, object dialog (details, editing, regenerate, transcription, attributes, Frigate+), Tracking Details (clip, timeline, overlay, annotation offset)
  - [x] Add Trigger
  - [ ] Debug Replay action (needs the replay page)
  - [x] Create Object Mask from a tracking step
  - [ ] Camera groups in the camera filter
- [x] Exports (list grouped by case, live job progress, play, download, share, rename, delete)
  - [ ] Case management: create, edit, delete, move exports between cases
- [x] Settings: see Phase 10
- [ ] Face library, classification models
- [ ] Chat
- [ ] Debug replay, motion search
- [x] Setup wizard: first run flow at `/setup` (account, cameras, detector, hwaccel, recording, restart) and the Add Camera wizard (ONVIF probe or brand url, stream roles, live validation)
  - [ ] Add Camera: estimated bandwidth readout (live sessions do not report bandwidth yet)
  - [x] Add Camera entry point in Settings
