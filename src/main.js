import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { initMultiplayer } from './multiplayer.js';
import { createNameplate } from './nameplates.js';
import './style.css';

const multiplayer=initMultiplayer();
const app=document.querySelector('#app');
const SETTINGS_KEY='nightfall.settings.v1';
const defaultSettings={sensitivity:1.5,master:.85,sfx:.9,ambience:.72};
let gameSettings={...defaultSettings};
try{const saved=JSON.parse(localStorage.getItem(SETTINGS_KEY)||'null');if(saved&&typeof saved==='object')gameSettings={...defaultSettings,...Object.fromEntries(Object.entries(saved).filter(([k,v])=>k in defaultSettings&&Number.isFinite(v))) };}catch{}
function saveGameSettings(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(gameSettings));}catch{}}
const scene=new THREE.Scene();scene.background=new THREE.Color(0x080a0d);scene.fog=new THREE.FogExp2(0x080a0d,.0065);
const camera=new THREE.PerspectiveCamera(70,innerWidth/innerHeight,.08,100);camera.position.set(0,1.68,8);
const remotePlayers=new Map();
let multiplayerSpawn=null;
const remoteBodyMaterial=new THREE.MeshStandardMaterial({color:0x69757c,roughness:.82,metalness:.08,emissive:0x101820});
const remoteHeadMaterial=new THREE.MeshStandardMaterial({color:0x8c8178,roughness:.9});
function updateRemotePlayers(snapshot){
 const players=snapshot?.players||[];
 const active=new Set();
 for(const player of players){
  if(player.id===multiplayer.getSocketId())continue;
  active.add(player.id);
  let actor=remotePlayers.get(player.id);
  if(!actor){
   actor=new THREE.Group();
   const body=new THREE.Mesh(new THREE.CapsuleGeometry(.29,.82,4,8),remoteBodyMaterial);
   body.position.y=.78;body.castShadow=false;actor.add(body);
   const head=new THREE.Mesh(new THREE.SphereGeometry(.19,12,10),remoteHeadMaterial);
   head.position.y=1.38;actor.add(head);
   const lamp=new THREE.PointLight(0xb9d4e8,.22,2);lamp.position.set(0,1.45,.2);actor.add(lamp);
   actor.userData.nameplate=createNameplate(player.name||'PLAYER');
   actor.userData.displayName=player.name||'PLAYER';
   actor.userData.nameplate.position.set(0,2.05,0);actor.add(actor.userData.nameplate);
   scene.add(actor);remotePlayers.set(player.id,actor);
  }
  if(actor.userData.nameplate && actor.userData.displayName!==(player.name||'PLAYER')){actor.userData.nameplate.userData.setLabel(player.name||'PLAYER');actor.userData.displayName=player.name||'PLAYER';}
  const targetPosition=new THREE.Vector3(player.position.x,Math.max(0,player.position.y-1.68),player.position.z);
  if(!actor.userData.networkTarget){
   actor.position.copy(targetPosition);
   actor.userData.networkTarget=targetPosition.clone();
  }else actor.userData.networkTarget.copy(targetPosition);
  actor.userData.networkYaw=player.rotation?.yaw||0;
  actor.visible=player.alive!==false&&!player.escaped&&!player.eliminated;
 }
 for(const [playerId,actor] of remotePlayers){
  if(!active.has(playerId)){scene.remove(actor);remotePlayers.delete(playerId);}
 }
}
window.addEventListener('nightfall:state',event=>updateRemotePlayers(event.detail));
window.addEventListener('nightfall:match-ended',()=>{for(const actor of remotePlayers.values())scene.remove(actor);remotePlayers.clear();});

// Platform mode follows the actual primary input, not viewport width: a narrow desktop window must keep mouse/keyboard controls.
const mobileDevice=matchMedia('(pointer:coarse)').matches||(navigator.maxTouchPoints>0&&matchMedia('(hover:none)').matches);const renderer=new THREE.WebGLRenderer({antialias:!mobileDevice,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,mobileDevice?.78:1.5));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=!mobileDevice;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.2;renderer.outputColorSpace=THREE.SRGBColorSpace;app.prepend(renderer.domElement);
renderer.domElement.addEventListener('pointerdown',event=>{
 if(event.button!==0||!started||multiplayer.getRole()!=='KILLER')return;
 let nearest=null,nearestDistance=2.25;
 for(const [playerId,actor] of remotePlayers){
  const d=actor.position.distanceTo(camera.position);
  if(d<nearestDistance){nearestDistance=d;nearest=playerId;}
 }
 if(nearest)multiplayer.sendAttack(nearest);
});
let webglContextLost=false;
renderer.domElement.addEventListener('webglcontextlost',event=>{
 event.preventDefault();webglContextLost=true;
 console.warn('[NIGHTFALL] WebGL context lost; waiting for browser recovery.');
});
renderer.domElement.addEventListener('webglcontextrestored',()=>{
 webglContextLost=false;
 renderer.setSize(innerWidth,innerHeight);
 renderer.setPixelRatio(Math.min(devicePixelRatio,mobileDevice?mobileQualityScale:1.5));
 console.info('[NIGHTFALL] WebGL context restored.');
});
scene.add(new THREE.HemisphereLight(0xe5efff,0x747b80,mobileDevice?3.05:2.55));const facilityKeyLight=new THREE.DirectionalLight(0xd9e6f4,mobileDevice?2.25:1.95);facilityKeyLight.position.set(-4,8,5);facilityKeyLight.castShadow=true;facilityKeyLight.shadow.mapSize.set(mobileDevice?512:1536,mobileDevice?512:1536);scene.add(facilityKeyLight);
const flashlight=new THREE.SpotLight(0xf0f6ff,155,48,Math.PI/3.2,.58,1);camera.add(flashlight);flashlight.target.position.set(0,-.02,-1);camera.add(flashlight.target);const flashlightFill=new THREE.PointLight(0xe5efff,1.8,12,1.35);flashlightFill.position.set(0,-.08,-.32);camera.add(flashlightFill);
// A restrained translucent cone makes the torch beam readable on dark surfaces
// on mobile GPUs where the spot-light itself has no visible volumetric shaft.
const flashlightBeam=new THREE.Mesh(new THREE.ConeGeometry(4.4,18,32,1,true),new THREE.MeshBasicMaterial({color:0xd8e7ff,transparent:true,opacity:.028,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending}));flashlightBeam.rotation.x=-Math.PI/2;flashlightBeam.position.set(0,-.04,-9);flashlightBeam.visible=true;camera.add(flashlightBeam);scene.add(camera);
const material=(c,r=.85,m=.05)=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});

const concrete=material(0x34383b),floor=material(0x242729),metal=material(0x555b5e,.45,.65),red=material(0x6f171d,.5,.2),dark=material(0x111416);

function makeGrungeTexture(base,seed=1,streaks=false){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');
 ctx.fillStyle=base;ctx.fillRect(0,0,512,512);let state=seed>>>0;
 const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296};
 for(let i=0;i<(mobileDevice?6500:22000);i++){const x=rand()*512,y=rand()*512,a=rand()*.16;ctx.fillStyle=rand()>.5?'rgba(210,215,210,'+a+')':'rgba(0,0,0,'+a+')';const s=rand()*2.8+.3;ctx.fillRect(x,y,s,s);}
 if(streaks){for(let i=0;i<44;i++){const x=rand()*512,y=rand()*512;ctx.strokeStyle='rgba(0,0,0,'+(rand()*.18+.035)+')';ctx.lineWidth=rand()*2+0.4;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(rand()-.5)*8,y+rand()*180+25);ctx.stroke();}}
 const tex=new THREE.CanvasTexture(canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return tex;
}
function applySurface(mat,base,seed,repeatX,repeatY,streaks=false,bump=.08){
 const tex=makeGrungeTexture(base,seed,streaks);tex.repeat.set(repeatX,repeatY);mat.map=tex;mat.bumpMap=tex;mat.bumpScale=bump;mat.roughnessMap=tex;mat.needsUpdate=true;
}

applySurface(concrete,'#34383b',17,2,2,true,.11);applySurface(floor,'#242729',29,7,48,false,.065);applySurface(metal,'#555b5e',41,2,2,true,.035);

// Reusable character construction: layered clothing, articulated limbs and modeled facial features.
const characterMaterials={
 skin:material(0x9a796a,.82,0),skinShadow:material(0x604b45,.9,0),
 hair:material(0x171719,.94,0),hairLight:material(0x29272a,.88,0),
 shirt:material(0x20272a,.94,0),coat:material(0x343b3e,.91,.02),
 coatEdge:material(0x596064,.82,.08),pants:material(0x171d20,.96,0),
 boots:material(0x101416,.72,.12),metal:material(0x687174,.42,.7),
 eye:material(0xd0c8b7,.38,0),pupil:new THREE.MeshBasicMaterial({color:0x17191b}),
 badge:material(0x9b343b,.45,.28)
};
function createHumanoid({coatColor=0x343b3e,skinColor=0x9a796a,hairColor=0x171719,scientist=false,flashlight=false}={}){
 const root=new THREE.Group(),parts={},mats=characterMaterials;
 const coatMat=material(coatColor,.9,.025),skinMat=material(skinColor,.84,0),hairMat=material(hairColor,.94,0);
 const add=(geo,mat,parent,x,y,z,sx=1,sy=1,sz=1)=>{const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh};
 const sphere=(parent,mat,x,y,z,sx,sy,sz)=>add(new THREE.SphereGeometry(1,20,16),mat,parent,x,y,z,sx,sy,sz);
 // Legs with articulated hip and knee pivots.
 for(const side of [-1,1]){
  const hip=new THREE.Group();hip.position.set(side*.145,.91,0);root.add(hip);parts['leg'+side]=hip;
  add(new THREE.CapsuleGeometry(.105,.48,5,10),mats.pants,hip,0,-.29,0,1,.95,1);
  const knee=new THREE.Group();knee.position.y=-.55;hip.add(knee);
  add(new THREE.CapsuleGeometry(.085,.42,5,10),mats.pants,knee,0,-.22,0);
  add(new THREE.BoxGeometry(.19,.13,.34),mats.boots,knee,0,-.49,-.075);
  add(new THREE.BoxGeometry(.2,.035,.35),mats.metal,knee,0,-.555,-.075);
 }
 // Torso, layered jacket, seams, collar, zipper and pockets.
 const torso=new THREE.Group();torso.position.y=1.13;root.add(torso);parts.torso=torso;
 add(new THREE.CapsuleGeometry(.255,.55,7,14),coatMat,torso,0,0,0,1.08,1.12,.78);
 add(new THREE.BoxGeometry(.16,.55,.035),mats.coatEdge,torso,0,.01,.205);
 add(new THREE.BoxGeometry(.13,.16,.07),mats.shirt,torso,0,.32,.205);
 for(const side of [-1,1]){
  const lapel=add(new THREE.BoxGeometry(.13,.31,.045),mats.coatEdge,torso,side*.09,.24,.21);lapel.rotation.z=side*-.24;
  add(new THREE.BoxGeometry(.15,.12,.035),mats.shirt,torso,side*.145,-.12,.207);
  add(new THREE.BoxGeometry(.12,.08,.025),mats.metal,torso,side*.145,-.12,.23);
 }
 add(new THREE.CylinderGeometry(.075,.085,.13,12),skinMat,torso,0,.38,0);
 // Shoulder, upper arm and forearm joints.
 for(const side of [-1,1]){
  const shoulder=new THREE.Group();shoulder.position.set(side*.29,.34,0);torso.add(shoulder);parts['arm'+side]=shoulder;
  const sleeve=add(new THREE.CapsuleGeometry(.095,.29,5,10),coatMat,shoulder,side*.015,-.19,0,1,1.1,1);
  const elbow=new THREE.Group();elbow.position.set(side*.025,-.4,0);shoulder.add(elbow);
  add(new THREE.CapsuleGeometry(.075,.28,5,10),coatMat,elbow,0,-.16,.005);
  add(new THREE.CylinderGeometry(.073,.07,.08,12),mats.coatEdge,elbow,0,-.32,0);
  add(new THREE.SphereGeometry(.078,14,12),skinMat,elbow,0,-.405,.005);
  parts['forearm'+side]=elbow;
 }
 // Head, ears, jaw and readable facial silhouette.
 const head=new THREE.Group();head.position.set(0,1.89,.015);root.add(head);parts.head=head;
 sphere(head,skinMat,0,0,0,.205,.265,.19);
 sphere(head,skinMat,0,-.105,.075,.15,.105,.14);
 for(const side of [-1,1]){
  sphere(head,skinMat,side*.205,-.015,0,.045,.075,.055);
  sphere(head,mats.eye,side*.082,.025,.166,.052,.033,.018);
  sphere(head,mats.pupil,side*.082,.024,.181,.018,.024,.009);
  const brow=sphere(head,hairMat,side*.082,.083,.167,.06,.016,.02);brow.rotation.z=side*-.1;
 }
 const nose=add(new THREE.ConeGeometry(.035,.095,8),skinMat,head,0,-.015,.205);nose.rotation.x=Math.PI/2;
 const mouth=add(new THREE.BoxGeometry(.07,.012,.012),mats.skinShadow,head,0,-.105,.191);
 // Hair cap and swept locks; separate meshes give a non-spherical hairline.
 sphere(head,hairMat,0,.19,-.015,.212,.12,.2);
 const fringe=add(new THREE.SphereGeometry(1,16,10),hairMat,head,0,.115,.145,.2,.09,.09);fringe.rotation.x=-.25;
 for(let i=0;i<5;i++){const lock=add(new THREE.CapsuleGeometry(.025,.16,3,7),hairMat,head,-.14+i*.07,.16,.09);lock.rotation.z=-.22+i*.1;}
 if(scientist){
  const coatTail=add(new THREE.BoxGeometry(.47,.38,.07),coatMat,torso,0,-.34,-.09);
  add(new THREE.BoxGeometry(.105,.09,.025),mats.badge,torso,.15,.25,.238);
  add(new THREE.BoxGeometry(.09,.04,.025),mats.metal,torso,.15,.25,.253);
 }
 if(flashlight){
  const hand=new THREE.Group();hand.position.set(.03,-.39,.015);parts.flashlightHand=hand;parts.arm1.add(hand);
  const torch=add(new THREE.CylinderGeometry(.035,.05,.25,12),mats.metal,hand,0,-.02,.08);torch.rotation.x=Math.PI/2;
  const lens=add(new THREE.CircleGeometry(.033,12),mats.eye,hand,0,-.02,.21);lens.rotation.x=0;
 }
 return {root,parts};
}
const menuCharacter=createHumanoid({scientist:true,coatColor:0x30383b,skinColor:0x927c70,hairColor:0x202024});
const menuNpc=menuCharacter.root;menuNpc.position.set(0,0,-7.2);menuNpc.rotation.y=0;scene.add(menuNpc);
const menuRim=new THREE.SpotLight(0x91a3b7,32,12,Math.PI/4,.7,1.4);menuRim.position.set(-2.2,3.3,-4.5);menuRim.target=menuNpc;scene.add(menuRim);
const menuFill=new THREE.PointLight(0x8c2630,1.2,7);menuFill.position.set(.4,2.1,-6);scene.add(menuFill);

// Menu cast: three individually posed human characters, not cloned flat mannequins.
const menuCast=[
 {model:menuCharacter,x:0,scale:1,phase:0},
 {model:createHumanoid({coatColor:0x252d32,skinColor:0x80695f,hairColor:0x101316}),x:-1.55,scale:.94,phase:1.7},
 {model:createHumanoid({coatColor:0x45403b,skinColor:0xb18b78,hairColor:0x30251f}),x:1.55,scale:.97,phase:3.1}
];

// Female and male base rigs are assigned to the menu cast; model files live in
// public/assets/characters/npc/{female,male}/ and are tracked in the asset manifest.
const femaleMenuRig=new THREE.Group();menuCast[1].model.root.add(femaleMenuRig);
const maleMenuRig=new THREE.Group();menuCast[2].model.root.add(maleMenuRig);

const menuNpcNames=['МИХАИЛ','ОХРАННИК','ИССЛЕДОВАТЕЛЬ'];
for(const [index,actor] of menuCast.entries()){
 const nameplate=createNameplate(menuNpcNames[index]);nameplate.position.set(0,2.28,0);actor.model.root.add(nameplate);actor.model.root.userData.nameplate=nameplate;
 actor.model.root.position.set(actor.x,0,-7.2+Math.abs(actor.x)*.18);
 actor.model.root.scale.setScalar(actor.scale);
 actor.model.root.rotation.y=actor.x<0?.12:actor.x>0?-.12:0;
 scene.add(actor.model.root);
}

// Character asset pipeline: external GLB rigs are loaded asynchronously; the
// existing procedural characters remain as a safe fallback on mobile/offline.
const characterGLTFLoader=new GLTFLoader();
const characterMixers=[];
const characterIdleTargets=[];
const characterAssetState={male:'pending',female:'pending'};
async function attachCharacterGLB(path,target,fallbackRoot,kind,preserveChildren=[]){
 try{
  const gltf=await characterGLTFLoader.loadAsync(path);
  const model=gltf.scene;
  model.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;if(node.material){node.material.needsUpdate=true;}}});
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
  const height=Math.max(size.y,.01),scale=1.86/height;
  model.scale.setScalar(scale);
  const scaledBounds=new THREE.Box3().setFromObject(model);
  model.position.y=-scaledBounds.min.y;
  target.add(model);
  if(gltf.animations?.length){const mixer=new THREE.AnimationMixer(model);gltf.animations.forEach((clip,index)=>{if(/idle|stand/i.test(clip.name)||index===0)mixer.clipAction(clip).play();});characterMixers.push(mixer);}
  else {characterIdleTargets.push({model,baseY:model.position.y,phase:kind==='female'?1.4:2.8});console.info('[NIGHTFALL] '+kind+' GLB has no embedded animation; subtle procedural idle enabled.');}
  fallbackRoot.children.forEach(child=>{if(child!==target&&!preserveChildren.includes(child))child.visible=false;});
  characterAssetState[kind]='loaded';
  console.info('[NIGHTFALL] '+kind+' character GLB loaded:',path);
 }catch(error){
  characterAssetState[kind]='missing';
  console.warn('[NIGHTFALL] '+kind+' GLB not present yet; procedural fallback remains active:',path,error?.message||error);
 }
}
const characterAssetRoot=import.meta.env.BASE_URL+'assets/characters/npc/';
// Start GLB requests only after the loader, mixer registry and asset root exist.
attachCharacterGLB(characterAssetRoot+'female/Female_NPC.glb',femaleMenuRig,menuCast[1].model.root,'female',[menuCast[1].model.root.userData.nameplate]);
attachCharacterGLB(characterAssetRoot+'male/Male_NPC.glb',maleMenuRig,menuCast[2].model.root,'male',[menuCast[2].model.root.userData.nameplate]);

