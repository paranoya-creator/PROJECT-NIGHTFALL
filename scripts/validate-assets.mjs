import fs from 'node:fs';
import path from 'node:path';

const source=fs.readFileSync('src/main.js','utf8');
if(!source.includes('function playProceduralSfx')) throw new Error('Procedural audio fallback is missing.');
if(!source.includes('playerFootstepTimer')) throw new Error('Player footstep timer isolation is missing.');
if(!source.includes('Audio asset failed')) throw new Error('Audio loading diagnostics are missing.');
if(!source.includes('scareCreature3D.clear()')||!source.includes('scareCreature3D.add(scareModel)')) throw new Error('Loaded creature is not synchronized with the jumpscare clone.');
if(!source.includes('Abyssal Horror GLB loaded and scare clone synchronized.')) throw new Error('Creature GLB synchronization diagnostic is missing.');
if(!fs.existsSync('src/nameplates.js')) throw new Error('Nameplate module is missing.');
const nameplates=fs.readFileSync('src/nameplates.js','utf8');
for(const required of ['createNameplate','depthTest:true','setLabel']) {
  if(!nameplates.includes(required)) throw new Error('Nameplate regression: missing '+required);
}

const map=source.match(/const audioFiles=\{([\s\S]*?)\n\};/);
if(!map) throw new Error('Audio manifest was not found in src/main.js');
const requiredAudio=new Set([...map[1].matchAll(/'([^']+\.ogg)'/g)].map(match=>match[1]));
for(const surface of ['concrete','gravel','metal','wood','paper']){
  for(let variant=1;variant<=4;variant++) requiredAudio.add(`footsteps/step_${surface}_${String(variant).padStart(2,'0')}.ogg`);
}
const missingAudio=[...requiredAudio].filter(file=>!fs.existsSync(path.join('public/audio/OGG',file)));
if(missingAudio.length){
  console.warn(`[NIGHTFALL] Optional bundled OGG pack is incomplete (${missingAudio.length} files missing). Runtime procedural fallbacks remain enabled. First missing files: ${missingAudio.slice(0,8).join(', ')}`);
}else{
  console.log(`Audio validation passed: ${requiredAudio.size} referenced OGG assets exist.`);
}

// Every optional model is validated as a real binary glTF before it can be
// considered integrated. Missing packs are warnings because runtime fallbacks
// intentionally keep the game playable while the owner prepares the assets.
const models=[
 ['female NPC','public/assets/characters/npc/female/Female_NPC.glb',24],
 ['male NPC','public/assets/characters/npc/male/Male_NPC.glb',24],
 ['Abyssal Horror','public/assets/creatures/Abyssal_Horror.glb',60],
 ['male survivor','public/assets/characters/survivor/Survivor.glb',32],
 ['9mm pistol','public/assets/weapons/9mm/9mm.glb',12],
 ['key with tag','public/assets/items/key/Key.glb',12]
];
function validateGLB(label,file,maxMB){
  if(!fs.existsSync(file)){
    console.warn(`[NIGHTFALL] Optional model not integrated yet: ${file}`);
    return;
  }
  const bytes=fs.readFileSync(file);
  if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF') throw new Error(`Invalid ${label} GLB header: ${file}`);
  if(bytes.readUInt32LE(4)!==2) throw new Error(`Unsupported ${label} GLB version: ${file}`);
  if(bytes.readUInt32LE(8)!==bytes.length) throw new Error(`GLB length header mismatch: ${file}`);
  if(bytes.length>maxMB*1024*1024) throw new Error(`${label} GLB exceeds mobile budget of ${maxMB} MB: ${file}`);
  const jsonLength=bytes.readUInt32LE(12);
  const jsonType=bytes.toString('ascii',16,20);
  if(jsonType!=='JSON'||jsonLength<2||20+jsonLength>bytes.length) throw new Error(`Malformed ${label} GLB JSON chunk: ${file}`);
  let document;
  try{document=JSON.parse(bytes.toString('utf8',20,20+jsonLength).trim());}
  catch{throw new Error(`Invalid ${label} GLB JSON: ${file}`);}
  if(!document.asset?.version?.startsWith('2.')) throw new Error(`GLB asset version is not 2.x: ${file}`);
  if(!Array.isArray(document.nodes)||document.nodes.length===0) throw new Error(`${label} GLB has no scene nodes: ${file}`);
  if(!Array.isArray(document.meshes)||document.meshes.length===0) throw new Error(`${label} GLB has no meshes: ${file}`);
  console.log(`${label} GLB passed: ${(bytes.length/1024/1024).toFixed(2)} MB, ${document.meshes.length} meshes, ${document.nodes.length} nodes, ${document.animations?.length||0} animations.`);
}
for(const [label,file,maxMB] of models) validateGLB(label,file,maxMB);

const niktoFile='public/assets/skins/nikto/Nikto.glb';
if(fs.existsSync(niktoFile)){
  console.warn('[NIGHTFALL] Nikto model binary detected. Confirm documented commercial redistribution rights before enabling marketplace delivery.');
}
console.log('[NIGHTFALL] Asset integrity validation completed.');
