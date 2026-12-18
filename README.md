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
The repository contains the first playable 3D environment foundation: an industrial research-facility corridor with three connected, walkable side rooms (an archive, a specimen observation bay, and an abandoned medical bay), two interactable research terminals with recoverable incident and specimen-behaviour reports, Dr. Mikhail sealed inside an interactive cryogenic capsule, capsule-opening animation, dialogue, a daughter-photo story beat and an expanded timed creature-attack/sacrifice sequence, contextual interaction prompts, atmospheric lighting, fog, flashlight, first-person movement with a visible animated flashlight prop, mobile controls, a stalking creature, procedural creature animation, flashlight-based freezing, a proximity scare event, three power-relay objectives, archive and observation-log interactions, an exit gate, framed archive artwork (including one reserved frame for creator-supplied art), a glass specimen containment display, a damaged medical gurney, an animated ceiling ventilation fan, unstable medical-bay lighting and alarm flicker, and locally generated ambient/footstep/heartbeat audio.

The first mission now includes four optional mini-tasks: recover two specimen vials, retrieve a field recorder, and restore the medical monitor. A task counter tracks completion for the current session only. When a sound is heard, the creature travels to the sound's recorded position, pauses to scan the area, then resumes hunting if the player is still exposed. The creature now reacts to player footsteps as well as loud actions: walking is quieter with a shorter hearing radius, while sprinting is louder and can attract it from farther away. It investigates the recorded sound location instead of instantly locking onto the player. Its navigation now routes between the corridor and the archive, specimen observation bay, and medical bay through their door openings instead of steering directly through the side-room walls. Opening Mikhail's cryogenic capsule, activating a power relay, restoring the medical monitor, or collecting an optional task can also alert it within the corresponding hearing radius. When the player hides in the archive locker, it approaches the locker and spends longer searching while scanning the room before giving up. Leaving the locker during an active search resumes pursuit; opening the locker after a quiet period can still alert a nearby creature through the door noise. The creature can now grab the player; repeatedly press Space or tap STRUGGLE 12 times within 5.2 seconds to escape. The creature now performs a reaching/lunging grab pose with camera shake and layered impact sounds. Escaping costs 25 health (10 if a medical kit is still available, which is consumed). Health starts at 100%; failing the timed struggle or reaching zero ends the run in a downed state. These are single-player prototype rules, not yet network-synchronized for co-op. The first mission also includes a small inventory: an access card hidden in the archive and a one-use medical kit in the treatment bay, and a hiding locker in the archive where the player can break line of sight; if the creature was nearby, it searches the archive entrance and locker before giving up, and leaving during the search resumes pursuit. The exit requires all three power relays and the access card. The medical kit reduces damage from one successful creature escape. Sprinting creates a larger sound-detection radius and makes the creature pursue faster. These are prototype mechanics and are reset when the session ends.

The title screen now leads into a staged opening sequence: a group approaches the facility, a metallic scrape is heard, the view shifts to a dark corridor, eyes appear, the doors slam, and shadow silhouettes rush forward before control begins. This is a stylized 2D cinematic overlay with generated sound cues, not a fully animated 3D cutscene. No gameplay progress is saved by design; each session starts from the beginning. This is an early prototype, not the finished game. Multiplayer for up to 8 players, spatial voice chat, and the remaining facility levels are not implemented yet. Inventory currently includes an archive access card and one emergency medical kit. The archive locker is a temporary hiding mechanic; the creature stops pursuing while the player remains inside. Persistent gameplay saving is intentionally not included; every new session starts fresh. Public hosting is not implemented yet. The Mikhail capsule release and sacrifice are scripted single-player story events with procedural character posing and camera shake, not motion-captured character animation. The current creature behavior is an early prototype, not a full adaptive AI system. The relay objective is a first single-player mission slice; it does not yet include multiplayer synchronization or persistent progress.

**A Last Win Production**