function showMenuNotice(message){
 const node=document.querySelector('#menu-notice');
 if(node)node.textContent=message;
}
const settingsPanel=document.createElement('section');
settingsPanel.id='nightfall-settings';
settingsPanel.innerHTML='<div class="settings-card"><header><div><small>PROJECT NIGHTFALL</small><h2>НАСТРОЙКИ</h2></div><button type="button" class="settings-close" aria-label="Закрыть">×</button></header><label>ЧУВСТВИТЕЛЬНОСТЬ КАМЕРЫ <output id="setting-sensitivity-value"></output><input id="setting-sensitivity" type="range" min="0.6" max="2.4" step="0.05"></label><label>ОБЩАЯ ГРОМКОСТЬ <output id="setting-master-value"></output><input id="setting-master" type="range" min="0" max="1" step="0.05"></label><label>ЗВУКИ И ЭФФЕКТЫ <output id="setting-sfx-value"></output><input id="setting-sfx" type="range" min="0" max="1" step="0.05"></label><label>АТМОСФЕРА И МУЗЫКА <output id="setting-ambience-value"></output><input id="setting-ambience" type="range" min="0" max="1" step="0.05"></label><p>Настройки сохраняются на этом устройстве.</p><button type="button" class="settings-reset">СБРОСИТЬ</button></div>';
Object.assign(settingsPanel.style,{position:'fixed',inset:'0',zIndex:'90',display:'none',alignItems:'center',justifyContent:'center',padding:'18px',background:'#020407ed',color:'#f0efeb',font:'10px IBM Plex Mono,monospace'});
settingsPanel.querySelector('.settings-card').style.cssText='width:min(440px,100%);padding:24px;background:linear-gradient(145deg,#172024,#080c10);border:1px solid #788487;box-shadow:0 20px 70px #000;display:flex;flex-direction:column;gap:17px';
settingsPanel.querySelector('header').style.cssText='display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #566166;padding-bottom:12px';
settingsPanel.querySelector('header small').style.cssText='color:#bd555c;letter-spacing:2px;font-size:8px';
settingsPanel.querySelector('h2').style.cssText='font:800 30px Barlow Condensed,sans-serif;letter-spacing:3px;margin:6px 0 0';
settingsPanel.querySelector('.settings-close').style.cssText='width:42px;height:42px;padding:0;background:#11191d;border:1px solid #657074;font-size:25px';
settingsPanel.querySelectorAll('label').forEach(label=>{label.style.cssText='display:grid;grid-template-columns:1fr auto;gap:9px;color:#d9ddda;letter-spacing:1px;font-size:9px';const input=label.querySelector('input');input.style.cssText='grid-column:1/-1;width:100%;accent-color:#b83b45;touch-action:pan-y';});
settingsPanel.querySelectorAll('output').forEach(output=>output.style.cssText='color:#d77b80;font-weight:bold');
settingsPanel.querySelector('p').style.cssText='color:#929b9d;font-size:8px;line-height:1.6;margin:0';
settingsPanel.querySelector('.settings-reset').style.cssText='padding:12px;background:#20282b;border:1px solid #667276;color:#fff;font:10px IBM Plex Mono,monospace;letter-spacing:2px';
document.body.appendChild(settingsPanel);
const gameSettingsButton=document.createElement('button');gameSettingsButton.id='game-settings-button';gameSettingsButton.type='button';gameSettingsButton.textContent='⚙';gameSettingsButton.setAttribute('aria-label','Открыть настройки');
Object.assign(gameSettingsButton.style,{position:'fixed',zIndex:'16',top:'max(12px,env(safe-area-inset-top))',right:'14px',width:'46px',height:'46px',padding:'0',display:'none',background:'#080d10dd',border:'1px solid #aeb8bb88',borderRadius:'50%',font:'22px sans-serif',touchAction:'manipulation'});
document.body.appendChild(gameSettingsButton);
function refreshSettingsUI(){for(const key of ['sensitivity','master','sfx','ambience']){const input=settingsPanel.querySelector('#setting-'+key),output=settingsPanel.querySelector('#setting-'+key+'-value');input.value=gameSettings[key];output.textContent=key==='sensitivity'?gameSettings[key].toFixed(2)+'×':Math.round(gameSettings[key]*100)+'%';}}
function applyAudioSettings(){if(audioMasterGain&&audioContext)audioMasterGain.gain.setTargetAtTime(gameSettings.master,audioContext.currentTime,.08);if(ambientGain&&audioContext)ambientGain.gain.setTargetAtTime(.13*gameSettings.ambience,audioContext.currentTime,.08);for(const [key,a] of audioLoops){const base=audioLoopBaseVolumes.get(key)??.1;a.volume=THREE.MathUtils.clamp(base*gameSettings.master*gameSettings.ambience,0,1);}}
function openGameSettings(){refreshSettingsUI();settingsPanel.style.display='flex';playSfx('menuOpen',.22);}
function closeGameSettings(){settingsPanel.style.display='none';playSfx('menuClose',.2);}
for(const key of ['sensitivity','master','sfx','ambience'])settingsPanel.querySelector('#setting-'+key).addEventListener('input',event=>{gameSettings[key]=Number(event.currentTarget.value);saveGameSettings();refreshSettingsUI();applyAudioSettings();});
settingsPanel.querySelector('.settings-close').addEventListener('click',closeGameSettings);
settingsPanel.querySelector('.settings-reset').addEventListener('click',()=>{gameSettings={...defaultSettings};saveGameSettings();refreshSettingsUI();applyAudioSettings();playSfx('confirm',.28);});
settingsPanel.addEventListener('pointerdown',event=>{if(event.target===settingsPanel)closeGameSettings();});
gameSettingsButton.addEventListener('click',openGameSettings);
refreshSettingsUI();
const niktoShop=document.createElement('section');
niktoShop.id='nightfall-nikto-shop';
niktoShop.innerHTML='<div class="nikto-shop-card"><header><div><small>PROJECT NIGHTFALL // MARKET</small><h2>ЭКСКЛЮЗИВНЫЕ СКИНЫ</h2></div><button type="button" class="nikto-shop-close" aria-label="Закрыть">×</button></header><article class="nikto-product"><div class="nikto-art"><span>N</span><small>OPERATOR</small></div><div class="nikto-info"><div class="nikto-tag">PAID EXCLUSIVE</div><h3>NIKTO</h3><p>Тактический оперативник. Эксклюзивный платный скин, который не выдаётся бесплатно и не открывается игровым прогрессом.</p><div class="nikto-price">ЦЕНА БУДЕТ УКАЗАНА ПРИ ЗАПУСКЕ ПРОДАЖ</div><button type="button" class="nikto-buy" disabled>ПОКУПКА ПОКА НЕДОСТУПНА</button><small>Скин появится в аккаунте только после подтверждения покупки сервером.</small></div></article><footer>LAST WIN • NIGHTFALL MARKET</footer></div>';
Object.assign(niktoShop.style,{position:'fixed',inset:'0',zIndex:'12000',display:'none',alignItems:'center',justifyContent:'center',padding:'16px',background:'rgba(2,4,7,.94)',color:'#edf1f4',font:'12px/1.5 "IBM Plex Mono",monospace'});
const shopStyle=document.createElement('style');
shopStyle.textContent=`#nightfall-nikto-shop *{box-sizing:border-box}#nightfall-nikto-shop .nikto-shop-card{width:min(720px,100%);max-height:92dvh;overflow:auto;background:linear-gradient(145deg,#171c22,#080b0f);border:1px solid #59616b;padding:clamp(16px,3vw,26px);box-shadow:0 24px 90px #000}#nightfall-nikto-shop header{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;border-bottom:1px solid #38414a;padding-bottom:15px}#nightfall-nikto-shop header small,#nightfall-nikto-shop footer{color:#8f9ba6;letter-spacing:2px;font-size:9px}#nightfall-nikto-shop h2{font-size:clamp(17px,4vw,23px);letter-spacing:2px;margin:5px 0}#nightfall-nikto-shop .nikto-shop-close{background:transparent;border:1px solid #65717b;color:#fff;font-size:24px;width:38px;height:38px}#nightfall-nikto-shop .nikto-product{display:grid;grid-template-columns:minmax(150px,.8fr) 1.2fr;gap:20px;padding:22px 0}#nightfall-nikto-shop .nikto-art{min-height:250px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 35%,#4a5057,#151a20 60%,#080b0f);border:1px solid #424b55;position:relative;overflow:hidden}#nightfall-nikto-shop .nikto-art:before{content:'';position:absolute;width:150px;height:210px;border:1px solid #7e8993;transform:skewY(-12deg);opacity:.28}#nightfall-nikto-shop .nikto-art span{font-size:100px;font-weight:900;color:#e3e7ea;text-shadow:0 8px 25px #000;z-index:1}#nightfall-nikto-shop .nikto-art small{letter-spacing:4px;color:#aab4bd;z-index:1}#nightfall-nikto-shop .nikto-tag{display:inline-block;border:1px solid #9a6d48;color:#e3b58a;padding:5px 8px;font-size:9px;letter-spacing:1.5px}#nightfall-nikto-shop h3{font-size:34px;letter-spacing:4px;margin:9px 0}#nightfall-nikto-shop p{color:#b5bec6;line-height:1.7}#nightfall-nikto-shop .nikto-price{font-size:10px;color:#e2c29f;letter-spacing:1px;margin:18px 0 10px}#nightfall-nikto-shop .nikto-buy{width:100%;padding:13px;background:#333a41;border:1px solid #56616b;color:#8f9ba6;font:700 10px monospace;letter-spacing:1px}#nightfall-nikto-shop .nikto-info>small{display:block;color:#8f9ba6;font-size:9px;margin-top:10px}#nightfall-nikto-shop footer{border-top:1px solid #38414a;padding-top:13px}@media(max-width:540px){#nightfall-nikto-shop .nikto-product{grid-template-columns:1fr;gap:14px}#nightfall-nikto-shop .nikto-art{min-height:150px}#nightfall-nikto-shop .nikto-art span{font-size:70px}}`;
document.head.append(shopStyle);document.body.append(niktoShop);
function openNiktoShop(){niktoShop.style.display='flex';playSfx('menuOpen',.22);}
function closeNiktoShop(){niktoShop.style.display='none';playSfx('menuClose',.2);}
niktoShop.querySelector('.nikto-shop-close').addEventListener('click',closeNiktoShop);
niktoShop.addEventListener('pointerdown',event=>{if(event.target===niktoShop)closeNiktoShop();});
document.querySelectorAll('[data-menu]').forEach(button=>button.addEventListener('click',()=>{
 if(button.dataset.menu==='settings'){openGameSettings();return;}
 if(button.dataset.menu==='shop'){openNiktoShop();return;}
 const labels={upgrades:'СИСТЕМА УЛУЧШЕНИЙ ЕЩЁ НЕ ПОДКЛЮЧЕНА.',inventory:'ИНВЕНТАРЬ ОТКРОЕТСЯ В ИГРЕ.'};
 showMenuNotice(labels[button.dataset.menu]||'РАЗДЕЛ ПОКА НЕДОСТУПЕН.');
}));
document.querySelector('#chat-open')?.addEventListener('click',()=>showMenuNotice('ЧАТ ЛОББИ ПОКА НЕ ПОДКЛЮЧЁН.'));
document.querySelector('#voice-open')?.addEventListener('click',()=>showMenuNotice('ГОЛОСОВОЙ ЧАТ ПОКА НЕ ПОДКЛЮЧЁН.'));


// THREE-DIMENSIONAL OPENING SET: forest path, abandoned laboratory facade and walking team.
const exteriorGroup=new THREE.Group();scene.add(exteriorGroup);exteriorGroup.visible=false;
const dirtMat=material(0x252b25,1,0),rockMat=material(0x292d2e,.96),barkMat=material(0x171918,1,0);
const path=new THREE.Mesh(new THREE.PlaneGeometry(18,30),dirtMat);path.rotation.x=-Math.PI/2;path.position.set(0,-.12,23);exteriorGroup.add(path);
for(let i=0;i<34;i++){const side=i%2?1:-1,z=9+(i*7%34),x=side*(6.5+(i%4)*1.8);const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.13,.25,3.8+(i%3),7),barkMat);trunk.position.set(x,1.7,z);exteriorGroup.add(trunk);const crown=new THREE.Mesh(new THREE.ConeGeometry(1.35,4.2,7),material(0x101715,1,0));crown.position.set(x,4.4,z);exteriorGroup.add(crown);}
const labFacadeMat=material(0x343a3b,.95,.18),labDark=material(0x090d10,.8,.25);
const facade=new THREE.Mesh(new THREE.BoxGeometry(10,5,.65),labFacadeMat);facade.position.set(0,2.5,7.8);exteriorGroup.add(facade);
const entranceVoid=new THREE.Mesh(new THREE.BoxGeometry(2.5,3.2,.72),labDark);entranceVoid.position.set(0,1.6,7.42);exteriorGroup.add(entranceVoid);
const doorLeft=new THREE.Mesh(new THREE.BoxGeometry(1.18,3.05,.18),metal);doorLeft.position.set(-.6,1.55,7.18);exteriorGroup.add(doorLeft);
const doorRight=doorLeft.clone();doorRight.position.x=.6;exteriorGroup.add(doorRight);
const lintel=new THREE.Mesh(new THREE.BoxGeometry(2.65,.18,.3),metal);lintel.position.set(0,3.18,7.15);exteriorGroup.add(lintel);
const redLamp=new THREE.PointLight(0xb72d36,2.2,9);redLamp.position.set(0,2.9,6.6);exteriorGroup.add(redLamp);
const outsideMoon=new THREE.DirectionalLight(0x9aa9bd,1.25);outsideMoon.position.set(-8,12,16);outsideMoon.castShadow=true;outsideMoon.shadow.mapSize.set(1024,1024);exteriorGroup.add(outsideMoon);
// Night sky stars and dense low grass around the forest approach.
const starPositions=new Float32Array(420*3);
for(let i=0;i<420;i++){const a=Math.random()*Math.PI*2,r=24+Math.random()*18;starPositions[i*3]=Math.cos(a)*r;starPositions[i*3+1]=12+Math.random()*25;starPositions[i*3+2]=Math.sin(a)*r+17;}
const starGeo=new THREE.BufferGeometry();starGeo.setAttribute('position',new THREE.BufferAttribute(starPositions,3));
const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xc9d7e8,size:.095,transparent:true,opacity:.88,sizeAttenuation:true}));exteriorGroup.add(stars);
const grassGeo=new THREE.ConeGeometry(.035,.34,4);grassGeo.translate(0,.17,0);
const grassMat=material(0x344735,1,0);
const grass=new THREE.InstancedMesh(grassGeo,grassMat,mobileDevice?650:1250);
const grassDummy=new THREE.Object3D();
for(let i=0;i<grass.count;i++){const side=Math.random()<.5?-1:1;grassDummy.position.set(side*(3.8+Math.random()*9),-.08,7+Math.random()*33);grassDummy.rotation.set((Math.random()-.5)*.25,Math.random()*Math.PI,(Math.random()-.5)*.25);const scale=.45+Math.random()*1.25;grassDummy.scale.set(scale,scale,scale);grassDummy.updateMatrix();grass.setMatrixAt(i,grassDummy.matrix);}
grass.instanceMatrix.needsUpdate=true;exteriorGroup.add(grass);
const team=[];
function makeTeamMember(x,z,coatColor,hasFlashlight=false){
 const model=createHumanoid({coatColor,flashlight:hasFlashlight});
 model.root.position.set(x,0,z);model.root.rotation.y=Math.PI;exteriorGroup.add(model.root);
 if(hasFlashlight){
  const beam=new THREE.SpotLight(0xe4edff,28,16,Math.PI/8,.7,1.3);
  beam.position.set(.04,-.38,.2);beam.target.position.set(.04,-.45,-8);
  model.parts.flashlightHand.add(beam,beam.target);
 }
 team.push({group:model.root,legs:[model.parts['leg-1'],model.parts['leg1']],arms:[model.parts['arm-1'],model.parts['arm1']],head:model.parts.head});
}
makeTeamMember(0,14.0,0x3b4142,true); // Solo-player default until lobby membership is implemented.
const cornerStalker=new THREE.Group();cornerStalker.position.set(3.2,0,-8.6);scene.add(cornerStalker);
const stalkerShadow=new THREE.Mesh(new THREE.CapsuleGeometry(.24,.95,4,8),material(0x171719,.96));stalkerShadow.position.y=1.35;cornerStalker.add(stalkerShadow);
const stalkerEyesMat=new THREE.MeshBasicMaterial({color:0xff1525});
for(const x of [-.105,.105]){const e=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),stalkerEyesMat);e.position.set(x,2.08,.2);cornerStalker.add(e);}
cornerStalker.visible=false;
let cinemaActive=false,cinemaStartedAt=0,doorSoundPlayed=false;
function playDoorSound(){
 // Keep the full creak and impact sequence even if an external OGG fails.
 playSfx('doorCreakLong',.9);
 window.setTimeout(()=>playSfx('doorSlam1',.82),720);
}


// Visible first-person flashlight prop, attached to the camera and animated while walking.
const flashlightProp=new THREE.Group();camera.add(flashlightProp);flashlightProp.position.set(.34,-.29,-.58);flashlightProp.rotation.set(-.08,-.12,-.12);
const torchBody=new THREE.Mesh(new THREE.CylinderGeometry(.055,.075,.36,12),material(0x25292b,.38,.72));torchBody.rotation.x=-Math.PI/2;torchBody.castShadow=true;flashlightProp.add(torchBody);
const torchGrip=new THREE.Mesh(new THREE.CylinderGeometry(.076,.076,.13,12),material(0x111416,.92,.08));torchGrip.rotation.x=-Math.PI/2;torchGrip.position.z=.09;flashlightProp.add(torchGrip);
const torchHead=new THREE.Mesh(new THREE.CylinderGeometry(.095,.075,.09,12),material(0x62686a,.3,.78));torchHead.rotation.x=-Math.PI/2;torchHead.position.z=-.205;flashlightProp.add(torchHead);
const torchLens=new THREE.Mesh(new THREE.CircleGeometry(.071,16),new THREE.MeshBasicMaterial({color:0xcbdcff}));torchLens.position.z=-.253;flashlightProp.add(torchLens);
const torchSwitch=new THREE.Mesh(new THREE.BoxGeometry(.045,.018,.055),material(0x8e252b,.45,.3));torchSwitch.position.set(0,.071,.025);flashlightProp.add(torchSwitch);
const sightBlockers=[];
function box(w,h,d,x,y,z,mat,cast=true){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;scene.add(o);if(mat===concrete&&h>=2.5&&(w<=.8||d<=.8))sightBlockers.push(o);return o}
box(9,.3,65,0,-.18,-21,floor,false);box(9,.3,65,0,3.8,-21,concrete,false);// West wall opening connects to a second walkable observation room.
box(.35,4,8.35,-4.5,1.8,-30.425,concrete);box(.35,4,35.25,-4.5,1.8,-6.125,concrete);box(.35,4,16.1,-4.5,1.8,-45.45,concrete);

// CORRIDOR PRACTICAL LIGHTING — unstable ceiling fixtures and drifting dust.
const corridorFixtures=[];
const fixtureHousingMat=material(0x303638,.48,.62);
for(let i=0;i<6;i++){
 const z=4-i*10.2;
 const warm=i%3===1;
 const tint=warm?0xe2c99e:0xc2d8e8;
 const panelMat=new THREE.MeshStandardMaterial({
  color:0x8d999b,roughness:.38,metalness:.22,
  emissive:warm?0x5b4630:0x344c5b,emissiveIntensity:.68
 });
 const housing=new THREE.Mesh(new THREE.BoxGeometry(.92,.075,1.18),fixtureHousingMat);
 housing.position.set(0,3.59,z);housing.castShadow=true;scene.add(housing);
 const panel=new THREE.Mesh(new THREE.BoxGeometry(.72,.025,.91),panelMat);
 panel.position.set(0,3.535,z);scene.add(panel);
 if(!mobileDevice||i%2===0){
  const light=new THREE.SpotLight(tint,mobileDevice?22:16,34,Math.PI/2.45,.58,1.05);
  light.position.set(0,3.48,z);
  light.target.position.set(0,.15,z-.8);
  scene.add(light,light.target);
  const fill=new THREE.PointLight(tint,mobileDevice?9.2:7.4,23,1.25);fill.position.set(0,2.72,z);scene.add(fill);corridorFixtures.push({light,fill,panelMat,base:mobileDevice?26:19,fillBase:mobileDevice?9.2:7.4,phase:i*1.73});
 }
}
// One inexpensive point cloud gives the flashlight and ceiling lights visible dust.
const dustCount=mobileDevice?64:210;
const dustPositions=new Float32Array(dustCount*3);
const dustVelocity=new Float32Array(dustCount);
for(let i=0;i<dustCount;i++){
 const k=i*3;
 dustPositions[k]=(Math.random()-.5)*7.4;
 dustPositions[k+1]=.15+Math.random()*3.25;
 dustPositions[k+2]=7-Math.random()*58;
 dustVelocity[i]=.035+Math.random()*.095;
}
const dustGeometry=new THREE.BufferGeometry();
dustGeometry.setAttribute('position',new THREE.BufferAttribute(dustPositions,3));
const dustCloud=new THREE.Points(dustGeometry,new THREE.PointsMaterial({
 color:0xaebbc0,size:.035,sizeAttenuation:true,transparent:true,
 opacity:.19,depthWrite:false,blending:THREE.AdditiveBlending
}));
scene.add(dustCloud);
 
// The east wall has a real opening into the first accessible archive room.
box(.35,4,26.25,4.5,1.8,-1.625,concrete);box(.35,4,25.3,4.5,1.8,-29.9,concrete);box(.35,4,8.05,4.5,1.8,-49.475,concrete);

// ACCESSIBLE ARCHIVE ROOM 01 — an actual side room connected to the corridor.
box(7.5,.3,9.5,8.25,-.18,-16,floor,false);
box(7.5,.3,9.5,8.25,3.8,-16,concrete,false);
box(.3,4,9.5,12,1.8,-16,concrete);
box(7.5,4,.3,8.25,1.8,-20.75,concrete);
box(7.5,4,.3,8.25,1.8,-11.25,concrete);
// ARCHIVE LOCKER — a temporary hiding place during creature pursuit.
const archiveLocker=new THREE.Group();archiveLocker.position.set(10.35,0,-19.72);scene.add(archiveLocker);
const lockerBody=new THREE.Mesh(new THREE.BoxGeometry(1.35,2.55,.72),material(0x303638,.72,.55));lockerBody.position.y=1.28;archiveLocker.add(lockerBody);
const lockerDoor=new THREE.Mesh(new THREE.BoxGeometry(1.22,2.4,.055),material(0x42494a,.48,.68));lockerDoor.position.set(0,1.28,.39);archiveLocker.add(lockerDoor);
const lockerVentMat=material(0x15191a,.8,.25);
for(let y of [1.85,1.98,2.11]){const vent=new THREE.Mesh(new THREE.BoxGeometry(.52,.035,.025),lockerVentMat);vent.position.set(0,y,.425);archiveLocker.add(vent)}
const lockerHandle=new THREE.Mesh(new THREE.BoxGeometry(.055,.28,.07),metal);lockerHandle.position.set(.42,1.3,.45);archiveLocker.add(lockerHandle);
// ACCESSIBLE GENERATOR ROOM 04 — a maintenance chamber branching from the west corridor.
box(7.5,.3,9.5,-8.25,-.18,-25,floor,false);
box(7.5,.3,9.5,-8.25,3.8,-25,concrete,false);
box(.3,4,9.5,-12,1.8,-25,concrete);
box(7.5,4,.3,-8.25,1.8,-29.75,concrete);
box(7.5,4,.3,-8.25,1.8,-20.25,concrete);
box(.28,4,.22,-4.5,1.8,-26.35,metal);box(.28,4,.22,-4.5,1.8,-23.65,metal);
box(.3,.28,2.9,-4.5,3.72,-25,metal);
const generatorRoom=new THREE.Group();generatorRoom.position.set(-8.55,0,-25);scene.add(generatorRoom);
const generatorBase=new THREE.Mesh(new THREE.BoxGeometry(2.15,1.35,1.35),metal);generatorBase.position.y=.72;generatorRoom.add(generatorBase);
const generatorFront=new THREE.Mesh(new THREE.BoxGeometry(1.35,.72,.055),material(0x171b1d,.38,.55));generatorFront.position.set(0,.82,.71);generatorRoom.add(generatorFront);
const generatorDisplay=new THREE.Mesh(new THREE.BoxGeometry(.78,.28,.035),material(0x173b3b,.3,.2));generatorDisplay.position.set(0,1.08,.75);generatorRoom.add(generatorDisplay);
const generatorCoil=new THREE.Group();generatorCoil.position.set(.82,.92,0);generatorRoom.add(generatorCoil);
for(let i=0;i<3;i++){const coil=new THREE.Mesh(new THREE.TorusGeometry(.23+i*.07,.035,8,24),material(0x85333a,.42,.7));coil.rotation.y=Math.PI/2;coil.position.x=i*.11;generatorCoil.add(coil);}
const generatorFan=new THREE.Group();generatorFan.position.set(-.82,1.05,0);generatorRoom.add(generatorFan);
const generatorHub=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.18,12),metal);generatorHub.rotation.z=Math.PI/2;generatorFan.add(generatorHub);
for(let i=0;i<4;i++){const blade=new THREE.Mesh(new THREE.BoxGeometry(.5,.055,.12),material(0x343b3e,.55,.65));blade.position.y=.29;blade.rotation.z=i*Math.PI/2;generatorFan.add(blade);}
const generatorGlow=new THREE.PointLight(0xb72d36,.9,6,2);generatorGlow.position.set(-8.55,2.1,-25);scene.add(generatorGlow);
const generatorStrip=box(1.4,.08,.42,-8.55,3.56,-25,material(0x9b343b,.3),false);
const generatorPipe=material(0x51585a,.42,.72);
for(let x of [-10.8,-10.25]){const pipe=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,8.2,8),generatorPipe);pipe.rotation.x=Math.PI/2;pipe.position.set(x,3.35,-25);scene.add(pipe);}
const generatorLabel=box(1.5,.26,.05,-11.78,2.65,-25,red,false);

 // ACCESSIBLE DECONTAMINATION ROOM 05 — a sealed airlock chamber beside the generator wing.
 box(7.5,.3,9.5,8.25,-.18,-25,floor,false);
 box(7.5,.3,9.5,8.25,3.8,-25,concrete,false);
 box(.3,4,9.5,12,1.8,-25,concrete);
 box(7.5,4,.3,8.25,1.8,-29.75,concrete);
 box(7.5,4,.3,8.25,1.8,-20.25,concrete);
 box(.28,4,.22,4.5,1.8,-26.35,metal);box(.28,4,.22,4.5,1.8,-23.65,metal);
 box(.3,.28,2.9,4.5,3.72,-25,metal);
 const deconRoom=new THREE.Group();deconRoom.position.set(8.35,0,-25);scene.add(deconRoom);
 const deconSecurityDoor=box(2.35,2.7,.16,4.52,1.35,-25,metal);let deconDoorOpen=false;
 const airlockFrame=new THREE.Mesh(new THREE.BoxGeometry(2.15,2.8,.18),metal);airlockFrame.position.set(-2.2,1.4,-3.15);deconRoom.add(airlockFrame);
 const airlockInner=new THREE.Mesh(new THREE.BoxGeometry(1.72,2.42,.08),material(0x252a2b,.48,.5));airlockInner.position.set(-2.2,1.4,-3.04);deconRoom.add(airlockInner);
 for(let i=0;i<4;i++){const nozzle=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.72,8),metal);nozzle.position.set(-2.2+i*.34,2.45,-2.88);deconRoom.add(nozzle);}
 const deconBench=new THREE.Mesh(new THREE.BoxGeometry(2.35,.16,.62),metal);deconBench.position.set(1.05,.82,1.45);deconRoom.add(deconBench);
 for(let i=0;i<3;i++){const leg=new THREE.Mesh(new THREE.BoxGeometry(.09,.8,.09),metal);leg.position.set(.1+i*.95,.4,1.45);deconRoom.add(leg);}
 const washTank=new THREE.Mesh(new THREE.CylinderGeometry(.42,.48,1.45,12),material(0x485153,.3,.65));washTank.position.set(2.65,.78,-1.15);deconRoom.add(washTank);
 const washLid=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.12,12),metal);washLid.position.set(2.65,1.56,-1.15);deconRoom.add(washLid);
 const deconFan=new THREE.Group();deconFan.position.set(0,3.15,0);deconRoom.add(deconFan);
 const deconFanHub=new THREE.Mesh(new THREE.CylinderGeometry(.12,.12,.18,12),metal);deconFanHub.rotation.x=Math.PI/2;deconFan.add(deconFanHub);
 for(let i=0;i<4;i++){const blade=new THREE.Mesh(new THREE.BoxGeometry(.09,.62,.045),metal);blade.position.y=.36;blade.rotation.z=i*Math.PI/2;deconFan.add(blade);}
 const deconWarning=new THREE.PointLight(0xb72d36,.75,5,2);deconWarning.position.set(0,2.55,-2.9);deconRoom.add(deconWarning);
 const deconSign=box(1.45,.32,.06,8.35,2.72,-20.08,red,false);

