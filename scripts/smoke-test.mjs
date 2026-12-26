import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';

const server=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4173','--strictPort'],{stdio:'ignore'});
let browser;
const errors=[];
try{
  let ready=false;
  for(let i=0;i<60;i++){
    try{const response=await fetch('http://127.0.0.1:4173/');if(response.ok){ready=true;break;}}catch{}
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  if(!ready)throw new Error('Vite preview server did not start.');
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=swiftshader','--enable-webgl']});
  const device=devices['iPhone 13'];
  const context=await browser.newContext({...device,viewport:{width:844,height:390},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:4173/?qa=1',{waitUntil:'networkidle',timeout:30000});
  const pwa=await page.evaluate(async()=>{
    const response=await fetch('./manifest.webmanifest');
    const manifest=await response.json();
    const registration=await Promise.race([navigator.serviceWorker.ready,new Promise(resolve=>setTimeout(()=>resolve(null),10000))]);
    return {manifestOk:response.ok,display:manifest.display,orientation:manifest.orientation,registration:!!registration,scope:registration?.scope||''};
  });
  if(!pwa.manifestOk||pwa.display!=='standalone'||pwa.orientation!=='landscape'||!pwa.registration)throw new Error('Installable PWA manifest or offline service worker did not initialize.');
  if(!(await page.locator('canvas').count()))throw new Error('Three.js canvas was not created.');
  if(!(await page.locator('#start').isVisible()))throw new Error('Main menu Play button is not visible.');
  await page.locator('#start').click();
  await page.locator('#nf-lobby [data-action=solo]').click();
  await page.waitForFunction(()=>document.body.classList.contains('game-started'),null,{timeout:25000});
  for(const id of ['#joystick','#mobile-run','#mobile-actions','#mobile-flash','#mobile-interact']){
    const visible=await page.locator(id).evaluate(el=>getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0);
    if(!visible)throw new Error('Mobile control is not visible: '+id);
  }
  const flashBefore=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  await page.locator('#mobile-flash').click();
  const flashAfter=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(flashAfter.flashlight===flashBefore.flashlight)throw new Error('Mobile flashlight button did not toggle.');
  await page.locator('#mobile-flash').click();
  const flashRestored=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(flashRestored.flashlight!==flashBefore.flashlight)throw new Error('Mobile flashlight button did not switch off again.');
  if(flashAfter.flashlightBeam!==flashAfter.flashlight)throw new Error('Visible flashlight beam did not follow flashlight state.');
  if(flashAfter.flashlightButtonPressed!==flashAfter.flashlight||flashRestored.flashlightButtonPressed!==flashRestored.flashlight)throw new Error('Mobile flashlight button visual/accessible state did not stay synchronized.');
  await page.locator('#mobile-run').dispatchEvent('pointerdown',{pointerId:77,pointerType:'touch',isPrimary:true});
  const sprintHeld=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot().sprinting);
  await page.locator('#mobile-run').dispatchEvent('pointerup',{pointerId:77,pointerType:'touch',isPrimary:true});
  const sprintReleased=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot().sprinting);
  if(!sprintHeld||sprintReleased)throw new Error('Mobile sprint button did not press and release correctly.');
  const before=await page.evaluate(()=>window.__NIGHTFALL_QA__?.snapshot());
  if(!before)throw new Error('QA diagnostics were not initialized.');
  const joy=await page.locator('#joystick').boundingBox();
  await page.evaluate(({x,y})=>{
    const makeTouch=(id,px,py)=>new Touch({identifier:id,target:document.elementFromPoint(px,py),clientX:px,clientY:py});
    const start=makeTouch(41,x,y);
    window.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,cancelable:true,changedTouches:[start],touches:[start]}));
    const moved=makeTouch(41,x,y-32);
    window.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,cancelable:true,changedTouches:[moved],touches:[moved]}));
  },{x:joy.x+joy.width/2,y:joy.y+joy.height/2});
  await page.waitForTimeout(900);
  const moving=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(moving.position.z>=before.position.z-.08)throw new Error('Mobile joystick did not move the player forward.');
  await page.evaluate(({x,y})=>{
    const makeTouch=(id,px,py)=>new Touch({identifier:id,target:document.elementFromPoint(px,py),clientX:px,clientY:py});
    const start=makeTouch(42,x,y);
    window.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,cancelable:true,changedTouches:[start],touches:[start]}));
    const moved=makeTouch(42,x-45,y);
    window.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,cancelable:true,changedTouches:[moved],touches:[moved]}));
  },{x:760,y:190});
  const looking=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(Math.abs(looking.yaw-moving.yaw)<.04)throw new Error('Mobile right-side touch did not rotate the camera.');
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
  const released=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  await page.waitForTimeout(500);
  const afterRelease=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(Math.abs(afterRelease.position.z-released.position.z)>.045)throw new Error('Mobile movement remained active after focus loss.');
  await page.evaluate(()=>window.__NIGHTFALL_QA__.testScreamer());
  // The lunge is intentionally driven by requestAnimationFrame; wait for its first
  // rendered frames instead of sampling the initial 0.02 scale synchronously.
  await page.waitForFunction(()=>{const s=window.__NIGHTFALL_QA__.scareState();return s.creatureVisible&&s.creatureScale>.08&&s.creatureZ>-2.15;},null,{timeout:5000});
  const scare=await page.evaluate(()=>window.__NIGHTFALL_QA__.scareState());
  if(!scare.visible||!scare.active||scare.animation!=='nightfallScareFlash')throw new Error('Creature jumpscare overlay/animation did not activate correctly.');
  if(!scare.creatureVisible||scare.creatureScale<=.02)throw new Error('3D creature did not lunge into the jumpscare camera.');
  await page.waitForTimeout(100);
  await page.evaluate(()=>window.__NIGHTFALL_QA__.testFootstep());
  await page.evaluate(()=>window.__NIGHTFALL_QA__.testDoor());
  await page.evaluate(()=>window.__NIGHTFALL_QA__.testGrabStart());
  const grabStarted=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(!grabStarted.grabActive||!grabStarted.grabPanelVisible)throw new Error('Creature grab QTE did not open.');
  await page.locator('#mobile-interact').click({force:true});
  await page.waitForTimeout(300);
  const firstGrabTap=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(firstGrabTap.grabTaps!==1)throw new Error('Mobile E button did not trigger the creature escape action.');
  for(let i=1;i<12;i++)await page.evaluate(()=>window.__NIGHTFALL_QA__.testGrabTap());
  const grabEscaped=await page.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(grabEscaped.grabActive||grabEscaped.grabPanelVisible)throw new Error('Mobile interaction button did not complete the creature escape QTE.');
  if(grabEscaped.health!==75||grabEscaped.injury!=='medium')throw new Error('Successful escape did not apply the expected health and injury state.');
  if(errors.length)throw new Error('Browser runtime errors: '+errors.join(' | '));
  await context.close();

  // Desktop regression: keyboard movement and mouse-look must remain active
  // even when the browser window is narrower than a typical desktop monitor.
  const desktopContext=await browser.newContext({viewport:{width:640,height:900},isMobile:false,hasTouch:false});
  const desktopPage=await desktopContext.newPage();
  desktopPage.setDefaultTimeout(20000);
  desktopPage.on('pageerror',error=>errors.push(error.message));
  await desktopPage.goto('http://127.0.0.1:4173/?qa=1',{waitUntil:'networkidle',timeout:30000});
  if(!(await desktopPage.locator('#start').isVisible()))throw new Error('Desktop main menu is not visible.');
  await desktopPage.locator('#start').click();
  await desktopPage.locator('#nf-lobby [data-action=solo]').click();
  await desktopPage.waitForFunction(()=>document.body.classList.contains('game-started'),null,{timeout:25000});
  const desktopBefore=await desktopPage.evaluate(()=>window.__NIGHTFALL_QA__?.snapshot());
  await desktopPage.keyboard.down('KeyW');
  await desktopPage.waitForTimeout(650);
  await desktopPage.keyboard.up('KeyW');
  const desktopAfter=await desktopPage.evaluate(()=>window.__NIGHTFALL_QA__?.snapshot());
  if(!(desktopAfter.position.z<desktopBefore.position.z-.08))throw new Error('Desktop WASD movement did not move the player.');
  const canvas=desktopPage.locator('canvas');
  const rect=await canvas.boundingBox();
  await desktopPage.mouse.move(rect.x+rect.width*.55,rect.y+rect.height*.5);
  await desktopPage.mouse.down();
  await desktopPage.mouse.move(rect.x+rect.width*.7,rect.y+rect.height*.5,{steps:4});
  await desktopPage.mouse.up();
  const desktopLook=await desktopPage.evaluate(()=>window.__NIGHTFALL_QA__.snapshot());
  if(Math.abs(desktopLook.yaw-desktopAfter.yaw)<.025)throw new Error('Desktop mouse-look did not rotate the camera.');
  if(errors.length)throw new Error('Browser runtime errors: '+errors.join(' | '));
  console.log('Nightfall browser smoke test passed: mobile touch movement/look and desktop WASD/mouse-look, menus, HUD and audio triggers.');
  await desktopContext.close();
  await context.close();
}catch(error){
  console.error(error);
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  server.kill('SIGTERM');
}
