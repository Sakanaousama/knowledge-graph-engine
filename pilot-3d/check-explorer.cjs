const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const dir=path.resolve(__dirname,'../dist/3d-explorer');
const url=pathToFileURL(path.join(dir,'index.html')).href;
const lesson=pathToFileURL(path.resolve(dir,'../3d-step-1/index.html')).href;

async function checkSpacing(page){
  const collisions=await page.locator('.node').evaluateAll(buttons=>{
    const errors=[];
    for(const [i,a] of buttons.entries()){
      const p=a.querySelector('.caption').getBoundingClientRect();
      for(const b of buttons.slice(i+1)){
        const q=b.querySelector('.caption').getBoundingClientRect();
        if(p.left<q.right&&p.right>q.left&&p.top<q.bottom&&p.bottom>q.top)
          errors.push('Labels '+a.title+' / '+b.title);
        const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
        if(Math.hypot(x.x+x.width/2-y.x-y.width/2,x.y+x.height/2-y.y-y.height/2)<(x.width+y.width)/2-1)
          errors.push('Spheres '+a.title+' / '+b.title);
      }
    }
    return errors;
  });
  assert.deepEqual(collisions,[]);
}

async function drag(page,target,touch,dx=44){
  const box=await target.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  if(touch){
    const session=await page.context().newCDPSession(page);
    const send=(type,dx=0,dy=0)=>session.send('Input.dispatchTouchEvent',{type,
      touchPoints:type==='touchEnd'?[]:[{x:x+dx,y:y+dy,id:1}]});
    await send('touchStart');
    await page.waitForTimeout(55);
    await send('touchMove',dx/3,7);
    await page.waitForTimeout(65);
    await send('touchMove',dx,28);
    await page.waitForTimeout(100);
    await send('touchEnd');await session.detach();
    // Let the browser finish the touch gesture before tapping another control.
    await page.waitForTimeout(200);
  }else{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+28,{steps:6});
    await page.mouse.up();
  }
  const moved=await target.boundingBox();
  assert(Math.abs(moved.x-box.x-dx)<1&&Math.abs(moved.y-box.y-28)<1,JSON.stringify({box,moved}));
  return box;
}
async function check(page,width){
  const touch=width<500;
  page.setDefaultTimeout(4000);
  const click=loc=>touch?loc.tap():loc.click();
  const node=id=>page.locator('[data-id="'+id+'"]');
  const edges=()=>page.locator('.edge').evaluateAll(list=>list.map(e=>e.getAttribute('d')));
  const status=()=>page.locator('#stats').innerText();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.on('request',r=>{if(/^http/.test(r.url()))errors.push(r.url())});
  if(width===320)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await page.goto(url);
  assert.match(await page.innerText('#mode'),width===320?/2D/:/WebGL/);
  assert.match(await status(),/^10 個項目.*10 份來源/);
  const tokyo=node('region:東京');
  const before=await edges();
  const start=await drag(page,tokyo,touch);
  assert.notDeepEqual(await edges(),before);
  assert.equal(await page.innerText('h1'),'觀賞');
  await click(page.locator('#restore'));
  assert.deepEqual(await edges(),before);
  assert.deepEqual(await tokyo.boundingBox(),start);
  await tokyo.focus();
  await page.keyboard.press('ArrowDown');
  assert.notDeepEqual(await edges(),before);
  await click(page.locator('#restore'));
  for(const [view,n,e] of [['home',10,14],['sights',17,10],['food',24,33],['tokyo',4,4]]){
    await click(page.locator('#nav a[href="#'+view+'"]'));
    await page.waitForFunction(view=>location.hash==='#'+view,view);
    await page.waitForFunction(view=>document.querySelector('h1').innerText===view,({home:'日本旅行圖譜',sights:'觀賞',food:'美食',tokyo:'東京'})[view]);
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(dir,view+'-'+width+'.png')});
    const ids=new Set();
    let count=0;
    for(;;){
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      await checkSpacing(page);
      await click(page.locator('[data-layout="galaxy"]'));
      await checkSpacing(page);
      await click(page.locator('[data-layout="rings"]'));
      for(const id of await page.locator('.node').evaluateAll(ns=>ns.map(b=>b.dataset.id)))ids.add(id);
      count+=(await edges()).length;
      const next=page.locator('#pages button').last();
      if(!await next.count()||await next.isDisabled())break;
      await click(next);
    }
    assert.equal(ids.size,n);assert.equal(count,e);
    console.log(width,view,ids.size,'nodes',count,'edges');
  }
  await click(page.locator('button.entry').filter({hasText:'文化 × 觀賞'}));
  assert.equal(await page.locator('.entry').count(),2);
  await click(page.locator('#nav a[href="#sights"]'));
  await click(tokyo);
  await page.waitForFunction(()=>document.querySelector('h1').innerText==='東京 · 觀賞');
  assert.match(await status(),/^3 個項目/);
  await click(page.locator('.node[title^="WILLER"]'));
  assert.match(await page.innerText('#details'),/來源摘要/);
  await click(page.locator('#nav a[href="#food"]'));
  await click(tokyo);
  await page.waitForFunction(()=>document.querySelector('h1').innerText==='東京 · 美食');
  assert.match(await status(),/^10 個項目/);
  if(await node('dish:牛舌').count())await click(node('dish:牛舌'));
  else await click(page.locator('#details .tag').filter({hasText:'牛舌'}).first());
  await page.waitForFunction(()=>document.querySelector('h1').innerText.endsWith('牛舌'));
  assert.match(await status(),/^2 個項目/);
  await click(page.locator('.node[title*="利久"]'));
  assert.match(await page.innerText('aside'),/來源摘要/);
  if(touch)await click(page.locator('.search'));
  await page.fill('#query','大阪');
  assert.match(await status(),/^0 個項目/);
  await page.fill('#query','利久');
  assert.match(await status(),/^1 個項目/);
  await page.goto(url+'#topic=美食&region=大阪');
  await page.waitForFunction(()=>document.querySelector('h1').innerText==='大阪 · 美食');
  if(width>=1200){
    assert.equal(await page.locator('.node').count(),14);assert.equal((await edges()).length,11);
    const ring=await edges();
    await click(page.locator('[data-layout="galaxy"]'));
    assert.notDeepEqual(await edges(),ring);
    await drag(page,node('dish:拉麵'),false);
    await click(page.locator('[data-layout="rings"]'));
    assert.deepEqual(await edges(),ring);
    await page.goto(url+'#topic=美食&region=京都');
    await click(page.locator('.node[title^="糖太朗"]'));
    assert.match(await page.innerText('#details'),/101-22/);
  }
  await page.goto(lesson);
  const handle=page.locator('#stage button').first();
  const initial=await drag(page,handle,touch,-44);
  await click(page.locator('#reset'));
  assert.deepEqual(await handle.boundingBox(),initial);
  await click(page.locator('header a'));
  await page.waitForURL(url);
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const width of [1366,768,390,320]){
      const page=await browser.newPage({viewport:{width,height:900},offline:true,hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce'});
      await check(page,width);await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