// ACCESSIBLE MEDICAL ROOM 03 — abandoned treatment bay with a damaged gurney.
box(7.5,.3,9.5,8.25,-.18,-44,floor,false);
box(7.5,.3,9.5,8.25,3.8,-44,concrete,false);
box(.3,4,9.5,12,1.8,-44,concrete);
box(7.5,4,.3,8.25,1.8,-48.75,concrete);
box(7.5,4,.3,8.25,1.8,-39.25,concrete);
box(.28,4,.22,4.5,1.8,-45.35,metal);box(.28,4,.22,4.5,1.8,-42.65,metal);
box(.3,.28,2.9,4.5,3.72,-44,metal);
const medicalBay=new THREE.Group();medicalBay.position.set(8.15,0,-44);scene.add(medicalBay);
const bedFrame=new THREE.Mesh(new THREE.BoxGeometry(2.15,.16,.9),metal);bedFrame.position.set(0,.82,0);medicalBay.add(bedFrame);
const mattress=new THREE.Mesh(new THREE.BoxGeometry(2.05,.22,.82),material(0x555653,.95));mattress.position.set(0,1.01,0);medicalBay.add(mattress);
for(const x of [-.88,.88])for(const z of [-.3,.3]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.045,.055,.78,8),metal);leg.position.set(x,.39,z);medicalBay.add(leg)}
const pillow=new THREE.Mesh(new THREE.BoxGeometry(.52,.13,.62),material(0x77756d,.98));pillow.position.set(-.62,1.19,0);medicalBay.add(pillow);
const monitor=box(.62,.52,.12,9.95,2.05,-46.8,material(0x151b1c,.4,.3));
const monitorScreen=box(.48,.32,.025,9.95,2.05,-46.72,material(0x5c2529,.25,.1));
const medicalLamp=new THREE.PointLight(0xb52d37,1.05,9,2);medicalLamp.position.set(8.3,3.05,-44);scene.add(medicalLamp);
// Ceiling ventilation fan in the medical bay; its slow rotation adds subtle movement.
const ventFan=new THREE.Group();ventFan.position.set(8.35,3.42,-44);scene.add(ventFan);
const fanHub=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,.12,12),metal);ventFan.add(fanHub);
for(let i=0;i<4;i++){const blade=new THREE.Mesh(new THREE.BoxGeometry(.72,.045,.12),material(0x45494a,.58,.55));blade.position.x=.38;blade.rotation.y=i*Math.PI/2;ventFan.add(blade)}
const fanGuard=new THREE.Mesh(new THREE.TorusGeometry(.78,.035,6,28),metal);fanGuard.rotation.x=Math.PI/2;ventFan.add(fanGuard);
const medicalAlarm=new THREE.PointLight(0xd52b35,0,5,2);medicalAlarm.position.set(8.4,2.7,-47.9);scene.add(medicalAlarm);
box(1.5,.08,.42,8.3,3.56,-44,material(0x9b343b,.3),false);
// A small framed warning image marks the former treatment bay.
{
 const frame=new THREE.Group();frame.position.set(11.82,2,-44);frame.rotation.y=-Math.PI/2;scene.add(frame);
 const fm=material(0x282522,.48,.72),w=1.05,h=1.35;
 const backing=new THREE.Mesh(new THREE.BoxGeometry(w,h,.12),dark);frame.add(backing);
 for(const [x,y,bw,bh] of [[0,h/2-.04,w,.08],[0,-h/2+.04,w,.08],[-w/2+.04,0,.08,h],[w/2-.04,0,.08,h]]){
  const rail=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,.16),fm);rail.position.set(x,y,.035);frame.add(rail);
 }
 const art=new THREE.Mesh(new THREE.PlaneGeometry(w-.18,h-.18),new THREE.MeshStandardMaterial({map:makeArchiveTexture(3),roughness:.92}));
 art.position.z=.067;frame.add(art);
}
// ACCESSIBLE OBSERVATION ROOM 02 — glass specimen containment bay.
box(7.5,.3,9.5,-8.25,-.18,-36,floor,false);
box(7.5,.3,9.5,-8.25,3.8,-36,concrete,false);
box(.3,4,9.5,-12,1.8,-36,concrete);
box(7.5,4,.3,-8.25,1.8,-40.75,concrete);
box(7.5,4,.3,-8.25,1.8,-31.25,concrete);
box(.28,4,.22,-4.5,1.8,-37.35,metal);box(.28,4,.22,-4.5,1.8,-34.65,metal);
box(.3,.28,2.9,-4.5,3.72,-36,metal);
const chamber=new THREE.Group();chamber.position.set(-8.4,0,-36);scene.add(chamber);
const glass=new THREE.Mesh(new THREE.CylinderGeometry(.78,.78,2.45,24,1,true),new THREE.MeshPhysicalMaterial({color:0x9ab8b8,transparent:true,opacity:.2,roughness:.08,metalness:.18,side:THREE.DoubleSide}));
glass.position.y=1.42;chamber.add(glass);
const ringMat=material(0x687174,.35,.8);
for(const y of [.22,2.65]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.8,.075,8,24),ringMat);ring.rotation.x=Math.PI/2;ring.position.y=y;chamber.add(ring)}
const specimen=new THREE.Group();specimen.position.y=.35;chamber.add(specimen);
const specimenMat=material(0x252326,.9),specimenBone=material(0x57504a,.85);
const specimenBody=new THREE.Mesh(new THREE.SphereGeometry(.38,12,10),specimenMat);specimenBody.scale.set(.72,1.55,.65);specimenBody.position.y=1.15;specimen.add(specimenBody);
const specimenHead=new THREE.Mesh(new THREE.SphereGeometry(.27,12,10),specimenBone);specimenHead.scale.set(.85,1.15,.75);specimenHead.position.set(0,1.85,.08);specimen.add(specimenHead);
const specimenEyes=new THREE.Mesh(new THREE.SphereGeometry(.045,8,8),new THREE.MeshBasicMaterial({color:0xb72d36}));specimenEyes.position.set(-.09,1.88,.31);specimen.add(specimenEyes);
const specimenEye2=specimenEyes.clone();specimenEye2.position.x=.09;specimen.add(specimenEye2);
const chamberLight=new THREE.PointLight(0x9b343b,.9,6,2);chamberLight.position.set(-8.4,2.4,-36);scene.add(chamberLight);
box(1.7,.08,.5,-8.4,3.56,-36,material(0x9b343b,.3),false);
const observationLabel=box(1.4,.28,.05,-8.4,2.95,-38.7,red,false);
// Doorway pillars and lintel leave a clear 2.5-unit passage from the corridor.
box(.28,4,.22,4.5,1.8,-17.35,metal);box(.28,4,.22,4.5,1.8,-14.65,metal);
box(.3,.28,2.9,4.5,3.72,-16,metal);
const archiveLamp=new THREE.PointLight(0xc3a77c,1.15,10,2);archiveLamp.position.set(8.4,3.05,-16);scene.add(archiveLamp);
box(1.5,.08,.42,8.4,3.56,-16,material(0xb8a47f,.3),false);
// A framed, procedural archive image on the room's far wall.
{
 const frame=new THREE.Group();frame.position.set(11.82,2,-16);frame.rotation.y=-Math.PI/2;scene.add(frame);
 const fm=material(0x282522,.48,.72),w=1.35,h=1.65;
 const back=new THREE.Mesh(new THREE.BoxGeometry(w,h,.12),dark);frame.add(back);
 for(const [x,y,bw,bh] of [[0,h/2-.045,w,.09],[0,-h/2+.045,w,.09],[-w/2+.045,0,.09,h],[w/2-.045,0,.09,h]]){
  const rail=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,.16),fm);rail.position.set(x,y,.035);frame.add(rail);
 }
 const art=new THREE.Mesh(new THREE.PlaneGeometry(w-.2,h-.2),new THREE.MeshStandardMaterial({map:makeArchiveTexture(2),roughness:.92}));
 art.position.z=.067;frame.add(art);
}
for(let z=9;z>-54;z-=6){box(9,.12,.18,0,3.55,z,metal,false);box(.18,.22,.18,-4.25,3.55,z,red,false);box(.18,.22,.18,4.25,3.55,z,red,false);const lamp=new THREE.PointLight(z%12===9?0x9aa9b6:0xb12c34,z%12===9?1.1:.6,7,2);lamp.position.set(0,3.35,z-2);scene.add(lamp);box(1.1,.08,.42,0,3.57,z-2,material(0x9aa0a3,.3),false)}
for(const side of [-1,1])for(let z=3;z>-49;z-=12){box(2.2,2.9,.18,side*3.35,1.45,z-3,metal);box(.08,2.55,1.8,side*4.05,1.45,z-3.1,material(0x10191d,.25,.3),false);box(.08,.07,1.8,side*4.02,2.75,z-3.1,red,false);box(.08,.07,1.8,side*4.02,.15,z-3.1,metal,false);box(.1,2.7,.08,side*4.02,1.45,z-4,metal,false);const glow=new THREE.PointLight(0x9b3035,.35,4);glow.position.set(side*3.4,2,z-3);scene.add(glow)}
box(8,3.4,.4,0,1.7,-51,metal);box(2.2,2.7,.2,0,1.5,-50.72,dark);box(.12,2.5,.12,-1.05,1.5,-50.55,red);box(.12,2.5,.12,1.05,1.5,-50.55,red);
for(let z=5;z>-46;z-=10){box(.65,.8,.65,-3.45,.4,z-1,metal);box(.68,.08,.68,-3.45,.83,z-1,red);box(.5,1.1,.5,3.5,.55,z-5,concrete)}
for(const x of [-3.65,-3.3,3.3,3.65]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,63,8),metal);p.rotation.x=Math.PI/2;p.position.set(x,3.25,-21);scene.add(p)}
for(let z=7;z>-53;z-=4)box(.06,.08,1.8,0,3.62,z,dark,false);

/* FACILITY ARTWORK: framed archive images along selected corridor sections.
   ARCHIVE 05 is intentionally left empty for the creator's later image. */
