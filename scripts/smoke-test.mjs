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
  await page.goto('http://127.0.0.1:4173/',{waitUntil:'networkidle',timeout:30000});
  if(!(await page.locator('canvas').count()))throw new Error('Three.js canvas was not created.');
  if(!(await page.locator('#start').isVisible()))throw new Error('Main menu Play button is not visible.');
  await page.locator('#start').click();
  await page.waitForFunction(()=>document.body.classList.contains('game-started'),{timeout:22000});
  for(const id of ['#joystick','#mobile-run','#mobile-actions','#mobile-flash','#mobile-interact']){
    const visible=await page.locator(id).evaluate(el=>getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0);
    if(!visible)throw new Error('Mobile control is not visible: '+id);
  }
  if(errors.length)throw new Error('Browser runtime errors: '+errors.join(' | '));
  console.log('Nightfall browser smoke test passed: canvas, menu start, intro transition, mobile HUD and controls.');
  await context.close();
}catch(error){
  console.error(error);
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  server.kill('SIGTERM');
}
