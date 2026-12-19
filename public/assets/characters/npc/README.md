# NIGHTFALL NPC character assets

Expected runtime paths:

- `public/assets/characters/npc/female/Female_NPC.glb`
- `public/assets/characters/npc/male/Male_NPC.glb`

The Vite app loads these files through Three.js GLTFLoader. Each model is normalized to approximately 1.86 m, its meshes cast/receive shadows, and the first idle/stand animation (or first available clip) is played. If a file is absent or fails to load, the existing procedural character remains visible.

## Source assets received

- Female NPC: `2_5273912517398145707.glb` (13,261,824 bytes)
- Male NPC: `2_5273912517398145705.glb` (12,351,912 bytes)

The original GLB files are available as conversation/library uploads, but have not yet been copied into this repository. Do not replace either file with an empty placeholder or Git LFS pointer. Copy the actual binary files to the paths above to activate the real rigs in-game.

## Integration notes

- Menu cast: female rig in the left position, male rig in the right position.
- Existing procedural characters are retained as offline/load-failure fallbacks.
- Dr. Mikhail's story scene remains separate and unchanged pending a compatible male rig/animation pass.
- Validate on desktop and Android after the actual GLBs are present.