function makeArchiveTexture(kind){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=320;
 const ctx=canvas.getContext('2d');
 const palettes=[['#151a1c','#59605c','#a5a08a'],['#171719','#363b40','#a1a5a1'],['#1b2020','#4c554f','#b1a58d'],['#17181c','#3d3031','#a45a55']];
 const p=palettes[kind%palettes.length];
 ctx.fillStyle=p[0];ctx.fillRect(0,0,256,320);
 const grad=ctx.createLinearGradient(0,0,0,320);grad.addColorStop(0,p[1]);grad.addColorStop(1,p[0]);ctx.fillStyle=grad;ctx.fillRect(12,12,232,296);
 if(kind===0){
   ctx.fillStyle=p[2];ctx.beginPath();ctx.arc(174,76,28,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#202426';ctx.beginPath();ctx.moveTo(12,220);ctx.lineTo(76,132);ctx.lineTo(122,203);ctx.lineTo(177,119);ctx.lineTo(244,215);ctx.lineTo(244,308);ctx.lineTo(12,308);ctx.fill();
   ctx.fillStyle='#0c1012';for(let x=28;x<235;x+=28){ctx.fillRect(x,176+(x%3)*9,5,132);ctx.beginPath();ctx.moveTo(x-15,190);ctx.lineTo(x+2,130);ctx.lineTo(x+20,190);ctx.fill()}
 }else if(kind===1){
   ctx.fillStyle='#0b0d0e';ctx.fillRect(52,42,152,225);ctx.fillStyle=p[2];
   ctx.beginPath();ctx.ellipse(128,112,39,51,0,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#17191b';ctx.beginPath();ctx.moveTo(45,265);ctx.quadraticCurveTo(55,174,128,172);ctx.quadraticCurveTo(202,174,211,265);ctx.fill();
   ctx.fillStyle='#0a0c0d';ctx.fillRect(92,105,14,5);ctx.fillRect(151,105,14,5);
 }else if(kind===2){
   ctx.strokeStyle=p[2];ctx.lineWidth=2;
   for(let y=55;y<260;y+=42){ctx.beginPath();ctx.moveTo(35,y);ctx.lineTo(220,y);ctx.stroke()}
   ctx.beginPath();ctx.arc(128,151,66,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(128,151,35,0,Math.PI*2);ctx.stroke();
   for(let a=0;a<Math.PI*2;a+=Math.PI/4){ctx.beginPath();ctx.moveTo(128+Math.cos(a)*35,151+Math.sin(a)*35);ctx.lineTo(128+Math.cos(a)*92,151+Math.sin(a)*92);ctx.stroke()}
 }else{
   ctx.fillStyle='#0a0d0f';ctx.fillRect(30,34,196,250);
   ctx.fillStyle=p[2];ctx.fillRect(46,50,164,218);
   ctx.fillStyle='#151719';ctx.beginPath();ctx.moveTo(55,248);ctx.lineTo(92,112);ctx.lineTo(128,248);ctx.lineTo(165,112);ctx.lineTo(201,248);ctx.fill();
   ctx.fillStyle='#8c3438';ctx.fillRect(119,74,18,18);
 }
 ctx.strokeStyle='#c2b9a2';ctx.globalAlpha=.35;ctx.lineWidth=1;ctx.strokeRect(17,17,222,286);ctx.globalAlpha=1;
 ctx.fillStyle='#d2c8ad';ctx.font='10px monospace';ctx.fillText(['SECTOR 01','PERSONNEL','RESEARCH','INCIDENT 04'][kind%4],22,294);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function addArchivePainting(side,z,kind,reserved=false){
 const frame=new THREE.Group();frame.position.set(side*4.285,1.95,z);frame.rotation.y=side===-1?Math.PI/2:-Math.PI/2;scene.add(frame);
 const frameMat=material(0x282522,.48,.72),backMat=material(0x090b0d,.95);
 const w=1.18,h=1.48;
 const backing=new THREE.Mesh(new THREE.BoxGeometry(w,h,.12),backMat);frame.add(backing);
 const border=.075;
 for(const [x,y,bw,bh] of [[0,h/2-border/2,w,border],[0,-h/2+border/2,w,border],[-w/2+border/2,0,border,h],[w/2-border/2,0,border,h]]){
   const rail=new THREE.Mesh(new THREE.BoxGeometry(bw,bh,.16),frameMat);rail.position.set(x,y,.035);frame.add(rail);
 }
 if(!reserved){
   const art=new THREE.Mesh(new THREE.PlaneGeometry(w-.2,h-.2),new THREE.MeshStandardMaterial({map:makeArchiveTexture(kind),roughness:.92,metalness:0}));
   art.position.z=.067;frame.add(art);
 }else{
   const slot=new THREE.Mesh(new THREE.PlaneGeometry(w-.2,h-.2),material(0x111416,.95));
   slot.position.z=.067;frame.add(slot);
   const tag=new THREE.Mesh(new THREE.BoxGeometry(.52,.035,.02),red);tag.position.set(0,-h/2-.09,.06);frame.add(tag);
 }
}
addArchivePainting(-1,-5,0);
addArchivePainting(1,-17,1);
addArchivePainting(-1,-29,2);
addArchivePainting(1,-41,3);
addArchivePainting(-1,-45,0,true);

for(let z=0;z>-48;z-=8){box(1.15,.025,1.5,0,-.015,z,metal,false);box(.22,.012,.9,0,.005,z,red,false);box(.35,.38,.06,4.25,2.35,z-2,red,false)}

/* NIGHTFALL CREATURE: a visible stalker with light-reactive pursuit. */
const creature=new THREE.Group();
const skin=material(0x171719,.96),bone=material(0x343238,.8),eyeMat=new THREE.MeshBasicMaterial({color:0xff2635});
const limbs=[],creatureLegs=[];
function creaturePart(geo,mat,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=true;m.receiveShadow=true;creature.add(m);return m}
creaturePart(new THREE.SphereGeometry(.46,20,16),skin,0,1.62,0,.68,1.58,.48);
creaturePart(new THREE.CapsuleGeometry(.2,.6,6,12),bone,0,1.5,.12,.7,1.2,.35);
const skull=creaturePart(new THREE.SphereGeometry(.34,20,16),bone,0,2.78,.13,.88,1.2,.8);
creaturePart(new THREE.SphereGeometry(.29,16,12),skin,0,2.59,.23,.88,.72,.8);
for(const side of [-1,1]){
 creaturePart(new THREE.SphereGeometry(.075,12,10),eyeMat,side*.145,2.84,.43);
 creaturePart(new THREE.ConeGeometry(.045,.17,7),bone,side*.13,2.48,.46,1,1,1);
 const shoulder=creaturePart(new THREE.SphereGeometry(.2,12,10),skin,side*.52,2.05,.02,1.1,1.2,1);
 const arm=creaturePart(new THREE.CapsuleGeometry(.105,.83,5,10),skin,side*.67,1.58,.02,1,1.25,1);
 arm.rotation.z=side*-.18;limbs.push(arm);
 const fore=creaturePart(new THREE.CapsuleGeometry(.075,.72,5,10),skin,side*.79,.94,.06,1,1.2,1);
 fore.rotation.z=side*-.12;
 for(let finger=0;finger<3;finger++){const claw=creaturePart(new THREE.ConeGeometry(.035,.22,7),bone,side*(.83+(finger-1)*.075),.49,.12+(finger%2)*.07);claw.rotation.x=Math.PI;}
 const leg=creaturePart(new THREE.CapsuleGeometry(.12,.75,5,10),skin,side*.24,.65,0,1,1.25,1);leg.rotation.z=side*.08;creatureLegs.push(leg);
 creaturePart(new THREE.ConeGeometry(.045,.18,7),bone,side*.24,.18,.1);
}
// Mutant silhouette upgrade: layered anatomy, exposed ribs, spinal growths and hooked claws.
const mutantFlesh=material(0x090b0d,.98,.02),mutantScar=material(0x3b2428,.92,0),mutantBone=material(0x77716b,.86,.02),mutantBlack=material(0x030405,.42,.08);
// Narrow, elongated neck and a hunched shoulder mass make the creature read as a tall pursuer.
creaturePart(new THREE.CapsuleGeometry(.16,.42,6,12),mutantFlesh,0,2.38,.015,.82,1.35,.8);
creaturePart(new THREE.SphereGeometry(.34,16,12),skin,0,2.12,-.015,1.55,.72,.72);
// Raised clavicles and asymmetric shoulder plates.
for(const side of [-1,1]){
 const plate=creaturePart(new THREE.SphereGeometry(.24,14,10),mutantFlesh,side*.52,2.12,-.015,1.18,.72,1.05);plate.rotation.z=side*-.2;
 const spike=creaturePart(new THREE.ConeGeometry(.105,.48,7),mutantBone,side*.56,2.34,-.08,1,.9,1);spike.rotation.z=side*-.38;
 const elbowSpike=creaturePart(new THREE.ConeGeometry(.065,.31,7),mutantBone,side*.83,1.25,-.04);elbowSpike.rotation.z=side*-.65;
}
// Five raised rib pairs catch the flashlight and give the torso a skeletal profile.
for(let rib=0;rib<5;rib++){
 const y=1.38+rib*.17,span=.27+rib*.025;
 for(const side of [-1,1]){
  const arc=creaturePart(new THREE.TorusGeometry(span,.027,6,18,Math.PI*.78),mutantBone,side*.055,y,.315,1,.72,1);
  arc.rotation.z=side===1?Math.PI*.05:Math.PI*.95;arc.rotation.x=.05;
 }
}
creaturePart(new THREE.BoxGeometry(.08,.72,.07),mutantScar,0,1.54,-.27);
// Jagged vertebrae and dorsal spines down the back.
for(let spine=0;spine<7;spine++){
 const y=2.28-spine*.27,spike=creaturePart(new THREE.ConeGeometry(.075,.34+(spine%2)*.08,6),mutantBone,0,y,-.39);
 spike.rotation.x=-Math.PI/2;spike.rotation.z=(spine%2?-.12:.12);
}
// Deep-set eye sockets, hot red pupils and a split jaw with uneven teeth.
for(const side of [-1,1]){
 const socket=creaturePart(new THREE.SphereGeometry(.115,12,10),mutantBlack,side*.145,2.83,.405,1.2,.72,.45);
 const glow=creaturePart(new THREE.SphereGeometry(.055,12,10),eyeMat,side*.145,2.83,.448,1,.75,.55);
 glow.material=eyeMat;glow.scale.set(.9,.68,.55);
 const cheek=creaturePart(new THREE.ConeGeometry(.09,.28,7),mutantBone,side*.25,2.56,.36);cheek.rotation.z=side*-.45;
}
const jaw=creaturePart(new THREE.BoxGeometry(.34,.13,.16),mutantFlesh,0,2.49,.38,1,.72,1);jaw.rotation.x=-.12;
for(let tooth=0;tooth<8;tooth++){
 const x=(tooth-3.5)*.043;
 const fang=creaturePart(new THREE.ConeGeometry(.022,.11+(tooth%3)*.025,5),mutantBone,x,2.53,.47);fang.rotation.x=Math.PI;
}
// Long hooked fingers and talons extend beyond the forearms.
for(const side of [-1,1]){
 for(let finger=0;finger<4;finger++){
  const x=side*(.72+finger*.045),y=.62-finger*.035;
  const knuckle=creaturePart(new THREE.SphereGeometry(.055,8,7),mutantFlesh,x,y,.13,1,.8,1.25);
  const talon=creaturePart(new THREE.ConeGeometry(.035,.23,6),mutantBone,x+side*.025,y-.13,.2);talon.rotation.x=Math.PI*.82;talon.rotation.z=side*-.12;
 }
}
// Torn tissue strips and scar ridges break up the smooth primitive surfaces.
for(let mark=0;mark<6;mark++){
 const side=mark%2?1:-1,y=1.2+Math.floor(mark/2)*.28;
 const scar=creaturePart(new THREE.BoxGeometry(.025,.19,.018),mutantScar,side*(.22+Math.floor(mark/2)*.035),y,.385);scar.rotation.z=side*.28;
}
creature.position.set(0,0,-38);scene.add(creature);
 // Load the supplied Abyssal Horror GLB over the procedural fallback. The same
 // creature root remains authoritative for AI movement, collision and scares.
 const creatureAssetPath=import.meta.env.BASE_URL+'assets/creatures/Abyssal_Horror.glb';
 characterGLTFLoader.load(creatureAssetPath,gltf=>{
  const model=gltf.scene;
  model.traverse(node=>{if(node.isMesh){node.castShadow=true;node.receiveShadow=true;}});
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
  const scale=3.05/Math.max(size.y,.01);
  model.scale.setScalar(scale);
  const fitted=new THREE.Box3().setFromObject(model);
  model.position.y=-fitted.min.y;
  for(const child of [...creature.children])child.visible=false;
  creature.add(model);
  // The scare-camera clone is created before this asynchronous request finishes.
  // Refresh its children now so the jumpscare uses the same real creature model
  // as gameplay instead of keeping a stale procedural-only copy.
  if(scareCreature3D){
   scareCreature3D.clear();
   const scareModel=model.clone(true);
   scareModel.traverse(node=>{if(node.isMesh){node.castShadow=false;node.receiveShadow=false;}});
   scareCreature3D.add(scareModel);
  }
  if(gltf.animations?.length){const mixer=new THREE.AnimationMixer(model);gltf.animations.forEach((clip,index)=>{if(/idle|walk|run/i.test(clip.name)||index===0)mixer.clipAction(clip).play();});characterMixers.push(mixer);}
  console.info('[NIGHTFALL] Abyssal Horror GLB loaded and scare clone synchronized.');
 },undefined,error=>console.warn('[NIGHTFALL] Abyssal Horror GLB unavailable; procedural creature remains active.',error?.message||error));
let creatureMode='waiting',creatureClock=0,lastScare=0,creatureSearchStage=0,creatureSearchTimer=0,noiseInvestigationTimer=0,creatureStaggerTimer=0;
let creatureModeBeforeFreeze='hunting';
const creatureSightRay=new THREE.Raycaster();let sightCheckTimer=0,lastSightBlocked=false;
const lastNoisePosition=new THREE.Vector3();
// Door-aware navigation keeps the creature inside the facility layout.
// Side rooms can only be entered through their actual corridor openings.
function facilityZone(x,z){
 if(x>4.65&&z<-11.6&&z>-20.4)return 'archive';
 if(x>4.65&&z<-20.6&&z>-29.4)return 'decontamination';
 if(x<-4.65&&z<-20.6&&z>-29.4)return 'generator';
 if(x>4.65&&z<-39.6&&z>-48.4)return 'medical';
 if(x<-4.65&&z<-31.6&&z>-40.4)return 'observation';
 return 'corridor';
}
const facilityDoors={
 archive:{outer:new THREE.Vector3(4.12,0,-16),inner:new THREE.Vector3(4.92,0,-16)},
 decontamination:{outer:new THREE.Vector3(4.12,0,-25),inner:new THREE.Vector3(4.92,0,-25)},
 generator:{outer:new THREE.Vector3(-4.12,0,-25),inner:new THREE.Vector3(-4.92,0,-25)},
 medical:{outer:new THREE.Vector3(4.12,0,-44),inner:new THREE.Vector3(4.92,0,-44)},
 observation:{outer:new THREE.Vector3(-4.12,0,-36),inner:new THREE.Vector3(-4.92,0,-36)}
};
function creaturePathTarget(x,z){
 const from=facilityZone(creature.position.x,creature.position.z),to=facilityZone(x,z);
 if(from===to)return new THREE.Vector3(x,0,z);
 if(from!=='corridor')return facilityDoors[from].outer.clone();
 if(to!=='corridor')return facilityDoors[to].inner.clone();
 return new THREE.Vector3(x,0,z);
}
function moveCreatureToward(x,z,speed,dt){
 const target=creaturePathTarget(x,z);
 const dx=target.x-creature.position.x,dz=target.z-creature.position.z;
 const distanceToTarget=Math.hypot(dx,dz);
 if(distanceToTarget<.035)return true;
 const step=Math.min(speed*dt,distanceToTarget);
 creature.position.x+=dx/distanceToTarget*step;
 creature.position.z+=dz/distanceToTarget*step;
 creature.rotation.y=Math.atan2(dx,dz);
 return distanceToTarget<.16;
}
const scare=document.createElement('div');scare.id='nightfall-scare';scare.innerHTML='<div class="scare-flash"></div>';
Object.assign(scare.style,{position:'fixed',inset:'0',zIndex:'42',display:'none',alignItems:'center',justifyContent:'center',background:'radial-gradient(ellipse at center,#68121b55 0%,#05030788 72%)',pointerEvents:'none'});
document.body.appendChild(scare);
// Use the actual in-game 3D creature for the close-range scare; no flat CSS monster.
const scareCreature3D=creature.clone(true);scareCreature3D.visible=false;scareCreature3D.position.set(0,-1.12,-2.15);scareCreature3D.rotation.y=0;scareCreature3D.scale.setScalar(.02);camera.add(scareCreature3D);
scareCreature3D.traverse(node=>{if(node.isMesh){node.castShadow=false;node.receiveShadow=false;}});
let scareHideTimer=0,scareFrame=0;
function playCreatureScreamer(){
 clearTimeout(scareHideTimer);cancelAnimationFrame(scareFrame);
 scare.style.display='flex';scare.style.animation='none';scare.classList.remove('show');void scare.offsetWidth;scare.style.animation='nightfallScareFlash .62s ease-out both';scare.classList.add('show');
 scareCreature3D.visible=true;scareCreature3D.scale.setScalar(.02);
 const startTime=performance.now(),duration=620;
 const lunge=now=>{const t=Math.min(1,(now-startTime)/duration),ease=1-Math.pow(1-t,4);scareCreature3D.scale.setScalar(.02+ease*.82);scareCreature3D.position.z=-2.15+ease*.28;if(t<1)scareFrame=requestAnimationFrame(lunge);};
 scareFrame=requestAnimationFrame(lunge);
 playSfx('reverse',.72);playSfx('sting',1);playSfx('growl',.95);playScreamerAudio();playSfx('lowHit',.82);
 scareHideTimer=window.setTimeout(()=>{scare.style.display='none';scare.classList.remove('show');scareCreature3D.visible=false;cancelAnimationFrame(scareFrame);},1050);
}

/* NIGHTFALL AUDIO ENGINE — CC0 OGG library with safe procedural fallbacks. */
let audioContext=null,ambientGain=null,audioMasterGain=null,audioLoopBaseVolumes=new Map(),heartbeatTimer=0,playerFootstepTimer=0;
const AUDIO_ROOT=`${import.meta.env.BASE_URL}audio/OGG/`;
const audioFiles={
 windNight:'ambience/amb_wind_night_loop.ogg',distantRumble:'ambience/amb_distant_rumble_loop.ogg',lightSwitch:'objects/light_switch_click.ogg',
 crickets:'ambience/amb_crickets_loop.ogg',
 fluorescent:'ambience/amb_fluorescent_hum_loop.ogg',lowDrone:'ambience/amb_low_drone_loop.ogg',
 radio:'ambience/amb_radio_static_loop.ogg',
 cello:'ambience/amb_cello_dread_loop.ogg',heartbeatLoop:'ambience/amb_heartbeat_loop.ogg',
 doorCreakLong:'objects/door_creak_slow_01.ogg',doorCreakShort:'objects/door_creak_short.ogg',
 doorSlam1:'objects/door_slam_01.ogg',doorSlam2:'objects/door_slam_02.ogg',
 knock:'objects/door_knock_3x.ogg',lockRattle:'objects/lock_rattle_locked.ogg',
 latch:'objects/lock_latch_01.ogg',metalClank:'objects/metal_clank.ogg',
 lightFlicker:'objects/light_flicker_buzz.ogg',chain:'objects/chain_rattle.ogg',
 paper:'objects/paper_rustle_note.ogg',growl:'presence/creature_growl_low.ogg',
 breath1:'presence/breath_slow_01.ogg',breath2:'presence/breath_slow_02.ogg',
 heavyStep:'presence/creature_step_heavy.ogg',passBy:'presence/presence_pass_by.ogg',
 heartbeat:'presence/heartbeat_fast_single.ogg',whisper:'presence/whisper_texture.ogg',
 earRing:'presence/ear_ringing.ogg',tension:'stingers/tension_rise_shepard.ogg',
 tensionNoise:'stingers/tension_rise_noise.ogg',sting:'stingers/stinger_strings_screech.ogg',
 lowHit:'stingers/stinger_hit_low_02.ogg',reverse:'stingers/stinger_reverse_swell_02.ogg',
 discovery:'stingers/discovery_sting.ogg',glitch:'stingers/glitch_sting.ogg',
 pickup:'ui/ui_item_pickup.ogg',notify:'ui/ui_notification_eerie.ogg',
 menuOpen:'ui/ui_menu_open.ogg',menuClose:'ui/ui_menu_close.ogg',
 confirm:'ui/ui_confirm.ogg',error:'ui/ui_error.ogg',click:'ui/ui_click.ogg'
};
const audioCache=new Map(),audioLoops=new Map();
const audioLoadWarnings=new Set();
function audioElement(key){
 const path=audioFiles[key];if(!path)return null;
 if(!audioCache.has(key)){
  const a=new Audio(AUDIO_ROOT+path);a.preload='auto';
  a.addEventListener('error',()=>{
   if(audioLoadWarnings.has(key))return;
   audioLoadWarnings.add(key);
   console.error('[NIGHTFALL] Audio asset failed:',key,a.currentSrc||a.src,'code',a.error?.code);
  },{once:true});
  audioCache.set(key,a);
 }
 return audioCache.get(key);
}
function playProceduralSfx(key,volume=.5,rate=1){
 if(!audioContext||audioContext.state!=='running')return;
 const ctx=audioContext,now=ctx.currentTime,gain=ctx.createGain();
 gain.gain.setValueAtTime(Math.max(.001,Math.min(.8,volume*.42)),now);
 gain.gain.exponentialRampToValueAtTime(.001,now+.22);
 gain.connect(ctx.destination);
 const noise=(duration,filterType='lowpass',frequency=1200)=>{
  const src=ctx.createBufferSource(),buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length)*.8;
  src.buffer=buffer;const filter=ctx.createBiquadFilter();filter.type=filterType;filter.frequency.value=frequency;
  src.connect(filter);filter.connect(gain);src.start(now);src.stop(now+duration);
 };
 const tone=(freq,duration,type='sine',endFreq=freq)=>{
  const osc=ctx.createOscillator();osc.type=type;osc.frequency.setValueAtTime(freq*rate,now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(22,endFreq*rate),now+duration);
  osc.connect(gain);osc.start(now);osc.stop(now+duration);
 };
 if(key.startsWith('step_')){
  const metal=key.includes('metal'),gravel=key.includes('gravel'),paper=key.includes('paper');
  noise(metal?.12:.075,metal?'highpass':'lowpass',metal?1700:gravel?850:paper?2400:650);
  tone(metal?185:gravel?92:paper?260:72,.095,metal?'triangle':'sine',metal?78:42);
 }else if(key.toLowerCase().includes('doorcreak')){
  noise(.72,'bandpass',420);tone(210,.68,'sawtooth',64);tone(430,.54,'triangle',118);
 }else if(key.toLowerCase().includes('doorslam')||key==='lowHit'){
  noise(.32,'lowpass',390);tone(58,.3,'sine',28);tone(920,.075,'triangle',180);
 }else if(key==='lightSwitch'){
  noise(.035,'highpass',2850);tone(1750,.035,'square',760);tone(430,.085,'triangle',175);
 }else if(key==='growl'||key==='heavyStep'||key==='breath1'||key==='breath2'){
  noise(.55,'lowpass',key==='growl'?260:520);tone(key==='growl'?58:82,.52,'sawtooth',key==='growl'?34:48);
 }else if(key==='knock'||key==='latch'||key==='metalClank'||key==='lockRattle'){
  noise(.14,'highpass',key==='metalClank'?2100:1250);tone(key==='metalClank'?320:145,.13,'triangle',72);
 }else{
  noise(.18,'bandpass',key==='sting'||key==='tension'?1800:950);tone(key==='sting'||key==='tension'?440:120,.2,'sine',key==='sting'?95:58);
 }
}
function playScreamerAudio(){
 if(!audioContext||audioContext.state!=='running')return;
 const ctx=audioContext,now=ctx.currentTime,master=ctx.createGain();master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(Math.max(.02,gameSettings.master*gameSettings.sfx*.34),now+.09);master.gain.setValueAtTime(Math.max(.02,gameSettings.master*gameSettings.sfx*.34),now+.72);master.gain.exponentialRampToValueAtTime(.0001,now+1.62);master.connect(ctx.destination);
 const voice=ctx.createOscillator(),vibrato=ctx.createOscillator(),vibratoGain=ctx.createGain(),filter=ctx.createBiquadFilter();voice.type='sawtooth';voice.frequency.setValueAtTime(520,now);voice.frequency.exponentialRampToValueAtTime(1450,now+.42);voice.frequency.exponentialRampToValueAtTime(760,now+1.12);voice.frequency.exponentialRampToValueAtTime(310,now+1.58);vibrato.type='sine';vibrato.frequency.value=8.5;vibratoGain.gain.value=42;vibrato.connect(vibratoGain);vibratoGain.connect(voice.frequency);filter.type='bandpass';filter.frequency.value=1250;filter.Q.value=.75;voice.connect(filter);filter.connect(master);voice.start(now);voice.stop(now+1.64);
 const noise=ctx.createBufferSource(),buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*1.35),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*(1-i/data.length);noise.buffer=buffer;const noiseFilter=ctx.createBiquadFilter();noiseFilter.type='bandpass';noiseFilter.frequency.value=1850;noiseFilter.Q.value=.65;const noiseGain=ctx.createGain();noiseGain.gain.setValueAtTime(.0001,now);noiseGain.gain.exponentialRampToValueAtTime(.24,now+.13);noiseGain.gain.exponentialRampToValueAtTime(.0001,now+1.35);noise.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(master);noise.start(now);noise.stop(now+1.36);
}
function playSfx(key,volume=.55,rate=1){
 volume*=gameSettings.master*gameSettings.sfx;if(volume<=.001)return;
 const base=audioElement(key);
 if(!base){playProceduralSfx(key,volume,rate);return;}
 try{
  const a=base.cloneNode();a.volume=THREE.MathUtils.clamp(volume,0,1);a.playbackRate=rate*(.97+Math.random()*.06);
  a.play().catch(error=>{if(!audioLoadWarnings.has(key)){audioLoadWarnings.add(key);console.warn('[NIGHTFALL] SFX playback failed:',key,error?.name||error);}playProceduralSfx(key,volume,rate);});
 }catch{playProceduralSfx(key,volume,rate);}
}
function playSpatialSfx(key,worldPosition,volume=.6,rate=1){
 volume*=gameSettings.master*gameSettings.sfx;if(volume<=.001)return;
 const base=audioElement(key);
 // Missing spatial OGG must fall back to the same procedural cue as ordinary SFX.
 if(!base){playProceduralSfx(key,volume,rate);return;}
 try{
  const a=base.cloneNode();a.volume=THREE.MathUtils.clamp(volume,0,1);a.playbackRate=rate*(.97+Math.random()*.06);
  if(!audioContext||!audioContext.createPanner){a.play().catch(()=>{});return;}
  const source=audioContext.createMediaElementSource(a),panner=audioContext.createPanner();
  panner.panningModel='HRTF';panner.distanceModel='inverse';panner.refDistance=2.5;panner.maxDistance=32;panner.rolloffFactor=1.35;
  if(panner.positionX){panner.positionX.value=worldPosition.x;panner.positionY.value=worldPosition.y;panner.positionZ.value=worldPosition.z;}
  else panner.setPosition(worldPosition.x,worldPosition.y,worldPosition.z);
  source.connect(panner);panner.connect(audioContext.destination);
  a.addEventListener('ended',()=>{try{source.disconnect();panner.disconnect();}catch{}},{once:true});
  a.play().catch(()=>{});
 }catch{
  // volume already includes the user's master and SFX sliders above.
  // Re-entering playSfx would multiply both sliders a second time.
  playProceduralSfx(key,volume,rate);
 }
}
function updateAudioListener(){
 if(!audioContext)return;
 const listener=audioContext.listener;
 if(listener.positionX){listener.positionX.setValueAtTime(camera.position.x,audioContext.currentTime);listener.positionY.setValueAtTime(camera.position.y,audioContext.currentTime);listener.positionZ.setValueAtTime(camera.position.z,audioContext.currentTime);}
 else listener.setPosition(camera.position.x,camera.position.y,camera.position.z);
 const fx=-Math.sin(yaw),fz=-Math.cos(yaw);
 if(listener.forwardX){listener.forwardX.setValueAtTime(fx,audioContext.currentTime);listener.forwardY.setValueAtTime(0,audioContext.currentTime);listener.forwardZ.setValueAtTime(fz,audioContext.currentTime);listener.upX.setValueAtTime(0,audioContext.currentTime);listener.upY.setValueAtTime(1,audioContext.currentTime);listener.upZ.setValueAtTime(0,audioContext.currentTime);}
 else listener.setOrientation(fx,0,fz,0,1,0);
}
function startAudioLoop(key,volume=.12){
 const base=audioElement(key);if(!base||audioLoops.has(key))return;
 audioLoopBaseVolumes.set(key,volume);
 const a=base.cloneNode();a.loop=true;a.volume=THREE.MathUtils.clamp(volume*gameSettings.master*gameSettings.ambience,0,1);
 audioLoops.set(key,a);
 a.addEventListener('error',()=>console.warn('[NIGHTFALL] Ambient asset unavailable; procedural ambience remains active:',key),{once:true});
 a.play().catch(error=>console.warn('[NIGHTFALL] Audio loop blocked:',key,error?.name||error));
}
function stopAudioLoop(key){
 const a=audioLoops.get(key);if(a){a.pause();a.currentTime=0;audioLoops.delete(key);}
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  audioLoops.forEach(a=>a.pause());
  if(audioContext?.state==='running')audioContext.suspend().catch(()=>{});
 }else{
  if(audioContext?.state==='suspended')audioContext.resume().catch(()=>{});
  audioLoops.forEach(a=>a.play().catch(()=>{}));
 }
});
window.addEventListener('pagehide',()=>audioLoops.forEach(a=>a.pause()));
function setAudioScene(sceneName){
 if(sceneName==='forest'){
  stopAudioLoop('fluorescent');stopAudioLoop('lowDrone');stopAudioLoop('radio');stopAudioLoop('distantRumble');
  startAudioLoop('windNight',.16);startAudioLoop('crickets',.16);startAudioLoop('cello',.08);
 }else{
  stopAudioLoop('windNight');stopAudioLoop('crickets');stopAudioLoop('cello');
  startAudioLoop('fluorescent',.18);startAudioLoop('lowDrone',.19);startAudioLoop('radio',.045);startAudioLoop('distantRumble',.1);
 }
}
function getFootstepSurface(){
 const x=camera.position.x,z=camera.position.z;
 if(x>4.5&&z<-11&&z>-21)return 'paper';
 if(x<-4.5)return 'metal';
 if(x>4.5)return 'concrete';
 if(z>8)return 'gravel';
 return 'concrete';
}
function playFootstep(sprinting=false){
 const surface=getFootstepSurface(),variant=1+Math.floor(Math.random()*4);
 const key='step_'+surface+'_'+String(variant);
 // A missing downloaded file must never silence movement: the Web Audio
 // fallback is started immediately while the OGG request is attempted.
 if(!audioFiles[key])audioFiles[key]='footsteps/step_'+surface+'_'+String(variant).padStart(2,'0')+'.ogg';
 playSfx(key,sprinting?.46:.31,sprinting?1.12:1);
}
for(const surface of ['concrete','gravel','metal','wood','paper']){
 for(let i=1;i<=4;i++)audioFiles['step_'+surface+'_'+i]='footsteps/step_'+surface+'_'+String(i).padStart(2,'0')+'.ogg';
}
function startSoundscape(){
 if(audioContext)return;
 const AudioCtx=window.AudioContext||window.webkitAudioContext;
 if(!AudioCtx)return;
 audioContext=new AudioCtx();
 setAudioScene('forest');
 const master=audioContext.createGain();master.gain.value=gameSettings.master;master.connect(audioContext.destination);audioMasterGain=master;
 ambientGain=audioContext.createGain();ambientGain.gain.value=.13*gameSettings.ambience;ambientGain.connect(master);
 for(const [hz,volume] of [[48,.22],[50.7,.12],[96,.035]]){
   const osc=audioContext.createOscillator(),gain=audioContext.createGain();
   osc.type='sine';osc.frequency.value=hz;gain.gain.value=volume;
   osc.connect(gain);gain.connect(ambientGain);osc.start();
 }
 const hiss=audioContext.createBufferSource();
 const buffer=audioContext.createBuffer(1,audioContext.sampleRate*2,audioContext.sampleRate);
 const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.18;
 hiss.buffer=buffer;hiss.loop=true;
 const filter=audioContext.createBiquadFilter();filter.type='lowpass';filter.frequency.value=190;
 const hissGain=audioContext.createGain();hissGain.gain.value=.08;
 hiss.connect(filter);filter.connect(hissGain);hissGain.connect(master);hiss.start();
}
function soundPulse(freq=72,duration=.12,volume=.07){
 if(!audioContext)return;
 const osc=audioContext.createOscillator(),gain=audioContext.createGain(),now=audioContext.currentTime;
 osc.type='sine';osc.frequency.setValueAtTime(freq,now);osc.frequency.exponentialRampToValueAtTime(Math.max(28,freq*.55),now+duration);
 gain.gain.setValueAtTime(volume*gameSettings.master*gameSettings.sfx,now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);
 osc.connect(gain);gain.connect(audioContext.destination);osc.start(now);osc.stop(now+duration+.02);
}


