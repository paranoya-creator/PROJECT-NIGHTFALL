# PROJECT NIGHTFALL asset integration

## Incoming asset packs and runtime targets

- Abyssal Horror: source GLB, approximately 33 MB. Runtime target: `public/assets/creatures/Abyssal_Horror.glb`. The loader in `src/main.js` automatically replaces the procedural creature when the file is present; the fallback remains if it is absent.
- Female NPC: target `public/assets/characters/npc/female/Female_NPC.glb`. Used for the left menu lineup character.
- Male NPC: target `public/assets/characters/npc/male/Male_NPC.glb`. Used for the right menu lineup character.
- Male Survivor: source FBX + textures. After conversion and mobile optimization, target `public/assets/characters/survivor/Survivor.glb`. This is a separate gameplay character asset; it does not replace the menu male NPC automatically.
- 9mm pistol: source FBX + PBR maps. After conversion, target `public/assets/weapons/9mm/9mm.glb`. A hand attachment point, collision, and safe interaction range must be configured before gameplay use.
- Key with Tag: source nested archive + PBR maps. After conversion, target `public/assets/items/key/Key.glb`. A pickup scale, collision volume, and interaction prompt must be configured before gameplay use.
- Nikto: FBX + texture set. Intended marketplace target after rights clearance and conversion: `public/assets/skins/nikto/Nikto.glb`. It must not be publicly distributed or sold unless documented commercial redistribution rights are confirmed.

## NPC nameplates

`src/nameplates.js` creates camera-facing, depth-tested labels. Remote players use their server-provided nickname. The menu NPC lineup has labels above each head. The labels are retained when a procedural NPC is replaced by a GLB model.

## Marketplace rule

Nikto is marked `paid-exclusive`, is never granted by default, and requires a server-side purchase entitlement. A client-side flag alone must never unlock the skin. Price and currency remain unset until the marketplace/payment backend is chosen.

## Important rights check

The Nikto pack is named as a Call of Duty: Modern Warfare II character. Do not sell or publicly distribute this model/texture set unless the user has documented commercial redistribution rights. A marketplace listing does not grant those rights. Use a properly licensed original alternative if rights cannot be established.

## Automated validation

`npm run validate:assets` checks nameplate support, audio fallback diagnostics, and any optional GLB files that have been placed at the targets above. Existing GLBs are checked for the binary glTF 2.0 header, declared file length, JSON chunk, scene nodes, meshes, and a mobile file-size budget. Missing optional models produce warnings because procedural runtime fallbacks are intentional; they are not reported as integrated.

## Validation before calling an asset integrated

Do not claim a model is live until its converted binary is present, loads without errors, and has been checked for materials, rigging, scale, animations, attachment points where relevant, and mobile performance.
