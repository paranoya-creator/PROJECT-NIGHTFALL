# PROJECT NIGHTFALL — by Last Win

Browser-based first-person survival horror built with Three.js, Vite, WebGL and Socket.IO. The project targets Android/iOS browsers and desktop browsers. No Unity or native editor is required for the current web build.

## Run locally

Requirements: Node.js 20+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

To run the multiplayer backend in a second terminal:

```bash
cp .env.example .env
npm run server
```

The backend listens on port 3000 by default. In the game's multiplayer lobby, enter the backend URL, create a room or join with its room code. The host can start a test match with 2+ players; a full 8-player room starts when everyone is ready. SOLO MISSION launches the original single-player story.

## Controls

- WASD / arrow keys: move.
- Mouse or touch drag: look around.
- F: flashlight.
- E: contextual interaction (relays, terminals, keycard, capsule, locker, treatment).
- Shift: sprint.
- Space / on-screen STRUGGLE: escape a creature grab.
- Touch: on-screen joystick, flashlight and contextual action controls.

## Current playable content

Mission 01 is a walkable research facility with an archive, generator room, decontamination airlock, specimen observation bay and medical bay. It includes:

- Three separate relay puzzles: circuit routing, voltage calibration and breaker sequence.
- Archive and specimen incident records.
- An access card, one-use medical kit and hiding locker.
- A creature that investigates sound, pursues, reacts to direct flashlight exposure, grabs the player and can be escaped through a timed QTE.
- Injury states and a phone-friendly treatment mini-game.
- Dr. Mikhail's cryogenic rescue, dialogue, sacrifice sequence and mission ending.
- Mobile rendering quality adjustment, touch movement, flashlight controls and generated fallback audio.

Progress is session-only by design. There is no gameplay save system.

## Multiplayer status

The Socket.IO backend supports up to 8 players in one room: one Killer and up to seven Survivors. The current playable multiplayer map is **Research Facility 01**; other map names are not offered until their levels exist.

The following parts are server-authoritative and covered by the multiplayer integration test:

- Room creation/joining, ready state, private role assignment and player snapshots.
- Validated player movement and Killer melee range/cooldown.
- Shared completion of all three facility relays.
- Shared access-card collection and exit unlock conditions.
- Dr. Mikhail rescue and sacrifice state.
- Server-validated Survivor escape at the exit.

The browser client receives shared objective updates and applies them to the facility scene. The solo creature AI, grab QTE, injuries, medical treatment and detailed creature animation are still local client systems; they are not yet fully replicated across players. The Killer is currently represented by a player avatar with a melee action, not a fully controllable monster character. Spatial voice chat, reconnect recovery and persistent accounts are not implemented.

The server currently stores rooms in memory. Before public launch, add a shared session store for multiple instances, authentication, rate limiting, reconnect recovery, monitoring and moderation protections.

## Multiplayer server configuration

Deploy the repository with Node.js 20+ and set the service start command to `npm run server`.

- `PORT`: provided by the host (default 3000).
- `CLIENT_ORIGIN`: comma-separated allowed browser origins, e.g. `https://your-game.example`.
- `PUZZLE_CODE`: retained for legacy puzzle events; the current facility relay puzzles are validated by the server's objective events.

The server exposes `/`, `/health` and `/rooms`. Use HTTPS/WSS in production.

## Tests

```bash
npm run validate:assets
npm run build
npm run test:multiplayer
npm run test:smoke
```

GitHub Actions runs the build, asset validation, browser smoke test and multiplayer integration test on pushes to `main`.

## Preview

The GitHub Pages workflow builds and publishes the browser client when Pages is configured to use **GitHub Actions**. The multiplayer backend is a separate service and must be deployed independently; a static Pages preview alone does not provide online multiplayer.

The browser client includes an installable PWA manifest and an offline app-shell cache. On Android, open the published game in Chrome and choose **Install app** or **Add to Home screen** from the browser menu. The first visit must finish loading while online so the app shell and assets can be cached. Offline mode does not provide multiplayer; online rooms still require the separately hosted Socket.IO server.

## Asset and release notes

- The creature GLB and character/prop archives are staged for integration; a model is not considered active in-game until its optimized file is present under `public/assets` and the asset validator confirms it.
- The Nikto character is a prototype reference only. Do not publish or sell it unless commercial-use rights are confirmed.
- No claim of Android APK availability is made. The current deliverable is a browser game; a mobile package requires a separate wrapper and device testing.

**A Last Win Production**
