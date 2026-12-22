import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require = createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const base=process.env.TEST_ORIGIN || 'http://127.0.0.1:4417/same-frame/';
const browser = await chromium.launch({channel:process.env.TEST_BROWSER || 'msedge',headless:true,chromiumSandbox:true,
  args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try {
  const ctx = await browser.newContext({viewport:{width:393,height:852},locale:'zh-TW',hasTouch:true});
  // Exercise calls without opening an OS dialog or sending test pictures anywhere.
  await ctx.addInitScript(()=>{
    window.shares = [];
    Object.defineProperties(navigator,{
      canShare:{value:({files})=>!!files?.length && !window.unsupported},
      share:{value:async ({files})=>{
        window.shares.push(files.map(file=>({name:file.name,type:file.type,size:file.size})));
        if (window.shareError) throw new DOMException('Simulated share result',window.shareError);
        if (window.delayShare) await new Promise(resolve=>{window.finishShare=resolve;});
      }}
    });
  });
  const page = await ctx.newPage();
  const errors=[];
  page.setDefaultTimeout(8500);
  page.setDefaultNavigationTimeout(18000);
  page.on('requestfailed',r=>console.log('Request failed',r.url(),r.failure()));
  page.on('pageerror',e=>{errors.push(e.message); console.error(e.message);});
  page.on('response',r=>{if(!r.ok())console.log(r.url(),r.status())});
  const shot = async name=>{if(process.env.SHOTS)await page.screenshot({path:resolve(process.env.SHOTS,name+'.png')})};
  const click = id=>page.locator('#'+id).click();
  const ready = async ()=>{try {await page.waitForSelector('#shutter:enabled')} catch(error){console.log(page.url(),await page.locator('body').innerText());throw error}};
  await page.goto(base+'?lang=zh-TW');
  console.log('loaded',await page.title());
  await ready();
  console.log('Synthetic device',await page.locator('#live').evaluate(n=>[n.width,n.height]));
  await ctx.addInitScript(()=>{
    if(!navigator.mediaDevices) return;
    const pattern = document.createElement('canvas');
    const g = pattern.getContext('2d');
    window.drawPattern = (width=900,height=1200,color='#255078')=>{
      pattern.width=width;pattern.height=height;
      g.fillStyle=color;g.fillRect(0,0,width,height);
      for(const [i,c] of ['#ff0000','#00ff00','#0000ff','#ffff00'].entries()){
        g.fillStyle=c;
        g.fillRect(i%2?width-60:0,i>1?height-60:0,60,60);
      }
      g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.arc(width/2,height/2,200,0,2*Math.PI);g.stroke();
    };
    window.drawPattern();
    setInterval(()=>g.fillRect(10,10,1,1),80);
    navigator.mediaDevices.getUserMedia=async()=>pattern.captureStream(25);
  });
  await page.reload({waitUntil:'commit'});await page.waitForLoadState('domcontentloaded');
  await ready();
  await shot('initial');
  async function checkLayout() {
    const metrics = await page.evaluate(()=>{
      const rect=id=>document.getElementById(id).getBoundingClientRect();
      const a=rect('live'), b=rect('stage'), s=rect('shutter'),hint=rect('hint');
      const canvas=document.getElementById('live');
      return [Math.abs(a.width/a.height-canvas.width/canvas.height)<.001,
        (hint.bottom<=a.top+.1||hint.top>=a.bottom-.1)&&a.width>0&&a.left>=b.left-.1 && a.right<=b.right+.1 && a.top>=b.top-.1 && a.bottom<=b.bottom+.1,
        s.bottom<=innerHeight && s.right<=innerWidth && s.top>=0 && s.left>=0,
        document.documentElement.scrollWidth<=innerWidth,document.documentElement.scrollHeight<=innerHeight,
        a.width,a.height,innerWidth,innerHeight];
    });
    assert.ok(metrics.slice(0,5).every(Boolean),JSON.stringify(metrics));
  }
  await checkLayout();
  await click('shutter');
  await page.waitForSelector('#ghost:visible');await ready();
  const first = await page.locator('#ghost').getAttribute('src');
  assert.equal(await page.locator('#ghost').evaluate(n=>getComputedStyle(n).opacity),'0.3');
  await page.locator('#frame').hover();await page.mouse.down();
  assert.equal(await page.locator('#ghost').isVisible(),false);
  await page.mouse.up();
  assert.equal(await page.locator('#ghost').isVisible(),true);
  await click('help');
  await shot('info');
  await page.locator('#opacity').press('ArrowRight');
  await click('close');
  assert.equal(await page.locator('#ghost').evaluate(n=>getComputedStyle(n).opacity),'0.35');
  await page.evaluate(()=>window.drawPattern(900,1200,'#733737'));
  await page.waitForFunction(()=>document.querySelector('#live').getContext('2d').getImageData(200,200,1,1).data[0]>100);
  await shot('guide');
  await click('shutter');await ready();
  assert.equal(await page.locator('#ghost').getAttribute('src'),first);
  assert.equal(await page.locator('#total').innerText(),'2');
  await click('roll');await shot('album');
  const getFile=async()=>{
    const promise=page.waitForEvent('download');
    await click('save');const file=await promise;return readFileSync(await file.path());
  };
  const jpeg=await getFile();
  const validate = async (jpeg,w,h,red)=>{
    const [width,height,...colors]=await page.evaluate(async data=>{
      const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(data),ch=>ch.charCodeAt(0))],{type:'image/jpeg'}));
      const {width,height}=bitmap,canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const g=canvas.getContext('2d');g.drawImage(bitmap,0,0);
      return [width,height,...[[1,1],[width-2,1],[1,height-2],[width-2,height-2],[200,200]].map(([x,y])=>[...g.getImageData(x,y,1,1).data].slice(0,3))];
    },jpeg.toString('base64'));
    assert.deepEqual([width,height],[w,h]);
    const target=[[255,0,0],[0,255,0],[0,0,255],[255,255,0],red?[115,55,55]:[37,80,120]];
    console.log('Export',width,height,JSON.stringify(colors));
    for(const [i,rgb] of target.entries())rgb.forEach((n,j)=>assert.ok(Math.abs(colors[i][j]-n)<8));
  };
  await validate(jpeg,900,1200,true);
  await click('all');
  const zip=await getFile();
  let offset=0;
  for (const red of [false,true]) {
    assert.equal(zip.readUInt32LE(offset),0x04034b50);
    const end=offset+30+zip.readUInt16LE(offset+26);
    offset=end+zip.readUInt32LE(offset+18);
    await validate(zip.subarray(end,offset),900,1200,red);
  }
  assert.equal(zip.readUInt32LE(offset),0x02014b50);
  assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
  await page.locator('.tile button').first().click();
  assert.equal(await page.locator('#size').innerText(),'900 × 1200');
  await click('exit');await click('back');
  for (const [width,height] of [[852,393],[1024,768],[768,1024],[320,568],[1440,900],[390,844]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await checkLayout();
    if(width===852)await shot('wide');
  }
  await page.setViewportSize({width:852,height:393});
  await page.evaluate(()=>window.drawPattern(1200,900));
  await page.waitForSelector('#shutter:disabled');
  assert.equal(await page.locator('#ghost').isVisible(),false);
  await click('reset');await ready();await checkLayout();await shot('landscape');
  await click('shutter');await ready();
  await click('roll');await validate(await getFile(),1200,900,false);await click('back');
  await page.reload({waitUntil:'commit'});await page.waitForLoadState('domcontentloaded');
  await ready();
  await page.waitForFunction(()=>document.querySelector('#total').textContent==='3');
  assert.equal(await page.locator('#opacity').inputValue(),'35');
  await click('roll');await click('all');
  page.once('dialog',d=>d.dismiss());await click('remove');assert.equal(await page.locator('.tile').count(),3);
  page.once('dialog',d=>d.accept());await click('remove');await page.waitForSelector('#roll:disabled');
  console.log('Reset, rotation, selection, persistence, deletion OK');
  const mode = value=>page.locator('#saveMode input[value="'+value+'"]');
  const choose = async value=>{
    await click('help');
    await mode(value).check();
    await click('close');
  };
  const take = async ()=>{await click('shutter');await ready();};
  const shared = ()=>page.evaluate(()=>window.shares);
  await page.setViewportSize({width:393,height:852});
  assert.ok(await mode('later').isChecked());
  await take();await click('reset');
  assert.deepEqual(await shared(),[]);
  await choose('each');
  await page.reload({waitUntil:'commit'});
  await ready();
  assert.ok(await mode('each').isChecked());
  await page.evaluate(()=>{window.delayShare=true;});
  await click('shutter');
  await page.waitForFunction(()=>!!window.finishShare);
  for (const id of ['shutter','reset','roll']) assert.ok(await page.locator('#'+id).isDisabled());
  await page.evaluate(()=>{window.delayShare=false;window.finishShare();});
  await ready();
  const firstGuide = await page.locator('#ghost').getAttribute('src');
  await page.evaluate(()=>{window.shareError='AbortError';});
  await take();
  assert.equal(await page.locator('#ghost').getAttribute('src'),firstGuide);
  assert.ok(!await page.locator('#album').isVisible());
  assert.equal(await page.locator('#total').innerText(),'3');
  const singles=await shared();
  assert.deepEqual(singles.map(s=>s.length),[1,1]);
  assert.notEqual(singles[0][0].name,singles[1][0].name);
  assert.ok(singles.flat().every(f=>f.size && f.type==='image/jpeg' && f.name.endsWith('.jpg')));
  await click('reset');
  await choose('group');
  await page.evaluate(()=>{window.shareError='';});
  await take();await take();await take();
  await click('roll');
  page.once('dialog',d=>d.accept());
  await click('remove');
  await page.waitForFunction(()=>document.querySelector('#total').textContent==='5');
  await click('back');
  assert.deepEqual(await shared(),singles);
  const expected=await page.evaluate(()=>photos.slice(-2).map(p=>fileOf(p).name));
  await click('reset');await ready();
  assert.deepEqual((await shared()).at(-1).map(f=>f.name),expected);
  assert.ok(await page.locator('#ghost').isHidden());
  await take();
  await click('roll');
  page.once('dialog',d=>d.accept());
  await click('remove');
  await page.waitForSelector('#reset:disabled',{state:'attached'});
  await click('back');
  assert.equal((await shared()).length,3,'deletion must not trigger a share');
  await page.evaluate(()=>{window.shareError='NotAllowedError';});
  await take();await take();await click('reset');
  await page.waitForSelector('#album[open]');
  assert.equal(await page.locator('.tile input:checked').count(),2);
  assert.equal(await page.locator('#selected').innerText(),'2 / 7');
  assert.ok(await page.locator('#notice').innerText());
  await shot('save-retry');
  await page.evaluate(()=>{window.shareError='';});
  await click('share');
  const retried = await shared();
  assert.deepEqual(retried[3],retried[4]);
  await click('back');
  await choose('each');
  await page.evaluate(()=>{window.unsupported=true;});
  await take();
  await page.waitForSelector('#album[open]');
  assert.equal(await page.locator('.tile input:checked').count(),1);
  assert.ok(await page.locator('#share').isHidden());
  await validate(await getFile(),900,1200,false);
  await click('back');
  await choose('later');
  await click('reset');
  await take();
  assert.equal((await shared()).length,5);
  assert.ok(await page.locator('#album').isHidden());
  console.log('Save modes, set boundaries, cancellation, deletion and retry OK');
  await page.setViewportSize({width:320,height:568});
  for(const lang of Object.keys(JSON.parse(readFileSync('tools/directory-names.json')))) {
    await page.selectOption('#language',lang);
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await checkLayout();
    assert.equal(await page.title(),JSON.parse(readFileSync('tools/directory-names.json'))[lang]);
    await click('help');
    assert.equal(await page.locator('#saveMode input').count(),3);
    assert.ok(await mode('later').isChecked());
    assert.ok(await page.locator('#info').evaluate(n=>n.scrollWidth<=n.clientWidth+1),lang);
    await click('close');
    await page.setViewportSize({width:568,height:320});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await checkLayout();
    await page.setViewportSize({width:320,height:568});
  }
  console.log('18 locales OK');
  await ctx.setOffline(true);
  await page.goto(base+'?lang=zh-TW');
  await ready();
  await choose('group');
  await page.evaluate(()=>{window.shareError='AbortError';});
  await take();await click('reset');await ready();
  assert.deepEqual((await shared()).map(s=>s.length),[1]);
  assert.ok(await page.locator('#album').isHidden());
  assert.ok(await page.locator('#ghost').isHidden());
  await take();await click('reset');await ready();
  assert.deepEqual((await shared()).map(s=>s.length),[1,1]);
  await choose('later');
  console.log('Offline worker OK');
  await page.goto(pathToFileURL(resolve('offline.html')).href);
  await ready();await choose('each');await take();
  assert.deepEqual((await shared()).map(s=>s.length),[1]);
  await click('roll');await validate(await getFile(),900,1200,false);await click('back');
  console.log('Standalone HTML offline OK');
  await ctx.setOffline(false);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'indexedDB',{value:null});
    Object.defineProperty(window,'localStorage',{get(){throw new DOMException('','SecurityError');}});
  });
  await page.goto(base+'?lang=zh-TW');
  await ready();
  assert.ok(await mode('later').isChecked());
  await click('help');await mode('each').check();
  assert.ok(await page.locator('#settingWarning').isVisible());
  await click('close');await take();
  assert.deepEqual((await shared()).map(s=>s.length),[1]);
  assert.match(await page.locator('#hint').textContent(),/離開前請下載/);
  await click('roll');await validate(await getFile(),900,1200,false);await click('back');
  console.log('Storage failure recovery OK');
  await page.addInitScript(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('','NotAllowedError')}});
  await page.setViewportSize({width:393,height:852});
  await page.goto(base+'?lang=zh-TW');
  await page.waitForSelector('#retry');await shot('denied');
  assert.equal(await page.locator('#shutter').isDisabled(),true);
  assert.deepEqual(errors,[]);
  console.log('Denied state OK');
}finally{await browser.close()}
