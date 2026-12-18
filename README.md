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
- E: activate a relay, read a terminal record, or rescue Dr. Mikhail
- Touch: tap the on-screen contextual interaction prompt
- Shift: move faster
- Touch: drag to look and use the on-screen joystick to move

## Current scope
The repository contains the first playable 3D environment foundation: an industrial research-facility corridor with three connected, walkable side rooms (an archive, a specimen observation bay, and an abandoned medical bay), two interactable research terminals with recoverable incident and specimen-behaviour reports, Dr. Mikhail as a rescuable researcher NPC with dialogue, a daughter-photo story beat and a scripted creature-attack/sacrifice sequence, contextual interaction prompts, atmospheric lighting, fog, flashlight, first-person movement with a visible animated flashlight prop, mobile controls, a stalking creature, procedural creature animation, flashlight-based freezing, a proximity scare event, three power-relay objectives, archive and observation-log interactions, an exit gate, framed archive artwork (including one reserved frame for creator-supplied art), a glass specimen containment display, a damaged medical gurney, an animated ceiling ventilation fan, unstable medical-bay lighting and alarm flicker, and locally generated ambient/footstep/heartbeat audio.

The title screen now leads into a staged opening sequence: a group approaches the facility, a metallic scrape is heard, the view shifts to a dark corridor, eyes appear, the doors slam, and shadow silhouettes rush forward before control begins. This is a stylized 2D cinematic overlay with generated sound cues, not a fully animated 3D cutscene. No gameplay progress is saved by design; each session starts from the beginning. This is an early prototype, not the finished game. Multiplayer for up to 8 players, spatial voice chat, further facility areas, inventory, persistent gameplay saving is intentionally excluded; every new session starts fresh. Public hosting is not implemented yet. The Mikhail rescue and sacrifice sequence is a scripted single-player story event with procedural character posing, not motion-captured character animation. The current creature behavior is an early prototype, not a full adaptive AI system. The relay objective is a first single-player mission slice; it does not yet include multiplayer synchronization or persistent progress.

**A Last Win Production**
