# PROJECT NIGHTFALL — by Last Win

Browser-based first-person 3D horror prototype using Three.js and Vite.

## Run locally
- Install Node.js 20+
- Run `npm install`
- Run `npm run dev`
- Open the local URL printed by Vite

## Controls
- WASD / arrow keys: move
- Mouse: look around
- F: toggle flashlight
- E: activate a relay, read a terminal record, or open Dr. Mikhail's cryogenic capsule
- Touch: tap the on-screen contextual interaction prompt
- Shift: move faster
- Space / repeated STRUGGLE button taps: break free from a creature grab
- Touch: drag to look and use the on-screen joystick to move

## Current scope
The repository contains the first playable 3D environment foundation: an industrial research-facility corridor with five connected, walkable side rooms (an archive, a generator maintenance room, a keycard-secured decontamination airlock, a specimen observation bay, and an abandoned medical bay), two interactable research terminals with recoverable incident and specimen-behaviour reports, Dr. Mikhail sealed inside an interactive cryogenic capsule, capsule-opening animation, dialogue, a daughter-photo story beat and an expanded timed creature-attack/sacrifice sequence, contextual interaction prompts, atmospheric lighting, fog, flashlight, first-person movement with a visible animated flashlight prop, mobile controls, a stalking creature, procedural creature animation, flashlight-based freezing, a proximity scare event, three interactive power-relay puzzles (circuit routing, voltage calibration, and breaker-sequence override), archive and observation-log interactions, an exit gate, framed archive artwork (including one reserved frame for creator-supplied art), a glass specimen containment display, a damaged medical gurney, an animated ceiling ventilation fan, unstable medical-bay lighting and alarm flicker, and locally generated ambient/footstep/heartbeat audio.

The first mission now includes four optional mini-tasks: recover two specimen vials, retrieve a field recorder, and restore the medical monitor. A task counter tracks completion for the current session only. When a sound is heard, the creature travels to the sound's recorded position, pauses to scan the area, then resumes hunting if the player is still exposed. The creature now reacts to player footsteps as well as loud actions: walking is quieter with a shorter hearing radius, while sprinting is louder and can attract it from farther away. It investigates the recorded sound location instead of instantly locking onto the player. Its navigation now routes between the corridor and the archive, generator room, decontamination airlock, specimen observation bay, and medical bay through their door openings instead of steering directly through the side-room walls. Opening Mikhail's cryogenic capsule, activating a power relay, restoring the medical monitor, or collecting an optional task can also alert it within the corresponding hearing radius. When the player hides in the archive locker, it approaches the locker and spends longer searching while scanning the room before giving up. Leaving the locker during an active search resumes pursuit; opening the locker after a quiet period can still alert a nearby creature through the door noise. After escaping, injuries now have three severities: a medical-kit-assisted escape causes a light wound, an escape without a kit causes a medium wound, and repeated damage can cause a severe wound. Injured players move more slowly and must reach the medical bay to use a phone-friendly treatment mini-game: clean the wound, stitch it when needed, apply bandages, and stabilize the patient. The procedure has shorter paths for light and medium injuries and a full four-stage operation for severe injuries. Starting treatment creates noise that may draw the creature toward the medical bay. The current build implements this as a single-player treatment flow; physically carrying another player, assigning a teammate to guard the door, and synchronized co-op treatment depend on the multiplayer system, which is not yet implemented. The creature can now grab the player; repeatedly press Space or tap STRUGGLE 12 times within 5.2 seconds to escape. A successful escape now physically knocks the creature backward into a brief stagger instead of instantly teleporting it to its waiting position. The creature now performs a reaching/lunging grab pose with camera shake and layered impact sounds. Escaping costs 25 health (10 if a medical kit is still available, which is consumed). Health starts at 100%; failing the timed struggle or reaching zero ends the run in a downed state. These are single-player prototype rules, not yet network-synchronized for co-op. The first mission also includes a small inventory: an access card hidden in the archive and a one-use medical kit in the treatment bay, and a hiding locker in the archive where the player can break line of sight; if the creature was nearby, it searches the archive entrance and locker before giving up, and leaving during the search resumes pursuit. Each of the three power relays now requires its own phone-friendly puzzle: align circuit nodes, balance voltage regulators, or repeat the emergency breaker sequence. Incorrect breaker inputs reset the sequence and can make noise that attracts the creature. The exit requires all three solved relays and the access card. After Mikhail's scripted sacrifice, reaching the open exit completes Mission 01 and displays an ending screen with a return-to-title/restart action. A walkable decontamination airlock has also been added on the east side of the generator wing, with an airlock frame, wash tank, bench, ceiling fan, and warning light. Its sliding security door unlocks when the player retrieves the access card from the archive. The medical kit reduces damage from one successful creature escape. Sprinting creates a larger sound-detection radius and makes the creature pursue faster. These are prototype mechanics and are reset when the session ends.