/* ARCHIVE ROOM INTERACTION: recover a staff incident record. */
const archiveTerminal=new THREE.Group();archiveTerminal.position.set(10.55,0,-18.45);scene.add(archiveTerminal);
const terminalBody=new THREE.Mesh(new THREE.BoxGeometry(.78,1.05,.48),metal);terminalBody.position.y=.53;terminalBody.castShadow=true;archiveTerminal.add(terminalBody);
const terminalScreen=new THREE.Mesh(new THREE.BoxGeometry(.62,.42,.035),new THREE.MeshStandardMaterial({color:0x18312e,emissive:0x1c6555,emissiveIntensity:1.35,roughness:.35}));terminalScreen.position.set(0,.82,.255);archiveTerminal.add(terminalScreen);
const terminalLight=new THREE.PointLight(0x56c9a0,.55,3);terminalLight.position.set(0,1.15,.5);archiveTerminal.add(terminalLight);
let archiveRecordFound=false;
const recordPanel=document.createElement('div');recordPanel.id='archive-record';
recordPanel.innerHTML='<section><small>LAST WIN // RESEARCH FACILITY — ARCHIVE 01</small><h2>INCIDENT REPORT 04</h2><p>Personnel log recovered from the east archive terminal.</p><p class="record-copy">“The lower-level doors were sealed from the inside. The thing in the observation wing reacts to direct light, but it does not stay still for long. If the emergency relays are restored, the main exit should unlock. Do not follow the scraping sound.”</p><button type="button">CLOSE RECORD</button></section>';
Object.assign(recordPanel.style,{position:'fixed',inset:'0',zIndex:'12',display:'none',alignItems:'center',justifyContent:'center',padding:'22px',background:'#020506eF',color:'#e5e0d5',font:'12px IBM Plex Mono,monospace'});
recordPanel.querySelector('section').style.cssText='max-width:520px;width:100%;padding:26px;background:#111719;border:1px solid #56605c;box-shadow:0 0 45px #000';
recordPanel.querySelector('small').style.cssText='color:#a65a5d;letter-spacing:2px;font-size:9px';
recordPanel.querySelector('h2').style.cssText='font:700 28px Barlow Condensed,sans-serif;letter-spacing:3px;margin:18px 0';
recordPanel.querySelector('.record-copy').style.cssText='line-height:1.8;color:#c5c0b5;border-left:2px solid #914047;padding-left:14px;margin:22px 0';
recordPanel.querySelector('button').style.cssText='padding:11px 16px;background:#252d2e;border:1px solid #737b76;color:#fff;font:10px IBM Plex Mono,monospace;letter-spacing:1px';
document.body.appendChild(recordPanel);
function openArchiveRecord(){if(archiveRecordFound)return;archiveRecordFound=true;playSfx('menuOpen',.32);playSfx('discovery',.46);playSfx('paper',.38);recordPanel.style.display='flex';objectiveText.textContent='ARCHIVE RECORD RECOVERED';}
recordPanel.querySelector('button').addEventListener('click',()=>recordPanel.style.display='none');

// OBSERVATION WING: a second recoverable log explains the specimen's response to light.
const observationConsole=new THREE.Group();observationConsole.position.set(-10.45,0,-38.85);scene.add(observationConsole);
const obsDesk=new THREE.Mesh(new THREE.BoxGeometry(1.05,.82,.62),metal);obsDesk.position.y=.41;obsDesk.castShadow=true;observationConsole.add(obsDesk);
const obsPanel=new THREE.Mesh(new THREE.BoxGeometry(.78,.045,.42),new THREE.MeshStandardMaterial({color:0x263b3b,emissive:0x276e68,emissiveIntensity:1.1}));obsPanel.position.set(0,.84,0);observationConsole.add(obsPanel);
const obsGlow=new THREE.PointLight(0x55b9a6,.45,2.8);obsGlow.position.set(0,1.05,.25);observationConsole.add(obsGlow);
let specimenLogFound=false;
const specimenPanel=document.createElement('div');specimenPanel.id='specimen-record';
specimenPanel.innerHTML='<section><small>LAST WIN // RESEARCH FACILITY — OBSERVATION WING</small><h2>SUBJECT 09 — BEHAVIOUR NOTES</h2><p>Recovered terminal entry. Author: Dr. M. Sokolov.</p><p class="record-copy">“Subject 09 tracks movement by sound. Direct light causes a defensive freeze response, but only while the beam remains on its face. It retreats when exposed to a high-intensity flash. Never enter the chamber alone. The containment glass is already fractured.”</p><button type="button">CLOSE RECORD</button></section>';
Object.assign(specimenPanel.style,{position:'fixed',inset:'0',zIndex:'12',display:'none',alignItems:'center',justifyContent:'center',padding:'22px',background:'#020506ef',color:'#e5e0d5',font:'12px IBM Plex Mono,monospace'});
specimenPanel.querySelector('section').style.cssText='max-width:520px;width:100%;padding:26px;background:#111719;border:1px solid #536c68;box-shadow:0 0 45px #000';
specimenPanel.querySelector('small').style.cssText='color:#68aaa0;letter-spacing:2px;font-size:9px';
specimenPanel.querySelector('h2').style.cssText='font:700 26px Barlow Condensed,sans-serif;letter-spacing:2px;margin:18px 0';
specimenPanel.querySelector('.record-copy').style.cssText='line-height:1.8;color:#c5c0b5;border-left:2px solid #568c82;padding-left:14px;margin:22px 0';
specimenPanel.querySelector('button').style.cssText='padding:11px 16px;background:#252d2e;border:1px solid #6a8982;color:#fff;font:10px IBM Plex Mono,monospace;letter-spacing:1px';
document.body.appendChild(specimenPanel);
specimenPanel.querySelector('button').addEventListener('click',()=>specimenPanel.style.display='none');
function openSpecimenLog(){if(specimenLogFound)return;specimenLogFound=true;specimenPanel.style.display='flex';objectiveText.textContent='OBSERVATION LOG RECOVERED';}



// OPTIONAL MINI-TASKS — recover two specimen vials, a field recorder and restore the medical monitor.
let miniTaskCount=0;
const miniTaskTotal=4;
const miniTaskItems=[];
function makeMiniPickup(x,z,label,color=0x9b343b){
 const g=new THREE.Group();g.position.set(x,.35,z);scene.add(g);
 const vial=new THREE.Mesh(new THREE.CylinderGeometry(.095,.095,.42,10),material(0x9ba9a4,.25,.25));vial.position.y=.12;g.add(vial);
 const cap=new THREE.Mesh(new THREE.CylinderGeometry(.11,.11,.07,10),material(color,.35,.4));cap.position.y=.36;g.add(cap);
 const glow=new THREE.PointLight(color,.28,1.8);glow.position.y=.4;g.add(glow);
 miniTaskItems.push({group:g,label,done:false});
}
makeMiniPickup(-10.25,-33.35,'SPECIMEN VIAL A');
makeMiniPickup(-6.15,-38.55,'SPECIMEN VIAL B');
const fieldRecorder=new THREE.Group();fieldRecorder.position.set(6.45,.42,-18.85);scene.add(fieldRecorder);
const recorderBody=new THREE.Mesh(new THREE.BoxGeometry(.42,.18,.3),material(0x333b3d,.55,.55));fieldRecorder.add(recorderBody);
const recorderLed=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:0xb72d36}));recorderLed.position.set(.13,.1,.08);fieldRecorder.add(recorderLed);
miniTaskItems.push({group:fieldRecorder,label:'FIELD RECORDER',done:false});
const monitorTaskPanel=new THREE.Group();monitorTaskPanel.position.set(10.8,1.05,-41.15);scene.add(monitorTaskPanel);
const fuseBox=new THREE.Mesh(new THREE.BoxGeometry(.48,.62,.16),metal);monitorTaskPanel.add(fuseBox);
const fuseScreen=new THREE.Mesh(new THREE.BoxGeometry(.28,.2,.025),material(0x79242b,.35,.1));fuseScreen.position.set(0,.08,.095);monitorTaskPanel.add(fuseScreen);
let medicalMonitorRestored=false;
const miniTaskHud=document.createElement('div');miniTaskHud.id='nightfall-mini-tasks';
miniTaskHud.innerHTML='<b>OPTIONAL TASKS</b><span id="mini-task-count">RECOVERED: 0 / 4</span><small>2 SPECIMEN VIALS · FIELD RECORDER · MEDICAL MONITOR</small>';
Object.assign(miniTaskHud.style,{position:'fixed',left:'18px',top:'168px',zIndex:'6',display:'flex',flexDirection:'column',gap:'6px',maxWidth:'220px',padding:'10px 12px',background:'#070a0dcc',border:'1px solid #59605c',color:'#c9c7bd',font:'8px IBM Plex Mono,monospace',letterSpacing:'1px',pointerEvents:'none'});
document.body.appendChild(miniTaskHud);miniTaskHud.style.display='none';
function refreshMiniTasks(){document.querySelector('#mini-task-count').textContent='COMPLETED: '+miniTaskCount+' / '+miniTaskTotal;}
function completeMiniTask(item){
 if(item.done)return;
 item.done=true;item.group.visible=false;miniTaskCount++;refreshMiniTasks();playSfx('metalClank',.34);playSfx('confirm',.28);
 objectiveText.textContent=item.label+' SECURED — OPTIONAL TASK '+miniTaskCount+'/'+miniTaskTotal;
 soundPulse(620,.12,.07);emitNoise(26,'SOMETHING');
}

/* DR. MIKHAIL — rescued researcher and scripted end-of-mission sacrifice. */
// Mikhail is held inside a sealed cryogenic capsule until the player releases him.
const mikhailCapsule=new THREE.Group();mikhailCapsule.position.set(9.55,0,-43.1);scene.add(mikhailCapsule);
const capsuleGlassMat=new THREE.MeshPhysicalMaterial({color:0x9bb7bd,transparent:true,opacity:.32,roughness:.08,metalness:.22,side:THREE.DoubleSide});
const capsuleGlass=new THREE.Mesh(new THREE.CylinderGeometry(.57,.57,2.55,24,1,true),capsuleGlassMat);capsuleGlass.position.y=1.38;mikhailCapsule.add(capsuleGlass);
const capsuleBase=new THREE.Mesh(new THREE.CylinderGeometry(.64,.68,.18,24),metal);capsuleBase.position.y=.12;mikhailCapsule.add(capsuleBase);
const capsuleTop=new THREE.Mesh(new THREE.CylinderGeometry(.65,.58,.2,24),metal);capsuleTop.position.y=2.72;mikhailCapsule.add(capsuleTop);
for(const y of [.28,2.55]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.59,.065,8,24),metal);ring.rotation.x=Math.PI/2;ring.position.y=y;mikhailCapsule.add(ring);}
const capsuleStatus=new THREE.PointLight(0xb72d36,.8,4);capsuleStatus.position.set(0,2.35,.2);mikhailCapsule.add(capsuleStatus);
let capsuleOpening=false,capsuleOpenTime=0;
const mikhail=new THREE.Group();mikhail.position.set(9.55,0,-43.1);mikhail.visible=false;scene.add(mikhail);
const mikhailNameplate=createNameplate('МИХАИЛ');mikhailNameplate.position.set(0,2.38,0);mikhail.add(mikhailNameplate);
const mikhailCoat=material(0x454b4b,.92),mikhailSkin=material(0x9b8272,.9),mikhailDark=material(0x242729,.95);
const mikhailTorso=new THREE.Mesh(new THREE.CapsuleGeometry(.29,.72,4,8),mikhailCoat);mikhailTorso.position.y=1.18;mikhail.add(mikhailTorso);
const mikhailHead=new THREE.Mesh(new THREE.SphereGeometry(.22,12,10),mikhailSkin);mikhailHead.position.set(0,1.88,0);mikhail.add(mikhailHead);
const mikhailHair=new THREE.Mesh(new THREE.SphereGeometry(.225,10,8),mikhailDark);mikhailHair.scale.set(1,.48,1);mikhailHair.position.set(0,2.02,-.025);mikhail.add(mikhailHair);
const mikhailArms=[],mikhailLegs=[];
for(const side of [-1,1]){
 const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.085,.55,3,6),mikhailCoat);arm.position.set(side*.39,1.25,0);arm.rotation.z=side*-.12;mikhail.add(arm);mikhailArms.push(arm);
 const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.105,.62,3,6),mikhailDark);leg.position.set(side*.14,.48,0);mikhail.add(leg);mikhailLegs.push(leg);
}
const daughterPhoto=new THREE.Group();
// Keep the photograph in Mikhail's hand, in local character space (not world coordinates).
daughterPhoto.position.set(.37,1.48,-.24);daughterPhoto.rotation.y=-.2;mikhail.add(daughterPhoto);
const photoFrame=new THREE.Mesh(new THREE.BoxGeometry(.27,.34,.035),metal);daughterPhoto.add(photoFrame);
const photoFace=new THREE.Mesh(new THREE.CircleGeometry(.075,12),material(0xb9a18b));photoFace.position.z=.021;daughterPhoto.add(photoFace);
// Dr. Mikhail keeps his articulated procedural body so the rescue/death cutscene can animate his arms and legs. The supplied male GLB is a static, unrigged mesh and is used only for the menu NPC.
const mikhailLight=new THREE.PointLight(0xb6c4c0,.42,3);mikhailLight.position.set(9.5,2.2,-43.1);scene.add(mikhailLight);
let mikhailRescued=false,mikhailScenePlayed=false,mikhailDead=false,mikhailTime=0,mikhailImpactPlayed=false;
const mikhailPanel=document.createElement('div');mikhailPanel.id='mikhail-dialogue';
mikhailPanel.innerHTML='<section><small>LAST WIN // RESEARCH FACILITY</small><h2>DR. MIKHAIL</h2><p>“You opened the capsule… I thought they had sealed me in here forever. My daughter is waiting outside this place. I have to get you to the exit.”</p><p class="record-copy">He shows you a small photograph. “If I do not make it, tell her that her father loves her. The creature follows sound. Stay close, and do not let it separate you.”</p><button type="button">HELP MIKHAIL</button></section>';
Object.assign(mikhailPanel.style,{position:'fixed',inset:'0',zIndex:'14',display:'none',alignItems:'center',justifyContent:'center',padding:'22px',background:'#020506ed',color:'#e5e0d5',font:'12px IBM Plex Mono,monospace'});
mikhailPanel.querySelector('section').style.cssText='max-width:520px;width:100%;padding:26px;background:#111719;border:1px solid #737b76;box-shadow:0 0 45px #000';
mikhailPanel.querySelector('small').style.cssText='color:#a65a5d;letter-spacing:2px;font-size:9px';
mikhailPanel.querySelector('h2').style.cssText='font:700 28px Barlow Condensed,sans-serif;letter-spacing:3px;margin:18px 0';
mikhailPanel.querySelector('p').style.cssText='line-height:1.8;color:#d4d0c7';
mikhailPanel.querySelector('.record-copy').style.cssText='line-height:1.8;color:#c5c0b5;border-left:2px solid #914047;padding-left:14px;margin:22px 0';
mikhailPanel.querySelector('button').style.cssText='padding:11px 16px;background:#252d2e;border:1px solid #737b76;color:#fff;font:10px IBM Plex Mono,monospace;letter-spacing:1px';
document.body.appendChild(mikhailPanel);
function rescueMikhail(){
 if(mikhailRescued)return;
 mikhailRescued=true;capsuleOpening=true;capsuleOpenTime=0;mikhail.visible=true;playSfx('doorCreakLong',.68);window.setTimeout(()=>playSfx('latch',.46),900);playSfx('reverse',.3);
 mikhailPanel.style.display='flex';
 objectiveText.textContent='CRYO CAPSULE OPENING — HELP DR. MIKHAIL';
 soundPulse(32,.72,.15);emitNoise(44,'THE CAPSULE');
}
mikhailPanel.querySelector('button').addEventListener('click',()=>{mikhailPanel.style.display='none';});
const mikhailCutscene=document.createElement('div');mikhailCutscene.id='mikhail-cutscene';
mikhailCutscene.innerHTML='<div class="scene-line">MIKHAIL: “RUN! I WILL HOLD IT BACK!”</div>';
Object.assign(mikhailCutscene.style,{position:'fixed',inset:'0',zIndex:'20',display:'none',alignItems:'flex-end',justifyContent:'center',padding:'12vh 8vw',background:'linear-gradient(transparent 35%,#000d)',color:'#fff',font:'600 14px IBM Plex Mono,monospace',letterSpacing:'1px',textAlign:'center',textShadow:'0 2px 8px #000',pointerEvents:'none'});
document.body.appendChild(mikhailCutscene);
function beginMikhailAttack(){
 if(mikhailScenePlayed||!mikhailRescued)return;
 mikhailScenePlayed=true;mikhailTime=0;mikhailImpactPlayed=false;creatureMode='cutscene';
 // Place the attack in front of the player's first-person camera and lock the shot.
 camera.position.set(0,1.68,-47.25);yaw=0;pitch=0;
 creature.position.set(0,0,-49.0);
 mikhail.position.set(0,0,-48.15);mikhail.rotation.y=Math.PI;
 mikhailCutscene.style.display='flex';mikhailCutscene.querySelector('.scene-line').textContent='MIKHAIL: “RUN! I WILL HOLD IT BACK!”';
 objectiveText.textContent='MIKHAIL IS HOLDING THE CREATURE — ESCAPE!';
}

 /* FIRST OBJECTIVE: restore power at three facility relays. */
const relayData=[];
const relayGlow=new THREE.MeshStandardMaterial({color:0x9b242c,emissive:0x5b080d,emissiveIntensity:1.2,metalness:.35,roughness:.4});
const relayDone=new THREE.MeshStandardMaterial({color:0x39a878,emissive:0x12633d,emissiveIntensity:1.4});
for(let i=0;i<3;i++){
 const x=i===1?2.45:-2.45,z=-9-i*13;
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
 const base=new THREE.Mesh(new THREE.BoxGeometry(.85,1.35,.42),metal);base.position.y=.68;base.castShadow=true;g.add(base);
 const screen=new THREE.Mesh(new THREE.BoxGeometry(.56,.48,.06),dark);screen.position.set(0,.92,.245);g.add(screen);
 const lamp=new THREE.Mesh(new THREE.SphereGeometry(.105,12,8),relayGlow);lamp.position.set(0,1.23,.27);g.add(lamp);
 const label=new THREE.Mesh(new THREE.BoxGeometry(.35,.035,.02),red);label.position.set(0,.62,.28);g.add(label);
 relayData.push({group:g,lamp,active:false,index:i});
}
const objectiveText=document.createElement('div');objectiveText.id='objective-progress';objectiveText.textContent='POWER RELAYS  0 / 3';
Object.assign(objectiveText.style,{position:'fixed',top:'78px',right:'27px',zIndex:'4',color:'#e4d7d7',font:'10px IBM Plex Mono,monospace',letterSpacing:'1px',textShadow:'0 2px 8px #000',pointerEvents:'none'});
document.body.appendChild(objectiveText);objectiveText.style.display='none';
const interactHint=document.createElement('button');interactHint.id='interact-hint';interactHint.textContent='[ E ]  ACTIVATE RELAY';
Object.assign(interactHint.style,{position:'fixed',left:'50%',bottom:'17%',transform:'translateX(-50%)',zIndex:'7',padding:'12px 16px',background:'#080a0ddd',border:'1px solid #9c343a',color:'#fff',font:'10px IBM Plex Mono,monospace',letterSpacing:'1px',display:'none',cursor:'pointer',whiteSpace:'nowrap'});
document.body.appendChild(interactHint);

