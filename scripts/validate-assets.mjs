import fs from 'node:fs';
import path from 'node:path';

const source=fs.readFileSync('src/main.js','utf8');
const map=source.match(/const audioFiles=\{([\s\S]*?)\n\};/);
if(!map) throw new Error('Audio manifest was not found in src/main.js');

const required=new Set([...map[1].matchAll(/'([^']+\.ogg)'/g)].map(match=>match[1]));
for(const surface of ['concrete','gravel','metal','wood','paper']){
  for(let variant=1;variant<=4;variant++){
    required.add(`footsteps/step_${surface}_${String(variant).padStart(2,'0')}.ogg`);
  }
}
const missing=[...required].filter(file=>!fs.existsSync(path.join('public/audio/OGG',file)));
if(missing.length){
  console.error('Missing referenced audio assets:',missing);
  process.exitCode=1;
}else{
  console.log(`Audio validation passed: ${required.size} referenced OGG assets exist.`);
}

const missingModels=[];
for(const [kind,file] of [
  ['female','public/assets/characters/npc/female/Female_NPC.glb'],
  ['male','public/assets/characters/npc/male/Male_NPC.glb']
]){
  if(fs.existsSync(file)){
    const bytes=fs.readFileSync(file);
    if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF') throw new Error(`Invalid ${kind} GLB: ${file}`);
    console.log(`${kind} character GLB: valid container.`);
  }else{
    missingModels.push(file);
  }
}
if(missingModels.length){
  console.error('Required character models are not packaged:',missingModels);
  process.exitCode=1;
}

if(!source.includes('playerFootstepTimer')) throw new Error('Player footstep timer isolation is missing.');
if(!source.includes('Audio asset failed')) throw new Error('Audio loading diagnostics are missing.');