The title screen now leads into a staged opening sequence: a group approaches the facility, a metallic scrape is heard, the view shifts to a dark corridor, eyes appear, the doors slam, and shadow silhouettes rush forward before control begins. This is a stylized 2D cinematic overlay with generated sound cues, not a fully animated 3D cutscene. No gameplay progress is saved by design; each session starts from the beginning. This is an early prototype, not the finished game. A multiplayer backend foundation for up to 8 players is now present; spatial voice chat, fully replicated co-op mission logic, and the remaining facility levels are not implemented yet. Inventory currently includes an archive access card and one emergency medical kit. The archive locker is a temporary hiding mechanic; the creature stops pursuing while the player remains inside. Persistent gameplay saving is intentionally not included; every new session starts fresh. Public hosting is not implemented yet. The Mikhail capsule release and sacrifice are scripted single-player story events with procedural character posing and camera shake, not motion-captured character animation. The current creature behavior is an early prototype, not a full adaptive AI system. The relay objective is a first single-player mission slice; it does not yet include multiplayer synchronization or persistent progress.

## Preview publishing
A GitHub Pages deployment workflow is configured at `.github/workflows/pages-preview.yml`. After the repository's Pages publishing source is set to **GitHub Actions**, pushes to `main` publish the preview automatically; a maintainer can also start it manually from **Actions → Publish Nightfall Preview → Run workflow**. The resulting page URL is shown in the completed deployment run.

The first public preview is intended for browser testing on desktop and Android phones. It is not an Android APK. An installable Android package can be prepared later with a separate mobile wrapper after the web build has been tested on real devices.

**A Last Win Production**


## Creature awareness

The flashlight can stop the creature while it is either pursuing the player or investigating a sound, but only when the beam is aimed at it with a clear line of sight. Facility walls block the beam. When the light is lowered or switched off, the creature resumes the same behaviour it had before being interrupted. Touch controls include an on-screen flashlight toggle and a hold-to-run button; mobile rendering uses a lighter graphics profile to improve performance on phones.


## Multiplayer foundation (1 Killer vs. up to 7 Survivors)

The browser client now includes a Socket.io lobby. The multiplayer server is a separate Node.js process so the existing Three.js solo mission remains available.

### Run locally

Terminal 1 — install dependencies and start the web client:

```bash
npm install
npm run dev
```

Terminal 2 — start the multiplayer backend:

```bash
cp .env.example .env
npm run server
```

Run the multiplayer integration checks with `npm run test:multiplayer`.

Open the Vite URL, select **ИГРАТЬ**, then enter the backend URL (normally `http://localhost:3000`). Create a room or join using its 8-character code. The host can force-start a test match with 2 or more players; a full room starts automatically when all 8 players are ready. **SOLO MISSION** keeps the original single-player story available.

### Server deployment

Deploy the repository with Node.js 20+ and set the service start command to `npm run server`. Configure:

- `PORT` — provided by the hosting platform (default 3000).
- `CLIENT_ORIGIN` — comma-separated allowed browser origins, e.g. `https://your-game.example`.
- `PUZZLE_CODE` — server-side puzzle answer (default NIGHTFALL).

The server exposes `/health`, `/`, and `/rooms`. Use HTTPS/WSS in production.

### Multiplayer scope and integration notes

- Lobby, 8-map voting, host force-start, automatic 8-ready start, private role assignment, validated melee distance/cooldown, item/objective events, escape gate checks, win conditions, and 25 TPS snapshots are implemented.
- Client position updates are rate-limited and distance-checked by the server; this is a guarded prototype synchronization layer, not a complete authoritative physics engine. Production movement should move to server-simulated input/velocity plus map collision/nav data.
- The eight map entries currently use adapter spawn/object coordinates. They must be replaced with each authored level's real Three.js world coordinates before those maps are playable.
- The current client synchronizes player transforms and exposes item/puzzle/escape network calls. The existing single-player mission's scripted monster, relay puzzles, inventory, and ending have not yet been converted into replicated co-op mechanics. Killer attacks are sent to the server when the Killer clicks a nearby networked player.
- Rooms are in process memory. Use Redis or another shared adapter before running multiple server instances. Add account authentication, reconnect/session recovery, rate limiting, and persistent moderation controls before public release.
- The solo mission is intentionally preserved and no gameplay save system has been added.
