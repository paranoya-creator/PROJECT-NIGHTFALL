# PROJECT NIGHTFALL audio assets

The game audio engine loads OGG files from `/audio/OGG/`.

Install the supplied `PROJECT_NIGHTFALL_AUDIO_ASSETS.zip` by extracting it at the repository root. The archive already contains the `public/audio/OGG/` directory, so the resulting paths must look like:

- `public/audio/OGG/ambience/amb_fluorescent_hum_loop.ogg`
- `public/audio/OGG/footsteps/step_concrete_01.ogg`
- `public/audio/OGG/presence/creature_growl_low.ogg`

The pack is CC0 1.0. Two ambience files in the original upload failed ZIP integrity checks and were intentionally excluded; the game uses the remaining valid assets and does not request those damaged files.

Do not rename the OGG folders or files: `src/main.js` references their exact paths.
