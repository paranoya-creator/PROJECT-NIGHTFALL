# PROJECT NIGHTFALL audio assets

The runtime loads licensed OGG files from `public/audio/OGG/` and keeps procedural fallbacks when a file is missing.

## Verified source pack

The conversation upload `LoFi_Horror_SFX_ALL_OGG.zip` contains 70 OGG files under `OGG/`:
- 8 ambience loops
- 14 object and door effects
- 8 creature/presence sounds
- 10 stingers
- 10 UI sounds
- 20 footsteps across concrete, gravel, metal, wood and paper

The pack was checked as CC0 1.0 and is suitable for commercial use. The expected in-repository paths are:
- `public/audio/OGG/ambience/amb_fluorescent_hum_loop.ogg`
- `public/audio/OGG/footsteps/step_concrete_01.ogg`
- `public/audio/OGG/objects/door_creak_slow_01.ogg`
- `public/audio/OGG/presence/creature_growl_low.ogg`

**Integration status:** the source archive is verified, but the OGG binaries are not yet committed under `public/audio/OGG/`. Until then, the game uses procedural fallback sounds. Do not mark the recorded-audio integration complete until asset validation reports that all referenced files exist.

Do not rename the OGG folders or files: `src/main.js` references their exact paths.