// THREE MOBILE-FRIENDLY POWER RESTORATION PUZZLES.
let activeRelayPuzzle=null,relayPuzzleValues=[0,0,0],relayPuzzleSequenceIndex=0;
const relayPuzzlePanel=document.createElement('div');relayPuzzlePanel.id='nightfall-relay-puzzle';
relayPuzzlePanel.innerHTML='<section><small class="relay-kicker">FACILITY POWER SYSTEM</small><h2 class="relay-title">POWER RELAY</h2><p class="relay-description"></p><div class="relay-status"></div><div class="relay-controls"><button data-control="0">NODE 1</button><button data-control="1">NODE 2</button><button data-control="2">NODE 3</button></div><div class="relay-progress"></div><button class="relay-cancel">CLOSE PANEL</button></section>';
Object.assign(relayPuzzlePanel.style,{position:'fixed',inset:'0',zIndex:'27',display:'none',alignItems:'center',justifyContent:'center',padding:'16px',background:'#030708ed',color:'#eee',font:'10px IBM Plex Mono,monospace',textAlign:'center'});
relayPuzzlePanel.querySelector('section').style.cssText='width:min(440px,100%);padding:22px;background:#101719;border:1px solid #477d78;box-shadow:0 0 42px #164c46';
relayPuzzlePanel.querySelector('.relay-kicker').style.cssText='color:#75b9ad;letter-spacing:2px;font-size:9px';
relayPuzzlePanel.querySelector('.relay-title').style.cssText='font:800 34px Barlow Condensed,sans-serif;letter-spacing:3px;margin:10px 0';
relayPuzzlePanel.querySelector('.relay-description').style.cssText='color:#bdc8c4;line-height:1.7;min-height:42px';
relayPuzzlePanel.querySelector('.relay-status').style.cssText='padding:12px;background:#080e10;color:#a8d7ce;letter-spacing:1px;line-height:1.8;margin:14px 0';
relayPuzzlePanel.querySelector('.relay-controls').style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px';
for(const b of relayPuzzlePanel.querySelectorAll('.relay-controls button'))b.style.cssText='min-height:74px;padding:8px 4px;background:#1a3030;border:1px solid #5b9d92;color:#fff;font:700 11px IBM Plex Mono,monospace;touch-action:manipulation';
relayPuzzlePanel.querySelector('.relay-progress').style.cssText='min-height:28px;padding:12px;color:#a8d7ce;letter-spacing:1px';
relayPuzzlePanel.querySelector('.relay-cancel').style.cssText='width:100%;min-height:46px;background:#171c1e;border:1px solid #59605c;color:#ddd;font:10px IBM Plex Mono,monospace;touch-action:manipulation';
document.body.appendChild(relayPuzzlePanel);
function refreshRelayPuzzle(){
 if(!activeRelayPuzzle)return;
 const p=activeRelayPuzzle;
 const controls=[...relayPuzzlePanel.querySelectorAll('[data-control]')];
 if(p.type==='sequence'){
  controls.forEach((b,i)=>{b.textContent='BREAKER '+(i+1);b.disabled=false;});
  relayPuzzlePanel.querySelector('.relay-status').textContent='SIGNAL: '+p.sequence.map(n=>n+1).join('  →  ');
  relayPuzzlePanel.querySelector('.relay-progress').textContent='INPUT: '+relayPuzzleSequenceIndex+' / '+p.sequence.length;
 }else{
  controls.forEach((b,i)=>{b.textContent=(p.type==='route'?'ROUTE ':'VOLTAGE ')+(i+1)+'\nSETTING: '+(relayPuzzleValues[i]+1);b.disabled=false;});
  relayPuzzlePanel.querySelector('.relay-status').textContent=p.type==='route'?'ALIGN EACH CONDUIT NODE TO COMPLETE THE CIRCUIT.':'BALANCE ALL THREE VOLTAGE REGULATORS.';
  relayPuzzlePanel.querySelector('.relay-progress').textContent='TARGET SETTINGS ARE MARKED ON THE RELAY PANEL: '+p.target.map(n=>n+1).join('  /  ');
 }
}
function startRelayPuzzle(relay){
 const configs=[
  {type:'route',title:'ROUTE THE CIRCUIT',description:'Rotate each conduit node until the power route matches the required alignment.',target:[1,3,2]},
  {type:'voltage',title:'BALANCE VOLTAGE',description:'Calibrate the three regulators. Each tap advances its setting.',target:[2,0,3]},
  {type:'sequence',title:'BREAKER OVERRIDE',description:'Repeat the emergency breaker signal in the correct order.',sequence:[2,0,1,2]}
 ];
 activeRelayPuzzle={...configs[relay.index],relay};relayPuzzleValues=[0,0,0];relayPuzzleSequenceIndex=0;playSfx('lightFlicker',.34);playSfx('metalClank',.24);
 relayPuzzlePanel.querySelector('.relay-title').textContent=activeRelayPuzzle.title;
 relayPuzzlePanel.querySelector('.relay-description').textContent=activeRelayPuzzle.description;
 relayPuzzlePanel.style.display='flex';refreshRelayPuzzle();document.exitPointerLock?.();
}
function applyRelayCompletion(relay){
 if(!relay||relay.active)return;
 relay.active=true;relay.lamp.material=relayDone;relayCount=relayData.filter(item=>item.active).length;
 activeRelayPuzzle=null;relayPuzzlePanel.style.display='none';playSfx('latch',.48);playSfx('discovery',.34);
 objectiveText.textContent='POWER RELAYS  '+relayCount+' / 3';soundPulse(720,.2,.1);emitNoise(42,'THE RESTORED RELAY');
 if(relayCount===3){tryUnlockExit();interactHint.style.display='none';}
}
function finishRelayPuzzle(){
 const relay=activeRelayPuzzle?.relay;if(!relay)return;
 if(multiplayer.isInMatch()){
  if(multiplayer.getRole()!=='SURVIVOR'){objectiveText.textContent='THE KILLER CANNOT RESTORE FACILITY SYSTEMS';return;}
  multiplayer.completeRelay(relay.index,response=>{
   if(!response?.success){objectiveText.textContent=response?.error||'RELAY SYNC FAILED — TRY AGAIN';return;}
   applyRelayCompletion(relay);
  });
  return;
 }
 applyRelayCompletion(relay);
}
relayPuzzlePanel.querySelectorAll('[data-control]').forEach(button=>button.addEventListener('click',()=>{
 if(!activeRelayPuzzle)return;
 const i=Number(button.dataset.control),p=activeRelayPuzzle;
 if(p.type==='sequence'){
  if(i===p.sequence[relayPuzzleSequenceIndex]){relayPuzzleSequenceIndex++;playSfx('click',.22,.92+i*.08);soundPulse(420+i*75,.08,.05);if(relayPuzzleSequenceIndex>=p.sequence.length){finishRelayPuzzle();return;}}
  else{relayPuzzleSequenceIndex=0;playSfx('error',.34);playSfx('metalClank',.22);soundPulse(62,.18,.1);emitNoise(18,'THE FAILED BREAKER');}
 }else{
  relayPuzzleValues[i]=(relayPuzzleValues[i]+1)%4;playSfx('click',.2,.9+relayPuzzleValues[i]*.08);soundPulse(260+relayPuzzleValues[i]*55,.06,.04);
  if(relayPuzzleValues.every((v,n)=>v===p.target[n])){finishRelayPuzzle();return;}
 }
 refreshRelayPuzzle();
}));
relayPuzzlePanel.querySelector('.relay-cancel').addEventListener('click',()=>{activeRelayPuzzle=null;relayPuzzlePanel.style.display='none';objectiveText.textContent='POWER RELAY INTERRUPTED — RETURN TO THE PANEL';});
const exitDoor=box(2.05,2.55,.18,0,1.42,-50.35,dark);let exitOpen=false;
let missionComplete=false,escapeRequestPending=false;
const endingScreen=document.createElement('div');endingScreen.id='nightfall-ending';
endingScreen.innerHTML='<div class="ending-kicker">PROJECT NIGHTFALL — BY LAST WIN</div><h1>YOU MADE IT OUT.</h1><p>The facility is silent behind you. Mikhail kept his promise. His daughter must hear the truth.</p><div class="ending-credit">MISSION 01 COMPLETE</div><button id="ending-restart">RETURN TO TITLE</button>';
Object.assign(endingScreen.style,{position:'fixed',inset:'0',zIndex:'40',display:'none',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:'18px',padding:'28px',background:'radial-gradient(ellipse at center,#252020 0%,#080909 72%)',color:'#eee',font:'12px IBM Plex Mono,monospace',textAlign:'center'});
endingScreen.querySelector('h1').style.cssText='font-size:clamp(28px,7vw,58px);letter-spacing:5px;margin:8px 0;color:#e8dddd';
endingScreen.querySelector('p').style.cssText='max-width:520px;line-height:1.9;color:#b8b0aa';
endingScreen.querySelector('.ending-kicker').style.cssText='font-size:10px;letter-spacing:3px;color:#a94a50';
endingScreen.querySelector('.ending-credit').style.cssText='margin-top:16px;color:#a94a50;letter-spacing:3px';
endingScreen.querySelector('button').style.cssText='margin-top:20px;padding:14px 22px;background:#171313;border:1px solid #a94a50;color:#fff;font:11px IBM Plex Mono,monospace;letter-spacing:2px';
document.body.appendChild(endingScreen);
function completeMission(){
 if(missionComplete||escapeRequestPending)return;
 const showEnding=()=>{
  missionComplete=true;started=false;objectiveText.textContent='MISSION 01 COMPLETE';
  interactHint.style.display='none';mikhailCutscene.style.display='none';
  document.exitPointerLock?.();endingScreen.style.display='flex';
  soundPulse(220,.45,.06);
 };
 if(multiplayer.isInMatch()){
  if(multiplayer.getRole()!=='SURVIVOR')return;
  escapeRequestPending=true;
  multiplayer.escape(response=>{
   escapeRequestPending=false;
   if(response?.success)showEnding();
   else objectiveText.textContent=response?.error||'ESCAPE NOT CONFIRMED BY SERVER';
  });
  return;
 }
 showEnding();
}
endingScreen.querySelector('#ending-restart').addEventListener('click',()=>location.reload());
let relayCount=0,keycardCollected=false,medkitCharges=0;
let playerHidden=false,hideReturnPosition=null,hideReturnYaw=0;
function toggleArchiveHiding(){
 if(playerHidden){
  playerHidden=false;
  if(hideReturnPosition)camera.position.copy(hideReturnPosition);
  yaw=hideReturnYaw;pitch=0;if(creatureMode==='searching'){creatureMode='hunting';objectiveText.textContent='THE CREATURE HEARD THE LOCKER — IT IS COMING!';}else{emitNoise(24,'THE LOCKER DOOR');objectiveText.textContent='YOU LEFT THE LOCKER — KEEP QUIET';}
  objectiveText.textContent=creatureMode==='investigating'?'THE CREATURE HEARD THE LOCKER — HIDE!':objectiveText.textContent;
  interactHint.textContent='[ E ]  HIDE IN LOCKER';
  return;
 }
 hideReturnPosition=camera.position.clone();hideReturnYaw=yaw;
 const monsterWasNear=creatureMode==='hunting'||creatureMode==='frozen'||camera.position.distanceTo(creature.position)<25;
 playerHidden=true;camera.position.set(10.35,1.62,-19.48);yaw=Math.PI;pitch=0;
 if(monsterWasNear){creatureMode='searching';creatureSearchStage=0;creatureSearchTimer=0;objectiveText.textContent='THE CREATURE IS SEARCHING THE ARCHIVE';}else{creatureMode='waiting';objectiveText.textContent='HIDDEN — PRESS E TO LEAVE THE LOCKER';}
 soundPulse(48,.2,.04);
}

const inventoryPanel=document.createElement('div');inventoryPanel.id='nightfall-inventory';inventoryPanel.innerHTML='<div class="inventory-slot" data-slot="0"><span>—</span></div><div class="inventory-slot" data-slot="1"><span>—</span></div><div class="inventory-slot" data-slot="2"><span>—</span></div>';document.body.appendChild(inventoryPanel);
function refreshInventory(){
 const slots=inventoryPanel.querySelectorAll('.inventory-slot');
 slots[0].querySelector('span').textContent=keycardCollected?'▣':'—';
 slots[1].querySelector('span').textContent=medkitCharges>0?'✚':'—';
 slots[2].querySelector('span').textContent='—';
 slots[0].classList.toggle('filled',keycardCollected);slots[1].classList.toggle('filled',medkitCharges>0);
}
function emitNoise(radius,label){if(playerHidden||creatureMode==='cutscene'||creatureMode==='frozen'||creatureMode==='hunting')return;const d=camera.position.distanceTo(creature.position);if(d<=radius){lastNoisePosition.set(camera.position.x,0,camera.position.z);noiseInvestigationTimer=0;creatureMode='investigating';objectiveText.textContent='THE CREATURE HEARD '+label+' — HIDE!';soundPulse(42,.3,.1);}}
const keycard=new THREE.Group();keycard.position.set(8.35,.72,-13.1);scene.add(keycard);
const cardBody=new THREE.Mesh(new THREE.BoxGeometry(.34,.035,.23),material(0x9a343b,.38,.55));cardBody.rotation.z=-.12;keycard.add(cardBody);
const cardChip=new THREE.Mesh(new THREE.BoxGeometry(.075,.012,.07),material(0xc5b887,.3,.7));cardChip.position.set(-.07,.024,0);keycard.add(cardChip);
const cardGlow=new THREE.PointLight(0xb83b45,.45,2);cardGlow.position.y=.2;keycard.add(cardGlow);
const medkit=new THREE.Group();medkit.position.set(8.15,.42,-46.5);scene.add(medkit);
const kitBox=new THREE.Mesh(new THREE.BoxGeometry(.48,.28,.34),material(0xbbb7a9,.72,.08));medkit.add(kitBox);
const kitCrossV=new THREE.Mesh(new THREE.BoxGeometry(.07,.012,.2),red);kitCrossV.position.y=.15;medkit.add(kitCrossV);
const kitCrossH=new THREE.Mesh(new THREE.BoxGeometry(.2,.012,.07),red);kitCrossH.position.y=.15;medkit.add(kitCrossH);
const kitGlow=new THREE.PointLight(0x9b343b,.38,2);kitGlow.position.y=.35;medkit.add(kitGlow);
function tryUnlockExit(){if(relayCount===3&&keycardCollected&&!exitOpen){exitOpen=true;objectiveText.textContent='ACCESS GRANTED — REACH THE EXIT';}else if(relayCount===3&&!keycardCollected){objectiveText.textContent='POWER RESTORED — FIND THE ACCESS CARD';}}
function applyFacilitySnapshot(facility,exit){
 if(!facility)return;
 if(Array.isArray(facility.relays)){
  facility.relays.forEach((complete,index)=>{if(complete&&relayData[index]&&!relayData[index].active){relayData[index].active=true;relayData[index].lamp.material=relayDone;}});
  relayCount=relayData.filter(relay=>relay.active).length;
  objectiveText.textContent='POWER RELAYS  '+relayCount+' / 3';
 }
 if(facility.keycardCollected&&!keycardCollected){keycardCollected=true;keycard.visible=false;deconDoorOpen=true;refreshInventory();}
 if(facility.mikhailRescued&&!mikhailRescued)rescueMikhail();
 if(facility.mikhailSacrificed&&!mikhailDead){mikhailDead=true;mikhail.rotation.x=1.28;mikhail.position.y=-.2;objectiveText.textContent='MIKHAIL IS GONE — REACH THE EXIT';}
 if(exit?.status==='unlocked'&&!exitOpen){exitOpen=true;objectiveText.textContent='ACCESS GRANTED — REACH THE EXIT';}
}
window.addEventListener('nightfall:match-update',event=>applyFacilitySnapshot(event.detail?.facility,event.detail?.exit));
refreshInventory();
function activateNearestRelay(){
 if(activeRelayPuzzle)return;
 if(playerHidden){toggleArchiveHiding();return;}
 if(injuryLevel!=='none'&&camera.position.distanceTo(medicalBay.position)<3.1){startMedicalOperation();return;}
 if(camera.position.distanceTo(archiveLocker.position)<2.65){toggleArchiveHiding();return;}

 for(const item of miniTaskItems){if(!item.done&&camera.position.distanceTo(item.group.position)<2.1){completeMiniTask(item);return;}}
 if(!medicalMonitorRestored&&camera.position.distanceTo(monitorTaskPanel.position)<2.35){medicalMonitorRestored=true;miniTaskCount++;refreshMiniTasks();fuseScreen.material=relayDone;objectiveText.textContent='MEDICAL MONITOR RESTORED — OPTIONAL TASK '+miniTaskCount+'/'+miniTaskTotal;soundPulse(680,.14,.08);emitNoise(34,'THE MONITOR');return;}
 let nearest=null,nearestDistance=2.35;
 for(const relay of relayData){if(relay.active)continue;const d=camera.position.distanceTo(relay.group.position);if(d<nearestDistance){nearest=relay;nearestDistance=d}}
 if(nearest){startRelayPuzzle(nearest);return;}
 if(!archiveRecordFound&&camera.position.distanceTo(archiveTerminal.position)<2.5)openArchiveRecord();
 if(!specimenLogFound&&camera.position.distanceTo(observationConsole.position)<2.5)openSpecimenLog();
 if(!keycardCollected&&camera.position.distanceTo(keycard.position)<2.25){
  const applyKeycard=()=>{keycardCollected=true;keycard.visible=false;deconDoorOpen=true;refreshInventory();playSfx('pickup',.58);playSfx('latch',.38);soundPulse(720,.09,.06);objectiveText.textContent='ACCESS CARD RECOVERED — DECONTAMINATION UNLOCKED';tryUnlockExit();};
  if(multiplayer.isInMatch()){
   if(multiplayer.getRole()!=='SURVIVOR'){objectiveText.textContent='THE KILLER CANNOT TAKE THE ACCESS CARD';return;}
   multiplayer.collectKeycard(response=>{if(!response?.success)objectiveText.textContent=response?.error||'ACCESS CARD SYNC FAILED';});
  }else applyKeycard();
  return;
 }
 if(medkitCharges<1&&camera.position.distanceTo(medkit.position)<2.25){medkitCharges=1;medkit.visible=false;refreshInventory();playSfx('pickup',.5);soundPulse(520,.12,.05);objectiveText.textContent='MED KIT RECOVERED — ONE EMERGENCY USE';return;}
 if(!mikhailRescued&&camera.position.distanceTo(mikhailCapsule.position)<2.7){
  if(multiplayer.isInMatch()){
   if(multiplayer.getRole()!=='SURVIVOR'){objectiveText.textContent='THE KILLER CANNOT RESCUE DR. MIKHAIL';return;}
   multiplayer.rescueMikhail(response=>{if(!response?.success)objectiveText.textContent=response?.error||'CAPSULE SYNC FAILED';});
  }else rescueMikhail();
  return;
 }
}
interactHint.addEventListener('click',activateNearestRelay);


// HEALTH + CREATURE GRAB QUICK-TIME EVENT.
let playerHealth=100,stamina=100,grabActive=false,grabTaps=0,grabTimer=0,grabStartedAt=0,playerDowned=false;
const grabPanel=document.createElement('div');grabPanel.id='nightfall-grab';
 grabPanel.innerHTML='<div class="grab-center"><div class="grab-ring"><i id="grab-progress" aria-hidden="true"></i><button type="button" aria-label="Нажимай E, чтобы вырваться"><b>E</b></button></div><p id="grab-instruction">НАЖИМАЙ E, ЧТОБЫ ВЫРВАТЬСЯ</p><small id="grab-count" aria-live="polite">0 / 12</small></div>';
 Object.assign(grabPanel.style,{position:'fixed',inset:'0',zIndex:'24',display:'none',alignItems:'center',justifyContent:'center',color:'#fff',font:'12px IBM Plex Mono,monospace',textAlign:'center',pointerEvents:'none',background:'transparent'});
 const grabCenter=grabPanel.querySelector('.grab-center');grabCenter.style.cssText='display:flex;flex-direction:column;align-items:center;gap:14px;text-shadow:0 2px 8px #000';
 const grabRing=grabPanel.querySelector('.grab-ring');grabRing.style.cssText='position:relative;width:116px;height:116px;border-radius:50%;display:grid;place-items:center;background:#ffffff18;filter:drop-shadow(0 0 12px #fff9);padding:5px';
 const grabProgress=grabPanel.querySelector('#grab-progress');grabProgress.style.cssText='position:absolute;inset:0;border-radius:50%;background:conic-gradient(#fff 0deg,#ffffff30 0deg);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 6px),#000 calc(100% - 5px));mask:radial-gradient(farthest-side,transparent calc(100% - 6px),#000 calc(100% - 5px))';
 const grabButton=grabPanel.querySelector('button');grabButton.style.cssText='position:relative;z-index:1;width:106px;height:106px;border-radius:50%;border:2px solid #fff;background:#10151dcc;color:#fff;font:800 48px Arial,sans-serif;touch-action:manipulation;pointer-events:auto;cursor:pointer';
 grabPanel.querySelector('p').style.cssText='margin:0;font-weight:700;letter-spacing:1.5px;font-size:11px';
 grabPanel.querySelector('#grab-count').style.cssText='color:#fff;font-weight:700;font-size:12px';
 document.body.appendChild(grabPanel);
const healthHud=document.createElement('div');healthHud.id='nightfall-health';healthHud.innerHTML='<b>VITALS</b><span id="health-value">100%</span><i><em id="health-fill"></em></i><small id="injury-state">NO ACTIVE INJURY</small>';
Object.assign(healthHud.style,{position:'fixed',left:'12px',top:'max(12px,env(safe-area-inset-top))',zIndex:'9',display:'flex',flexDirection:'column',gap:'5px',width:'150px',padding:'8px 10px',background:'#080b0dcc',border:'1px solid #69717488',color:'#ddd',font:'9px IBM Plex Mono,monospace',pointerEvents:'none'});
healthHud.innerHTML='<b>HEALTH</b><span id="health-value">100%</span><i><em id="health-fill"></em></i><small id="injury-state">STABLE</small><b class="stamina-label">STAMINA</b><span id="stamina-value">100%</span><i class="stamina-track"><em id="stamina-fill"></em></i>';
const staminaHud=healthHud;

healthHud.querySelector('#injury-state').style.cssText='display:block;color:#9da5a2;font-size:8px;letter-spacing:1px;margin-top:1px';healthHud.querySelectorAll('i').forEach((el)=>el.style.cssText='display:block;height:5px;background:#302629;overflow:hidden');healthHud.querySelectorAll('em').forEach((el)=>el.style.cssText='display:block;width:100%;height:100%;background:#b73540;transition:width .2s');
document.body.appendChild(healthHud);

