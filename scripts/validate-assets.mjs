import fs from 'node:fs';
import path from 'node:path';

const source=fs.readFileSync('src/main.js','utf8');
if(!source.includes('function playProceduralSfx')) throw new Error('Procedural audio fallback is missing.');
if(!source.includes('playerFootstepTimer')) throw new Error('Player footstep timer isolation is missing.');
if(!source.includes('Audio asset failed')) throw new Error('Audio loading diagnostics are missing.');

const map=source.match(/const audioFiles=\{([\s\S]*?)\n\};/);
if(!map) throw new Error('Audio manifest was not found in src/main.js');
const required=new Set([...map[1].matchAll(/'([^']+\.ogg)'/g)].map(match=>match[1]));
for(const surface of ['concrete','gravel','metal','wood','paper']){
  for(let variant=1;variant<=4;variant++) required.add(`footsteps/step_${surface}_${String(variant).padStart(2,'0')}.ogg`);
}
const missingAudio=[...required].filter(file=>!fs.existsSync(path.join('public/audio/OGG',file)));
if(missingAudio.length){
  console.warn(`[NIGHTFALL] Optional bundled OGG pack is incomplete (${missingAudio.length} files missing). Runtime procedural fallbacks remain enabled. First missing files: ${missingAudio.slice(0,8).join(', ')}`);
}else{
  console.log(`Audio validation passed: ${required.size} referenced OGG assets exist.`);
}

const models=[
 ['female','public/assets/characters/npc/female/Female_NPC.glb'],
 ['male','public/assets/characters/npc/male/Male_NPC.glb']
];
for(const [kind,file] of models){
  if(!fs.existsSync(file)){
    console.warn(`[NIGHTFALL] NPC GLB is still not integrated: ${file}`);
    continue;
  }
  const bytes=fs.readFileSync(file);
  if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF') throw new Error(`Invalid ${kind} GLB: ${file}`);
  console.log(`${kind} character GLB: valid container.`);
}
