import * as THREE from 'three';

function roundedRect(ctx,x,y,w,h,r){
  ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
}

function makeTexture(label){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=112;
  const ctx=canvas.getContext('2d');
  const text=String(label||'PLAYER').trim().slice(0,24).toUpperCase();
  ctx.clearRect(0,0,512,112);
  roundedRect(ctx,8,8,496,96,18);
  ctx.fillStyle='rgba(5,9,13,.82)';ctx.fill();
  ctx.strokeStyle='rgba(190,205,214,.72)';ctx.lineWidth=3;ctx.stroke();
  ctx.font='700 42px Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  let fitted=text;
  while(ctx.measureText(fitted).width>450&&fitted.length>4)fitted=fitted.slice(0,-1);
  ctx.fillStyle='#f0f3f5';ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=8;
  ctx.fillText(fitted,256,57);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.minFilter=THREE.LinearFilter;
  texture.magFilter=THREE.LinearFilter;
  return texture;
}

export function createNameplate(label='PLAYER'){
  const texture=makeTexture(label);
  const material=new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:true,depthWrite:false,toneMapped:false});
  const sprite=new THREE.Sprite(material);
  const width=THREE.MathUtils.clamp(String(label||'PLAYER').length*.105,.9,2.35);
  sprite.scale.set(width,.245,1);
  sprite.renderOrder=8;
  sprite.userData.setLabel=next=>{
    const old=material.map;
    material.map=makeTexture(next);
    old?.dispose();
    const nextWidth=THREE.MathUtils.clamp(String(next||'PLAYER').length*.105,.9,2.35);
    sprite.scale.set(nextWidth,.245,1);
  };
  return sprite;
}