// FIELD MEDICAL SYSTEM — injury tiers and a phone-friendly treatment sequence.
let injuryLevel='none',medicalOperationActive=false,medicalStage=0,medicalStageTaps=0,currentMedicalStages=[];
const medicalStages=[
 {name:'CLEAN THE WOUND',target:3,hint:'REMOVE DEBRIS AND DISINFECT THE WOUND'},
 {name:'STITCH THE WOUND',target:5,hint:'CLOSE THE DEEP LACERATION'},
 {name:'APPLY BANDAGES',target:3,hint:'WRAP AND SECURE THE DRESSING'},
 {name:'STABILIZE THE PATIENT',target:4,hint:'KEEP PRESSURE AND CHECK VITALS'}
];
const medicalPanel=document.createElement('div');medicalPanel.id='nightfall-medical-operation';
medicalPanel.innerHTML='<section><small class="med-kicker">MEDICAL BAY / EMERGENCY PROCEDURE</small><h2>FIELD SURGERY</h2><p class="med-status"></p><div class="med-track"><i></i></div><b class="med-stage"></b><p class="med-hint"></p><div class="med-actions"><button type="button" class="med-action">PERFORM STEP</button><button type="button" class="med-close">LEAVE PROCEDURE</button></div><small class="med-count"></small></section>';
Object.assign(medicalPanel.style,{position:'fixed',inset:'0',zIndex:'28',display:'none',alignItems:'center',justifyContent:'center',padding:'16px',background:'#050708ed',color:'#eee',font:'10px IBM Plex Mono,monospace',textAlign:'center'});
medicalPanel.querySelector('section').style.cssText='width:min(440px,100%);padding:22px;background:#111719;border:1px solid #9b343b;box-shadow:0 0 42px #4b1018';
medicalPanel.querySelector('h2').style.cssText='font:800 36px Barlow Condensed,sans-serif;letter-spacing:3px;margin:10px 0;color:#e5dddd';
medicalPanel.querySelector('.med-kicker').style.cssText='color:#d36a70;letter-spacing:2px;font-size:9px';
medicalPanel.querySelector('.med-status').style.cssText='color:#e0b7b7;line-height:1.6';
medicalPanel.querySelector('.med-track').style.cssText='height:9px;background:#392326;margin:18px 0;overflow:hidden';
medicalPanel.querySelector('.med-track i').style.cssText='display:block;width:0;height:100%;background:#c43a43;transition:width .15s';
medicalPanel.querySelector('.med-stage').style.cssText='display:block;color:#fff;letter-spacing:2px;margin:12px 0';
medicalPanel.querySelector('.med-hint').style.cssText='color:#aaa;line-height:1.7;min-height:34px';
for(const b of medicalPanel.querySelectorAll('button'))b.style.cssText='width:100%;min-height:48px;padding:12px;background:#84232b;border:1px solid #d45a61;color:#fff;font:700 11px IBM Plex Mono,monospace;letter-spacing:1px;touch-action:manipulation';
medicalPanel.querySelector('.med-actions').style.cssText='display:grid;grid-template-columns:1fr;gap:9px;margin-top:16px';
medicalPanel.querySelector('.med-close').style.cssText='background:#171c1e;border-color:#59605c';
medicalPanel.querySelector('.med-count').style.cssText='display:block;color:#aaa;margin-top:12px';
document.body.appendChild(medicalPanel);
function refreshMedicalPanel(){
 const stage=currentMedicalStages[medicalStage];
 medicalPanel.querySelector('.med-status').textContent='INJURY: '+injuryLevel.toUpperCase()+' — DO NOT STOP THE PROCEDURE';
 medicalPanel.querySelector('.med-stage').textContent=(medicalStage+1)+' / '+currentMedicalStages.length+'  •  '+stage.name;
 medicalPanel.querySelector('.med-hint').textContent=stage.hint;
 medicalPanel.querySelector('.med-track i').style.width=((medicalStageTaps/stage.target)*100)+'%';
 medicalPanel.querySelector('.med-count').textContent='PROCEDURE ACTIONS: '+medicalStageTaps+' / '+stage.target+'  |  KEEP THE DOOR SECURE';
 medicalPanel.querySelector('.med-action').textContent=(stage.name==='STITCH THE WOUND'?'STITCH':'CONTINUE')+'  ('+medicalStageTaps+'/'+stage.target+')';
}
function startMedicalOperation(){
 if(injuryLevel==='none'||playerDowned||grabActive||medicalOperationActive)return;
 medicalOperationActive=true;playSfx('menuOpen',.28);playSfx('metalClank',.22);if(currentMedicalStages.length===0){medicalStage=0;medicalStageTaps=0;currentMedicalStages=injuryLevel==='light'?[medicalStages[0],medicalStages[2]]:injuryLevel==='medium'?[medicalStages[0],medicalStages[1],medicalStages[2]]:[...medicalStages];}medicalPanel.style.display='flex';refreshMedicalPanel();
 objectiveText.textContent='EMERGENCY TREATMENT IN PROGRESS — THE CREATURE MAY HEAR YOU';
 soundPulse(52,.42,.13);emitNoise(38,'MEDICAL EQUIPMENT');
}
function performMedicalStep(){
 if(!medicalOperationActive)return;
 medicalStageTaps++;const stage=currentMedicalStages[medicalStage];
 playSfx(medicalStage===1?'chain':'metalClank',.18,medicalStage===1?1.12:.9);soundPulse(medicalStage===1?260:420,.07,.045);emitNoise(22,'SURGICAL TOOLS');
 if(medicalStageTaps>=stage.target){
  medicalStage++;medicalStageTaps=0;
  if(medicalStage>=currentMedicalStages.length){
   medicalOperationActive=false;medicalPanel.style.display='none';injuryLevel='none';medicalStage=0;medicalStageTaps=0;currentMedicalStages=[];playerHealth=Math.max(playerHealth,85);refreshHealth();
   objectiveText.textContent='PATIENT STABILIZED — YOU CAN MOVE AGAIN';playSfx('discovery',.32);playSfx('confirm',.3);soundPulse(720,.22,.08);return;
  }
  soundPulse(610,.12,.06);
 }
 refreshMedicalPanel();
}
medicalPanel.querySelector('.med-action').addEventListener('click',performMedicalStep);
medicalPanel.querySelector('.med-close').addEventListener('click',()=>{medicalOperationActive=false;medicalPanel.style.display='none';objectiveText.textContent='TREATMENT PAUSED — RETURN TO THE MEDICAL BED';});
function refreshHealth(){document.querySelector('#health-value').textContent=playerHealth+'%';document.querySelector('#health-fill').style.width=playerHealth+'%';document.querySelector('#health-value').textContent=Math.ceil(playerHealth)+'%';document.querySelector('#stamina-fill').style.width=stamina+'%';document.querySelector('#stamina-value').textContent=Math.ceil(stamina)+'%';document.querySelector('#stamina-fill-mobile').style.width=stamina+'%';document.querySelector('#stamina-value-mobile').textContent=Math.ceil(stamina);document.querySelector('#health-fill-mobile').style.width=playerHealth+'%';document.querySelector('#health-value-mobile').textContent=Math.ceil(playerHealth);document.querySelector('#health-fill').style.background=playerHealth<=35?'#ff303d':'#a7353c';healthHud.style.borderColor=playerHealth<=35?'#c52b36':'#59605c';const injuryLabel=injuryLevel==='none'?'NO ACTIVE INJURY':injuryLevel.toUpperCase()+' INJURY';const injuryColor=injuryLevel==='severe'?'#ff515b':injuryLevel==='medium'?'#e6a15b':injuryLevel==='light'?'#d7c17a':'#9da5a2';const injuryNode=document.querySelector('#injury-state');injuryNode.textContent=injuryLabel;injuryNode.style.color=injuryColor;}
function beginCreatureGrab(){
 if(grabActive||playerDowned||playerHidden||creatureMode==='cutscene')return;
 if(medicalOperationActive){medicalOperationActive=false;medicalPanel.style.display='none';}
 grabActive=true;grabTaps=0;grabTimer=5.2;grabStartedAt=performance.now();creatureMode='grabbing';grabPanel.style.display='flex';playCreatureScreamer();
 grabPanel.querySelector('#grab-count').textContent='0 / 12';
 grabProgress.style.background='conic-gradient(#fff 0deg,#ffffff30 0deg)';
 grabPanel.querySelector('#grab-instruction').textContent='TAP THE BUTTON 12 TIMES BEFORE TIME RUNS OUT!';
 soundPulse(36,.55,.2);
 if(document.pointerLockElement)document.exitPointerLock?.();
}
function struggle(){
 if(!grabActive||playerDowned)return;
 grabTaps++;grabPanel.querySelector('#grab-count').textContent=Math.min(grabTaps,12)+' / 12';
 grabProgress.style.background='conic-gradient(#fff '+(grabTaps/12*360)+'deg,#ffffff30 0deg)';
 soundPulse(110+Math.random()*35,.055,.045);
 if(grabTaps>=12){
  grabActive=false;grabPanel.style.display='none';
  const usedMedkit=medkitCharges>0;const damage=usedMedkit?10:25;if(usedMedkit){medkitCharges=0;refreshInventory();}
  playerHealth=Math.max(0,playerHealth-damage);injuryLevel=usedMedkit?'light':playerHealth>60?'medium':'severe';refreshHealth();
  const retreat=new THREE.Vector3(creature.position.x-camera.position.x,0,creature.position.z-camera.position.z);if(retreat.lengthSq()<.01)retreat.set(0,0,-1);retreat.normalize();creature.position.addScaledVector(retreat,1.8);creatureMode='staggered';creatureStaggerTimer=1.35;lastScare=performance.now();
  objectiveText.textContent='YOU BROKE FREE — '+damage+'% HEALTH LOST — '+injuryLevel.toUpperCase()+' INJURY: REACH THE MEDICAL BAY';
  camera.position.x+=Math.sin(yaw)*1.1;camera.position.z+=Math.cos(yaw)*1.1;
  soundPulse(58,.3,.13);
  if(playerHealth<=0)knockPlayerDown();
 }
}
function knockPlayerDown(){
 playerDowned=true;grabActive=false;grabPanel.style.display='none';
 const down=document.createElement('div');down.id='nightfall-downed';
 down.innerHTML='<section><h2>YOU ARE DOWN</h2><p>YOUR VITALS HAVE REACHED ZERO.</p><small>THIS RUN HAS ENDED. START A NEW SESSION TO TRY AGAIN.</small></section>';
 Object.assign(down.style,{position:'fixed',inset:'0',zIndex:'40',display:'flex',alignItems:'center',justifyContent:'center',background:'#050507f2',color:'#eee',textAlign:'center',font:'11px IBM Plex Mono,monospace',letterSpacing:'2px'});
 down.querySelector('section').style.cssText='padding:30px;border:1px solid #8e252d;background:#100b0d';
 down.querySelector('h2').style.cssText='font:800 52px Barlow Condensed,sans-serif;color:#c43a43;margin:0 0 14px';
 document.body.appendChild(down);
}
grabPanel.querySelector('button').addEventListener('pointerdown',e=>{e.preventDefault();struggle();});

