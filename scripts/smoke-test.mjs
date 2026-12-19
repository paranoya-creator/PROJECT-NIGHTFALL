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
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:4173/?qa=1',{waitUntil:'networkidle',timeout:30000});
  if(!(await page.locator('canvas').count()))throw new Error('Three.js canvas was not created.');
  if(!(await page.locator('#start').isVisible()))throw new Error('Main menu Play button is not visible.');
  await page.locator('#start').click();
  await page.waitForFunction(()=>document.body.classList.contains('game-started'),{timeout:22000});
  for(const id of ['#joystick','#mobile-run','#mobile-actions','#mobile-flash','#mobile-interact']){
    const visible=await page.locator(id).evaluate(el=>getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0);
    if(!visible)throw new Error('Mobile control is not visible: '+id);
  }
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
  await page.evaluate(()=>window.__NIGHTFALL_QA__.testFootstep());
  await page.evaluate(()=>window.__NIGHTFALL_QA__.testDoor());
  if(errors.length)throw new Error('Browser runtime errors: '+errors.join(' | '));
  console.log('Nightfall browser smoke test passed: canvas, menu, intro, mobile joystick movement, camera look, HUD and audio triggers.');
  await context.close();
}catch(error){
  console.error(error);
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  server.kill('SIGTERM');
}
