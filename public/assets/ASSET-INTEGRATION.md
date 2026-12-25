# PROJECT NIGHTFALL asset integration

## Incoming asset packs

- Abyssal Horror: source GLB, 33.5 MB. Runtime target: `public/assets/creatures/Abyssal_Horror.glb`. The loader in `src/main.js` automatically replaces the procedural creature when the file is present; the fallback remains if it is absent.
- Nikto: FBX + texture set. Intended as paid-exclusive marketplace skin only. Target after conversion: `public/assets/skins/nikto/Nikto.glb`.
- Male Survivor: FBX + textures. Needs FBX-to-GLB conversion and mobile texture optimization before it can replace the procedural male NPC.
- 9mm pistol: FBX + PBR maps. Needs GLB conversion and a verified hand/weapon attachment point.
- Key with Tag: nested FBX + PBR maps. Needs GLB conversion and pickup-scale/collision setup.

## NPC nameplates

`src/nameplates.js` creates camera-facing, depth-tested labels. Remote players use their server-provided nickname. The menu NPC lineup has labels above each head.

## Marketplace rule

Nikto is marked `paid-exclusive`, is never granted by default, and requires a server-side purchase entitlement. A client-side flag alone must never unlock the skin. Price and currency remain unset until the marketplace/payment backend is chosen.

## Important rights check

The Nikto pack is named as a Call of Duty: Modern Warfare II character. Do not sell or publicly distribute this model/texture set unless the user has documented commercial redistribution rights. A marketplace listing does not grant those rights. Use a properly licensed original alternative if rights cannot be established.

## Validation

Do not claim a model is live until its converted binary is present, loads without errors, and has been checked for materials, rigging, scale, animations, and mobile performance.