function syncFlashlightControls(){const on=flashlight.visible;flashlightFill.visible=on;flashlightBeam.visible=on;flashlightProp.visible=on;torchLens.material.color.setHex(on?0xe7f3ff:0x30363a);torchSwitch.material.color.setHex(on?0x8e252b:0x25282a);const state=document.querySelector('#flash-state');state.textContent=on?'ФОНАРИК ВКЛ':'ФОНАРИК ВЫКЛ';state.setAttribute('aria-pressed',String(on));mobileFlashButton?.setAttribute('aria-label',on?'Выключить фонарик':'Включить фонарик');mobileFlashButton?.setAttribute('aria-pressed',String(on));mobileFlashButton?.classList.toggle('is-on',on);}
function toggleFlashlight(){if(!started||cinemaActive)return;flashlight.visible=!flashlight.visible;syncFlashlightControls();playSfx('lightSwitch',.48,flashlight.visible?1.08:.92);}
document.querySelector('#flash-state').addEventListener('click',toggleFlashlight);
// Mobile actions support pointer, touch-generated click, and keyboard activation without double firing.
const mobileActionTimes=new WeakMap();function mobileAction(button,action){const now=performance.now(),last=mobileActionTimes.get(button)||0;if(now-last<260)return;mobileActionTimes.set(button,now);if(started&&!cinemaActive)action();}
const mobileFlashButton=document.querySelector('#mobile-flash');mobileFlashButton.textContent='🔦';mobileFlashButton.setAttribute('aria-label','Включить фонарик');mobileFlashButton.setAttribute('aria-pressed',String(flashlight.visible));mobileFlashButton.classList.toggle('is-on',flashlight.visible);
// Use click as the primary action on mobile: Android WebViews reliably synthesize it
// for taps even when PointerEvent delivery is interrupted by browser gesture handling.
mobileFlashButton.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();mobileAction(mobileFlashButton,toggleFlashlight)});
const mobileInteractButton=document.querySelector('#mobile-interact');
mobileInteractButton.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();mobileAction(mobileInteractButton,()=>grabActive?struggle():activateNearestRelay())});
const keys={};addEventListener('keydown',e=>{if((e.code==='KeyE'||e.code==='Space')&&grabActive&&!e.repeat){e.preventDefault();struggle();}else if(e.code==='KeyE'&&started&&recordPanel.style.display!=='flex')activateNearestRelay();if(e.code==='Escape'){if(settingsPanel.style.display==='flex')closeGameSettings();recordPanel.style.display='none';specimenPanel.style.display='none';mikhailPanel.style.display='none';if(activeRelayPuzzle){activeRelayPuzzle=null;relayPuzzlePanel.style.display='none';}}keys[e.code]=true;if(e.code==='KeyF'&&started)toggleFlashlight();});addEventListener('keyup',e=>keys[e.code]=false);
let yaw=0,pitch=0,started=false,drag=false,lastX=0,lastY=0;
if(!mobileDevice){
 renderer.domElement.addEventListener('pointerdown',e=>{if(!started)return;drag=true;lastX=e.clientX;lastY=e.clientY;try{renderer.domElement.setPointerCapture(e.pointerId)}catch{}});
 renderer.domElement.addEventListener('pointerup',()=>drag=false);renderer.domElement.addEventListener('pointercancel',()=>drag=false);
 renderer.domElement.addEventListener('pointermove',e=>{if(!drag||!started)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;yaw-=dx*.0032*gameSettings.sensitivity;pitch=THREE.MathUtils.clamp(pitch-dy*.0032*gameSettings.sensitivity,-1.2,1.2)});
}else{
 // Mobile touch routing is centralized below so the joystick and camera never
 // compete for the same touch event or depend on the canvas being the event target.
}
const joy=document.querySelector('#joystick'),stick=document.querySelector('#stick');let joyId=null,jx=0,jy=0;
let mobileSprint=false;const mobileRun=document.querySelector('#mobile-run');
const startMobileSprint=e=>{if(!started||injuryLevel!=='none')return;e.preventDefault();mobileSprint=true;};
const stopMobileSprint=()=>{mobileSprint=false;};
mobileRun.addEventListener('pointerdown',e=>{startMobileSprint(e);try{mobileRun.setPointerCapture(e.pointerId)}catch{}});
mobileRun.addEventListener('touchstart',startMobileSprint,{passive:false});
mobileRun.addEventListener('pointerup',stopMobileSprint);mobileRun.addEventListener('pointercancel',stopMobileSprint);mobileRun.addEventListener('lostpointercapture',stopMobileSprint);
mobileRun.addEventListener('touchend',stopMobileSprint);mobileRun.addEventListener('touchcancel',stopMobileSprint);
window.addEventListener('pointerup',stopMobileSprint);window.addEventListener('pointercancel',stopMobileSprint);
function joyMovePoint(clientX,clientY){const r=joy.getBoundingClientRect();let dx=clientX-(r.left+r.width/2),dy=clientY-(r.top+r.height/2),l=Math.hypot(dx,dy),max=Math.min(38,r.width*.38);if(l>max){dx=dx/l*max;dy=dy/l*max}jx=dx/max;jy=dy/max;stick.style.transform=`translate(${dx}px,${dy}px)`}
function joyMove(e){joyMovePoint(e.clientX,e.clientY)}
function joyReset(){joyId=null;jx=jy=0;stick.style.transform='translate(0,0)'}
if(!mobileDevice){
 joy.addEventListener('pointerdown',e=>{if(!started)return;e.preventDefault();e.stopPropagation();joyId=e.pointerId;try{joy.setPointerCapture(joyId)}catch{}joyMove(e)});
 joy.addEventListener('pointermove',e=>{if(e.pointerId===joyId){e.preventDefault();joyMove(e)}});
 joy.addEventListener('pointerup',joyReset);joy.addEventListener('pointercancel',joyReset);joy.addEventListener('lostpointercapture',joyReset);
 window.addEventListener('pointerup',e=>{if(joyId===e.pointerId)joyReset()});window.addEventListener('pointercancel',e=>{if(joyId===e.pointerId)joyReset()});
}
// One touch router owns mobile movement and camera look. It tracks independent
// fingers and starts gestures from their screen zones, even if Android targets
// an overlay instead of the WebGL canvas.
let joyTouchId=null,lookTouchId=null,lookX=0,lookY=0;
function isInside(el,x,y){const r=el.getBoundingClientRect();return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;}
function routeTouchStart(e){
 if(!mobileDevice||!started)return;
 for(const touch of e.changedTouches){
  if(joyTouchId===null&&isInside(joy,touch.clientX,touch.clientY)){
   joyTouchId=touch.identifier;e.preventDefault();joyMovePoint(touch.clientX,touch.clientY);continue;
  }
  // Each finger has its own target. Using the event's first target here
  // misclassified a second finger as a control and silently disabled camera look.
  const target=touch.target||e.target;
  const onControl=target&&target.closest&&target.closest('#mobile-actions,#mobile-run,#joystick');
  if(lookTouchId===null&&!onControl&&touch.clientX>innerWidth*.42){
   lookTouchId=touch.identifier;lookX=touch.clientX;lookY=touch.clientY;
  }
 }
}
function routeTouchMove(e){
 if(!mobileDevice||!started)return;
 for(const touch of e.changedTouches){
  if(touch.identifier===joyTouchId){e.preventDefault();joyMovePoint(touch.clientX,touch.clientY);}
  if(touch.identifier===lookTouchId){e.preventDefault();const dx=touch.clientX-lookX,dy=touch.clientY-lookY;lookX=touch.clientX;lookY=touch.clientY;yaw-=dx*.004*gameSettings.sensitivity;pitch=THREE.MathUtils.clamp(pitch-dy*.004*gameSettings.sensitivity,-1.2,1.2);}
 }
}
function routeTouchEnd(e){
 for(const touch of e.changedTouches){
  if(touch.identifier===joyTouchId){joyTouchId=null;joyReset();}
  if(touch.identifier===lookTouchId)lookTouchId=null;
 }
}
window.addEventListener('touchstart',routeTouchStart,{passive:false,capture:true});
window.addEventListener('touchmove',routeTouchMove,{passive:false,capture:true});
window.addEventListener('touchend',routeTouchEnd,{passive:true,capture:true});
window.addEventListener('touchcancel',routeTouchEnd,{passive:true,capture:true});
// Release every held input when the browser loses focus or the app is backgrounded.
// This prevents a stuck joystick, sprint, or keyboard key after Android app switching.
function clearHeldInput(){
 for(const code of Object.keys(keys))keys[code]=false;
 drag=false;mobileSprint=false;joyTouchId=null;lookTouchId=null;joyReset();
}
window.addEventListener('blur',clearHeldInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearHeldInput();});
function updateOrientationGuard(){
 const guard=document.querySelector('#orientation-guard');
 if(!guard)return;
 const portrait=matchMedia('(pointer:coarse)').matches&&innerHeight>innerWidth;
 guard.hidden=!portrait;
}
function requestLandscapeMode(){
 // Request fullscreen first; lock orientation after the browser confirms it.
 // Unsupported browsers keep the on-screen rotate-device prompt as fallback.
 const lockLandscape=()=>{
  try{const lock=screen.orientation?.lock?.('landscape');lock?.catch?.(()=>{});}catch{}
 };
 const root=document.documentElement;
 if(root.requestFullscreen&&!document.fullscreenElement){
  try{
   const fullscreen=root.requestFullscreen();
   if(fullscreen&&typeof fullscreen.then==='function')fullscreen.then(lockLandscape).catch(lockLandscape);
   else lockLandscape();
  }catch{lockLandscape();}
 }else lockLandscape();
 updateOrientationGuard();
}
updateOrientationGuard();
window.addEventListener('orientationchange',updateOrientationGuard);
function beginOpeningCinematic(){
 requestLandscapeMode();
 startSoundscape();if(audioContext?.state!=='running')audioContext?.resume().catch(error=>console.warn('[NIGHTFALL] Audio context resume failed:',error?.name||error));playSfx('tension',.46);
 document.querySelector('#intro').classList.add('leaving');
 cinemaActive=true;cinemaStartedAt=performance.now();started=false;doorSoundPlayed=false;exteriorGroup.visible=true;menuNpc.visible=false;
 camera.position.set(0,3.05,23);yaw=0;pitch=0;menuCast.forEach(actor=>actor.model.root.visible=false);
 team.forEach((p,i)=>{p.group.position.set((i-(team.length-1)/2)*1.05,0,14.5+i*.35);});
 doorLeft.position.x=-.6;doorRight.position.x=.6;cornerStalker.visible=false;
 document.querySelector('#opening-cinematic').classList.remove('play');
}
window.addEventListener('nightfall:solo-start',()=>beginOpeningCinematic());
window.addEventListener('nightfall:match-started',event=>{
 const role=event.detail?.yourRole||'SURVIVOR';
 const ownPlayer=(event.detail?.players||[]).find(player=>player.id===multiplayer.getSocketId());
 multiplayerSpawn=ownPlayer?.position?{...ownPlayer.position}:null;
 const objective=document.querySelector('#hud .objective small');
 if(objective)objective.textContent=role==='KILLER'?'РОЛЬ: УБИЙЦА — НЕ ДАЙТЕ ИМ СБЕЖАТЬ.':'РОЛЬ: ВЫЖИВШИЙ — НАЙДИТЕ ВЫХОД.';
 beginOpeningCinematic();
});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement&&started){yaw-=e.movementX*.0022*gameSettings.sensitivity;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0022*gameSettings.sensitivity,-1.2,1.2)}});
let previous=performance.now(),qualityWindowStart=previous,qualityFrameCount=0,mobileQualityScale=Math.min(devicePixelRatio,.78);let lastMobileRender=0;function animate(t){requestAnimationFrame(animate);if(document.hidden){previous=t;return;}characterMixers.forEach(mixer=>mixer.update(Math.min((t-previous)/1000,.04)));characterIdleTargets.forEach(actor=>{actor.model.position.y=actor.baseY+Math.sin(t*.0017+actor.phase)*.012;actor.model.rotation.y=Math.sin(t*.00065+actor.phase)*.028;actor.model.rotation.z=Math.sin(t*.0011+actor.phase)*.009;});const dt=Math.min((t-previous)/1000,.04);previous=t;
for(const actor of remotePlayers.values()){
 const target=actor.userData.networkTarget;
 if(!target)continue;
 const blend=1-Math.exp(-dt*16);
 actor.position.lerp(target,blend);
 const targetYaw=actor.userData.networkYaw??actor.rotation.y;
 const yawDelta=THREE.MathUtils.euclideanModulo(targetYaw-actor.rotation.y+Math.PI,Math.PI*2)-Math.PI;
 actor.rotation.y+=yawDelta*blend;
}
if(mobileDevice){
 qualityFrameCount++;
 if(t-qualityWindowStart>=2200){
  const fps=qualityFrameCount/((t-qualityWindowStart)/1000);
  const nextScale=fps<24?.58:fps<34?.66:fps<42?.74:fps>56?.9:fps>48?.82:mobileQualityScale;
  if(Math.abs(nextScale-mobileQualityScale)>.04){
   mobileQualityScale=nextScale;
   renderer.setPixelRatio(Math.min(devicePixelRatio,mobileQualityScale));
   renderer.setSize(innerWidth,innerHeight,false);
  }
  qualityWindowStart=t;qualityFrameCount=0;
 }
}for(const fixture of corridorFixtures){
 const flicker=.78+Math.sin(t*.0017+fixture.phase)*.12+(Math.sin(t*.013+fixture.phase*2)>.965?.22:0);
 fixture.light.intensity=fixture.base*flicker;
 if(fixture.fill)fixture.fill.intensity=fixture.fillBase*flicker;
 fixture.panelMat.emissiveIntensity=.32+flicker*.34;
}
for(let i=0;i<dustCount;i++){
 const k=i*3;
 dustPositions[k+1]+=dustVelocity[i]*dt;
 dustPositions[k]+=Math.sin(t*.0007+i*1.7)*dt*.012;
 if(dustPositions[k+1]>3.48){
  dustPositions[k+1]=.12;
  dustPositions[k]=(Math.random()-.5)*7.4;
  dustPositions[k+2]=7-Math.random()*58;
 }
}
dustGeometry.attributes.position.needsUpdate=true;
if(!started&&!cinemaActive){for(const actor of menuCast){const p=actor.model.parts,phase=actor.phase;p.torso.rotation.z=Math.sin(t*.00075+phase)*.012;p.head.rotation.y=Math.sin(t*.00042+phase)*.045;p.head.rotation.x=Math.sin(t*.00061+phase)*.018;p['arm-1'].rotation.x=Math.sin(t*.0008+phase)*.018;p.arm1.rotation.x=-.025+Math.sin(t*.0007+phase)*.018;}}
 if(cinemaActive){
 const elapsed=(t-cinemaStartedAt)/1000;
 // Team walks the muddy approach; camera follows at human eye height.
 const approach=Math.min(1,elapsed/7.2);
 team.forEach((p,i)=>{p.group.position.z=14.5+i*.35-approach*6.4;p.group.position.x=(i-1)*1.05+Math.sin(elapsed*2+i)*.045;p.legs[0].rotation.x=Math.sin(elapsed*8+i)*.42;p.legs[1].rotation.x=-Math.sin(elapsed*8+i)*.42;});
 camera.position.set(0,3.05,23-approach*12.2);
 camera.rotation.order='YXZ';
 const focusZ=team[0]?.group.position.z??14;
 camera.lookAt(0,THREE.MathUtils.lerp(14,1.35,Math.min(1,elapsed/2.5)),focusZ);
 if(elapsed>7.1&&elapsed<8.8){const open=Math.min(1,(elapsed-7.1)/1.7);doorLeft.position.x=-.6-open*.72;doorRight.position.x=.6+open*.72;if(!doorSoundPlayed){playDoorSound();doorSoundPlayed=true;}}
 if(elapsed>=8.8&&elapsed<12.6){camera.position.z=14.4-(elapsed-8.8)*2.1;team.forEach((p)=>p.group.position.z-=dt*1.35);}
 if(elapsed>=12.6){cornerStalker.visible=true;camera.rotation.y=-.34;camera.rotation.x=-.025;camera.position.z=5.1-(elapsed-12.6)*.18;}
 if(elapsed>13.3&&elapsed<13.42){playSfx('lowHit',.58);setAudioScene('facility');}
 if(elapsed>14.2){cinemaActive=false;started=true;camera.position.set(multiplayerSpawn?.x??0,multiplayerSpawn?.y??1.68,multiplayerSpawn?.z??5.6);yaw=0;pitch=0;cornerStalker.visible=false;menuCast.forEach(actor=>actor.model.root.visible=false);exteriorGroup.visible=false;document.querySelector('#intro').remove();document.body.classList.add('game-started');gameSettingsButton.style.display='block';document.querySelector('#hud').style.opacity='1';document.querySelector('#crosshair').style.opacity='.8';}
 } 
 if(started){
 let nearbyRelay=false;
 for(const relay of relayData){if(!relay.active&&camera.position.distanceTo(relay.group.position)<2.35)nearbyRelay=true}
 const nearArchive=!archiveRecordFound&&camera.position.distanceTo(archiveTerminal.position)<2.5;
 const nearSpecimen=!specimenLogFound&&camera.position.distanceTo(observationConsole.position)<2.5;
 const nearKeycard=!keycardCollected&&camera.position.distanceTo(keycard.position)<2.25;
 const nearMedkit=medkitCharges<1&&camera.position.distanceTo(medkit.position)<2.25;
 const nearMikhail=!mikhailRescued&&camera.position.distanceTo(mikhailCapsule.position)<2.7;
 const nearLocker=!playerHidden&&camera.position.distanceTo(archiveLocker.position)<2.65;

 interactHint.textContent=playerHidden?'[ E ]  LEAVE LOCKER':injuryLevel!=='none'&&camera.position.distanceTo(medicalBay.position)<3.1?'[ E ]  TREAT IN MEDICAL BAY':nearLocker?'[ E ]  HIDE IN LOCKER':nearbyRelay?'[ E ]  ACTIVATE RELAY':nearArchive?'[ E ]  READ INCIDENT RECORD':nearSpecimen?'[ E ]  READ OBSERVATION LOG':nearKeycard?'[ E ]  TAKE ACCESS CARD':nearMedkit?'[ E ]  TAKE MED KIT':nearMikhail?'[ E ]  OPEN CRYO CAPSULE':'';
 interactHint.style.display=(playerHidden||(injuryLevel!=='none'&&camera.position.distanceTo(medicalBay.position)<3.1)||nearLocker||nearbyRelay||nearArchive||nearSpecimen||nearMikhail||nearKeycard||nearMedkit)?'block':'none';
 if(recordPanel.style.display==='flex'||specimenPanel.style.display==='flex'||mikhailPanel.style.display==='flex'||medicalOperationActive||relayPuzzlePanel.style.display==='flex'||mikhailScenePlayed)interactHint.style.display='none';
 if(exitOpen){exitDoor.position.y=Math.min(4.2,exitDoor.position.y+dt*1.6);if(camera.position.z<-48&&Math.abs(camera.position.x)<1.5){if(mikhailRescued&&!mikhailScenePlayed)beginMikhailAttack();else if(!mikhailRescued)objectiveText.textContent='RESCUE DR. MIKHAIL IN THE MEDICAL BAY';else if(mikhailDead)completeMission();interactHint.style.display='none'}}
 const toPlayer=new THREE.Vector3(camera.position.x-creature.position.x,0,camera.position.z-creature.position.z);
 const distance=toPlayer.length();
 if(audioContext){
   const danger=THREE.MathUtils.clamp(1-distance/25,0,1);
   ambientGain.gain.setTargetAtTime((.13+danger*.11)*gameSettings.ambience,audioContext.currentTime,.7);
   heartbeatTimer-=dt;
   if(distance<18&&heartbeatTimer<=0){playSfx('heartbeat',THREE.MathUtils.clamp(.18+danger*.55,.18,.72),.9+danger*.2);soundPulse(78-danger*18,.13,.025+danger*.055);setTimeout(()=>soundPulse(62-danger*12,.16,.018+danger*.04),155);heartbeatTimer=1.35-danger*.72;}
 }
 const viewDir=new THREE.Vector3();camera.getWorldDirection(viewDir);
 const toMonster=new THREE.Vector3(creature.position.x-camera.position.x,creature.position.y+1.6-camera.position.y,creature.position.z-camera.position.z).normalize();
 const beamTarget=new THREE.Vector3(creature.position.x,creature.position.y+1.45,creature.position.z);const beamVector=beamTarget.clone().sub(camera.position);const beamDistance=beamVector.length();
 sightCheckTimer-=dt;if(sightCheckTimer<=0){sightCheckTimer=.12;lastSightBlocked=false;if(beamDistance>0){creatureSightRay.set(camera.position,beamVector.normalize());const obstruction=creatureSightRay.intersectObjects(sightBlockers,false)[0];lastSightBlocked=!!obstruction&&obstruction.distance<beamDistance-.2;}}
 const illuminated=flashlight.visible&&distance<30&&viewDir.dot(toMonster)>.76&&!lastSightBlocked;
 const sprinting=injuryLevel==='none'&&(!!(keys.ShiftLeft||keys.ShiftRight)||mobileSprint);
 // The beam can interrupt both pursuit and sound investigation; preserve the
 // previous state so the creature resumes the same search instead of cheating.
 if(!playerHidden&&illuminated&&(creatureMode==='hunting'||creatureMode==='investigating')){creatureModeBeforeFreeze=creatureMode;creatureMode='frozen';}
 if(!playerHidden&&!illuminated&&creatureMode==='frozen')creatureMode=creatureModeBeforeFreeze;
 if(creatureMode==='investigating'){
  const target=lastNoisePosition.clone();const delta=target.sub(creature.position);delta.y=0;
  if(delta.length()>1.05){moveCreatureToward(lastNoisePosition.x,lastNoisePosition.z,3.55,dt);}
  else {noiseInvestigationTimer+=dt;creature.rotation.y+=Math.sin(t*.004)*.008;if(noiseInvestigationTimer>3.2){creatureMode=playerHidden?'waiting':'hunting';noiseInvestigationTimer=0;soundPulse(34,.32,.07);}}
 }
 if(creatureMode==='staggered'){creatureStaggerTimer-=dt;if(creatureStaggerTimer<=0){creatureStaggerTimer=0;creatureMode='waiting';creature.rotation.z=0;}}
 if(creatureMode==='searching'){
  const target=creatureSearchStage===0?new THREE.Vector3(4.35,0,-16.05):new THREE.Vector3(8.65,0,-19.35);
  const delta=target.clone().sub(creature.position);delta.y=0;
  if(delta.length()>.55){moveCreatureToward(target.x,target.z,3.15,dt);}
  else if(creatureSearchStage===0){creatureSearchStage=1;soundPulse(46,.24,.07);}
  else {creatureSearchTimer+=dt;if(creatureSearchTimer>4.8){creatureMode=playerHidden?'waiting':'hunting';creatureSearchTimer=0;soundPulse(34,.38,.08);}}
 }
 if(!playerHidden&&!grabActive&&creatureMode==='hunting'&&distance>1.65){const huntSpeed=sprinting?6.15:4.85;moveCreatureToward(camera.position.x,camera.position.z,huntSpeed,dt);}
 // The specimen chamber has a slow pulse and a subtle suspended-body sway.
 specimen.rotation.y=Math.sin(t*.00045)*.11;
 specimen.position.y=.35+Math.sin(t*.0017)*.035;
 chamberLight.intensity=.55+Math.sin(t*.0021)*.28;
 // The abandoned treatment bay still has a weak, unstable power circuit.
 ventFan.rotation.y=t*.00075;generatorFan.rotation.x=t*.0018;generatorGlow.intensity=.55+Math.max(0,Math.sin(t*.005))*.65;deconFan.rotation.z=t*.0011;deconWarning.intensity=.35+Math.max(0,Math.sin(t*.0047))*.85;if(deconDoorOpen&&deconSecurityDoor.position.y>-1.35){deconSecurityDoor.position.y=Math.max(-1.35,deconSecurityDoor.position.y-dt*2.1);if(deconSecurityDoor.position.y<=-1.35)soundPulse(72,.22,.07);}
 const medFlicker=.72+.28*Math.sin(t*.0041)+.12*Math.sin(t*.017);
 medicalLamp.intensity=Math.max(.12,1.05*medFlicker);
 medicalAlarm.intensity=Math.max(0,Math.sin(t*.0032)>0.88?1.7:0);
 monitorScreen.material.emissiveIntensity=.65+Math.max(0,Math.sin(t*.006))*.9;
 creatureClock+=dt;
 if(grabActive){grabTimer-=dt;if(grabTaps===0&&grabTimer<5.15)playSfx('passBy',.62);grabPanel.querySelector('#grab-count').textContent=Math.min(grabTaps,12)+' / 12  •  '+Math.max(0,grabTimer).toFixed(1)+'s';if(grabTimer<=0){grabTimer=0;knockPlayerDown();soundPulse(28,.9,.22);}}
 if(capsuleOpening){
 capsuleOpenTime+=dt;const open=THREE.MathUtils.smoothstep(capsuleOpenTime,0,2.1);
 capsuleTop.position.y=2.72+open*1.35;capsuleTop.rotation.z=-open*.42;
 capsuleGlassMat.opacity=.32*(1-open*.82);capsuleStatus.intensity=1.2+Math.sin(t*.018)*.35;
 if(capsuleOpenTime>2.1){capsuleOpening=false;capsuleGlass.visible=false;capsuleStatus.intensity=.25;objectiveText.textContent='DR. MIKHAIL RESCUED — RESTORE THE POWER';}
}
if(mikhailRescued&&!mikhailDead&&!mikhailScenePlayed){const breath=Math.sin(t*.0021);mikhail.position.y=Math.sin(t*.002)*.012;mikhailTorso.scale.y=1+breath*.012;mikhailHead.rotation.y=Math.sin(t*.0012)*.08;mikhailHead.rotation.x=Math.sin(t*.0017)*.025;mikhailArms.forEach((arm,i)=>{arm.rotation.x=Math.sin(t*.0018+i*.8)*.025;arm.rotation.z=(i===0?-.12:.12)+Math.sin(t*.0014+i)*.018;});mikhailLegs.forEach((leg,i)=>{leg.rotation.x=Math.sin(t*.0013+i*Math.PI)*.012;});}
 if(mikhailScenePlayed&&!mikhailDead){
 mikhailTime+=dt;
 const approach=THREE.MathUtils.smoothstep(mikhailTime,.15,1.35);
 const strike=THREE.MathUtils.smoothstep(mikhailTime,1.35,2.05);
 creature.position.z=THREE.MathUtils.lerp(-50.15,-48.5,approach);
 creature.position.x=Math.sin(approach*Math.PI)*.22;creature.rotation.y=Math.PI;
 mikhail.position.z=-48.15;
 mikhailArms.forEach((a,i)=>{a.rotation.z=(i===0?-1:1)*(.18+approach*.55+strike*.5);a.rotation.x=-approach*.35-strike*.8;});
 if(mikhailTime<1.35){mikhailCutscene.querySelector('.scene-line').textContent='MIKHAIL: “RUN! I WILL HOLD IT BACK!”';}
 else if(mikhailTime<2.25){
   mikhailCutscene.querySelector('.scene-line').textContent='THE CREATURE SLAMS INTO MIKHAIL.';
   camera.position.x=Math.sin(mikhailTime*38)*.055;camera.position.y=1.68+Math.sin(mikhailTime*31)*.045;
   if(!mikhailImpactPlayed){mikhailImpactPlayed=true;playSfx('lowHit',.82);playSfx('growl',.72);soundPulse(42,.42,.2);}
 }
 else if(mikhailTime<3.65){
   mikhail.rotation.x=THREE.MathUtils.lerp(0,.72,THREE.MathUtils.smoothstep(mikhailTime,2.25,3.65));
   mikhail.position.y=-THREE.MathUtils.smoothstep(mikhailTime,2.25,3.65)*.2;
   mikhailCutscene.querySelector('.scene-line').textContent='MIKHAIL: “TELL MY DAUGHTER… HER FATHER LOVES HER.”';
 }
 else {
   mikhail.rotation.x=1.28;mikhail.position.y=-.2;mikhailDead=true;
   if(multiplayer.isInMatch()&&multiplayer.getRole()==='SURVIVOR')multiplayer.confirmMikhailSacrifice(response=>{if(!response?.success)objectiveText.textContent=response?.error||'MIKHAIL STATUS NOT SYNCED';});
   camera.position.x=0;camera.position.y=1.68;
   creatureMode='waiting';creature.position.set(0,0,-42.5);
   mikhailCutscene.querySelector('.scene-line').textContent='MIKHAIL IS GONE. HIS LAST WORDS ECHO IN THE DARK.';
   objectiveText.textContent='MIKHAIL IS GONE — REACH THE EXIT';
   setTimeout(()=>{mikhailCutscene.style.display='none';},3200);
 }
}
 // Procedural creature animation: breathing, head tracking, eye pulse and weighted gait.
 const breath=1+Math.sin(creatureClock*2.7)*.025;
 creature.scale.set(1,breath,1);
 creature.rotation.z=creatureMode==='staggered'?Math.sin(creatureClock*18)*.12:creatureMode==='hunting'?Math.sin(creatureClock*4.5)*.035:Math.sin(creatureClock*1.4)*.012;
 if(creature.children[1]){creature.children[1].rotation.x=creatureMode==='frozen'?-0.12:Math.sin(creatureClock*1.8)*.055;creature.children[1].rotation.y=creatureMode==='searching'?Math.sin(creatureSearchTimer*3.2)*.55:creatureMode==='investigating'?Math.sin(noiseInvestigationTimer*4.5)*.62:Math.sin(creatureClock*1.1)*.08;}
 eyeMat.color.setHSL(.985,.95,.48+Math.sin(creatureClock*5)*.12);
 for(const relay of relayData){if(!relay.active)relay.lamp.material.emissiveIntensity=.75+Math.sin(t*.006+relay.group.position.z)*.5;}
 const gaitSpeed=creatureMode==='investigating'?8.2:creatureMode==='hunting'?12.5:0;
 if(gaitSpeed){const gaitPhase=creatureClock*gaitSpeed;if(Math.floor(creatureClock*1.35)!==Math.floor((creatureClock-dt)*1.35)){if(distance<28)playSpatialSfx('heavyStep',creature.position,THREE.MathUtils.clamp(1-distance/34,.12,.62),creatureMode==='hunting'?1.12:1);if(distance<15&&Math.random()<.28)playSpatialSfx('growl',creature.position,THREE.MathUtils.clamp(.58-distance/30,.12,.42));}creature.position.y=Math.sin(gaitPhase*2)*.035;limbs.forEach((limb,i)=>{limb.rotation.x=Math.sin(gaitPhase+i*Math.PI)*.28;limb.rotation.z=(i===0?-.18:.18)+Math.sin(gaitPhase+i*Math.PI)*.08;});creatureLegs.forEach((leg,i)=>{leg.rotation.x=Math.sin(gaitPhase+i*Math.PI)*.34;leg.rotation.z=(i===0?-.08:.08);});}
 else {limbs.forEach((limb,i)=>{limb.rotation.x=0;limb.rotation.z=i===0?-.18:.18;});creatureLegs.forEach((leg,i)=>{leg.rotation.x=0;leg.rotation.z=i===0?-.08:.08;});}
 if(grabActive){const gp=(performance.now()-grabStartedAt)/1000;creature.rotation.y=Math.atan2(camera.position.x-creature.position.x,camera.position.z-creature.position.z);creature.rotation.z=Math.sin(gp*13)*.045;limbs[0].rotation.x=-1.05+Math.sin(gp*15)*.18;limbs[1].rotation.x=-1.05-Math.sin(gp*15)*.18;limbs[0].rotation.z=-.78;limbs[1].rotation.z=.78;creatureLegs.forEach((leg,i)=>{leg.rotation.x=.72+Math.sin(gp*12+i*Math.PI)*.16;});creature.position.y=Math.abs(Math.sin(gp*12))*.055;}
 if(!playerHidden&&!grabActive&&!playerDowned&&creatureMode!=='cutscene'&&distance<2.05&&t-lastScare>6500){
  lastScare=t;playSfx('sting',.82);playSfx('heartbeat',.78);beginCreatureGrab();
 }
 camera.rotation.order='YXZ';camera.rotation.y=yaw;camera.rotation.x=pitch;camera.rotation.z=grabActive?Math.sin(t*.035)*.045:0;let f=(playerHidden||grabActive||playerDowned||medicalOperationActive)?0:(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-jy,s=(playerHidden||grabActive||playerDowned||medicalOperationActive)?0:(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+jx;if(mikhailScenePlayed&&!mikhailDead){f=0;s=0;yaw=0;pitch=0}let l=Math.hypot(f,s)||1;f/=l;s/=l;const wantsSprint=injuryLevel==='none'&&(!!(keys.ShiftLeft||keys.ShiftRight)||mobileSprint)&&stamina>1&&Math.abs(f)+Math.abs(s)>.08;if(wantsSprint)stamina=Math.max(0,stamina-dt*22);else stamina=Math.min(100,stamina+dt*13);const sprintNow=wantsSprint;document.querySelector('#stamina-fill').style.width=stamina+'%';document.querySelector('#stamina-value').textContent=Math.ceil(stamina)+'%';document.querySelector('#stamina-fill-mobile').style.width=stamina+'%';document.querySelector('#stamina-value-mobile').textContent=Math.ceil(stamina);const speed=injuryLevel==='severe'?1.15:injuryLevel==='medium'?1.75:injuryLevel==='light'?2.2:(sprintNow?4.2:2.6);if((Math.abs(f)+Math.abs(s))>.08){
   playerFootstepTimer-=dt;
   if(playerFootstepTimer<=0){const sprintingNow=sprintNow;playFootstep(sprintingNow);emitNoise(sprintingNow?32:17,sprintingNow?'RUNNING FOOTSTEPS':'FOOTSTEPS');playerFootstepTimer=sprintingNow?.31:.48;}
 }
 const nextX=camera.position.x+(-Math.sin(yaw)*f+Math.cos(yaw)*s)*speed*dt;
 const nextZ=camera.position.z+(-Math.cos(yaw)*f-Math.sin(yaw)*s)*speed*dt;
 const archiveDoor=nextZ<-14.55&&nextZ>-17.45;
 const generatorDoor=nextZ<-23.75&&nextZ>-26.25;
 const deconDoor=generatorDoor;
 const observationDoor=nextZ<-37.45&&nextZ>-34.55;
 const medicalDoor=nextZ<-42.55&&nextZ>-45.45;
 // Room-side collision permits entering and leaving through the same doorway.
 if(camera.position.x>4.5){
   if(nextX<4.7&&(archiveDoor||medicalDoor||deconDoor)){camera.position.x=nextX;camera.position.z=THREE.MathUtils.clamp(nextZ,-49.3,7.5);}
   else if(camera.position.z<-39){camera.position.x=THREE.MathUtils.clamp(nextX,4.7,11.35);camera.position.z=THREE.MathUtils.clamp(nextZ,-48.25,-39.75);}
   else if(camera.position.z<-20.25&&camera.position.z>-29.75){camera.position.x=THREE.MathUtils.clamp(nextX,4.7,11.35);camera.position.z=THREE.MathUtils.clamp(nextZ,-29.25,-20.75);}
   else {camera.position.x=THREE.MathUtils.clamp(nextX,4.7,11.35);camera.position.z=THREE.MathUtils.clamp(nextZ,-20.25,-11.75);}
 }else if(camera.position.x<-4.5){
   if(nextX>-4.7&&(observationDoor||generatorDoor)){camera.position.x=nextX;camera.position.z=THREE.MathUtils.clamp(nextZ,-49.3,7.5);}
   else if(camera.position.z<-20.25&&camera.position.z>-29.75){camera.position.x=THREE.MathUtils.clamp(nextX,-11.35,-4.7);camera.position.z=THREE.MathUtils.clamp(nextZ,-29.25,-20.75);}
   else {camera.position.x=THREE.MathUtils.clamp(nextX,-11.35,-4.7);camera.position.z=THREE.MathUtils.clamp(nextZ,-40.25,-31.75);}
 }else if(nextX>4.05&&(archiveDoor||medicalDoor||deconDoor)){
   if(deconDoor&&!keycardCollected){camera.position.x=Math.min(nextX,3.8);camera.position.z=nextZ;playSfx('lockRattle',.35);objectiveText.textContent='DECONTAMINATION LOCKED — ACCESS CARD REQUIRED';}
   else {camera.position.x=THREE.MathUtils.clamp(nextX,4.7,11.35);
   camera.position.z=medicalDoor?THREE.MathUtils.clamp(nextZ,-48.25,-39.75):deconDoor?THREE.MathUtils.clamp(nextZ,-29.25,-20.75):THREE.MathUtils.clamp(nextZ,-20.25,-11.75);}
 }else if(nextX<-4.05&&(observationDoor||generatorDoor)){
   camera.position.x=THREE.MathUtils.clamp(nextX,-11.35,-4.7);camera.position.z=generatorDoor?THREE.MathUtils.clamp(nextZ,-29.25,-20.75):THREE.MathUtils.clamp(nextZ,-40.25,-31.75);
 }else {camera.position.x=THREE.MathUtils.clamp(nextX,-3.8,3.8);camera.position.z=THREE.MathUtils.clamp(nextZ,-49.3,7.5);}const moving=Math.min(1,Math.abs(f)+Math.abs(s));
 flashlightProp.position.x=.34+Math.sin(t*.009)*.018*moving;
 flashlightProp.position.y=-.29+Math.abs(Math.sin(t*.012))*.018*moving;
 flashlightProp.rotation.z=-.12+Math.sin(t*.009)*.025*moving;
 camera.position.y=1.68+Math.sin(t*.008)*.012*moving+(grabActive?Math.sin(t*.045)*.045:0);multiplayer.sendInput({position:{x:camera.position.x,y:camera.position.y,z:camera.position.z},rotation:{yaw,pitch},movement:sprintNow?'sprinting':(moving>.08?'walking':'idle'),flashlight:flashlight.visible})}if(!webglContextLost&&(!mobileDevice||t-lastMobileRender>=25)){renderer.render(scene,camera);lastMobileRender=t}}requestAnimationFrame(animate);
if(new URLSearchParams(location.search).has('qa')){
 window.__NIGHTFALL_QA__={
  snapshot:()=>({started,cinemaActive,position:{x:camera.position.x,y:camera.position.y,z:camera.position.z},yaw,pitch,joystick:{x:jx,y:jy},flashlight:flashlight.visible,flashlightBeam:flashlightBeam.visible,flashlightButtonPressed:mobileFlashButton?.getAttribute('aria-pressed')==='true',sprinting:mobileSprint,health:playerHealth,injury:injuryLevel,grabActive,grabTaps,grabPanelVisible:grabPanel.style.display==='flex',audioContext:audioContext?.state||'unavailable',models:{...characterAssetState}}),
  testGrabStart:()=>beginCreatureGrab(),
  testGrabTap:()=>struggle(),
  testFootstep:()=>playFootstep(false),
  testDoor:()=>playDoorSound(),
  testScreamer:()=>playCreatureScreamer(),
  scareState:()=>({visible:getComputedStyle(scare).display!=='none',active:scare.classList.contains('show'),animation:getComputedStyle(scare).animationName,creatureVisible:scareCreature3D.visible,creatureScale:scareCreature3D.scale.x,creatureZ:scareCreature3D.position.z,animationFrame:scareFrame!==0})
 };
}
addEventListener('resize',()=>{updateOrientationGuard();camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,mobileDevice?.9:1.5))});