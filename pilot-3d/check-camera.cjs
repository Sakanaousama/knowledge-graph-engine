const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const dir=path.resolve(__dirname,'../dist/3d-explorer');
const url=pathToFileURL(path.join(dir,'index.html')).href+'#food';

async function check(browser,width){
  const phone=width<500;
  const page=await browser.newPage({viewport:{width,height:930},offline:true,isMobile:phone,hasTouch:phone});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.setDefaultTimeout(4500);
  await page.goto(url);
  const space=page.locator('#space');
  const tokyo=page.locator('[data-id="region:東京"]');
  const stage=await space.boundingBox();
  const center=async el=>{
    const box=await el.boundingBox();
    return {x:box.x+box.width/2,y:box.y+box.height/2};
  };
  const points=()=>page.locator('.node').evaluateAll(list=>list.map(b=>{
    const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2];
  }));
  const coordinates=()=>page.locator('.node').evaluateAll(ns=>ns.map(b=>b.node.world.toArray()));
  const zoom=async()=>parseInt(await page.innerText('#zoom'));
  const mouseDrag=async (a,dx,dy)=>{
    await page.mouse.move(a.x,a.y);await page.mouse.down();
    await page.mouse.move(a.x+dx,a.y+dy,{steps:8});await page.mouse.up();
  };
  const touch=async frames=>{
    const session=await page.context().newCDPSession(page);
    for(const [type,...touchPoints] of frames){
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:touchPoints.map((p,i)=>({...p,id:i+1}))});
      await page.waitForTimeout(75);
    }
    await session.detach();
    await page.waitForTimeout(220);
  };
  const start=await points(),world=await coordinates();
  const bg={x:stage.x+16,y:stage.y+14};
  if(phone){
    const a=await center(tokyo);
    const b={x:a.x-75,y:a.y};
    await touch([['touchStart',a],['touchStart',a,b],
      ['touchMove',{x:a.x+20,y:a.y},{x:b.x-25,y:b.y}],['touchEnd']]);
    assert(await zoom()>120);
    assert.deepEqual(await coordinates(),world);
    await page.tap('#zoom');
    await touch([['touchStart',bg],['touchMove',{x:bg.x+35,y:bg.y+25}],
      ['touchMove',{x:bg.x+70,y:bg.y+35}],['touchEnd']]);
  }else await mouseDrag(bg,74,32);
  const turned=await points();
  assert(turned.every(([x,y],i)=>Math.hypot(x-start[i][0],y-start[i][1])>1));
  assert.deepEqual(await coordinates(),world);
  assert.equal(await page.innerText('h1'),'美食');
  assert.equal(await zoom(),100);
  if(!phone){
    await page.mouse.move(stage.x+stage.width/2,stage.y+stage.height/2);
    await page.mouse.wheel(0,-100);
    await page.waitForFunction(()=>parseInt(document.querySelector('#zoom').textContent)>100);
  }
  const a=await center(tokyo);
  if(phone)await touch([['touchStart',a],['touchMove',{x:a.x-12,y:a.y+8}],
    ['touchMove',{x:a.x-26,y:a.y+17}],['touchEnd']]);
  else await mouseDrag(a,-26,17);
  const after=await center(tokyo);
  assert(Math.hypot(after.x-a.x+26,after.y-a.y-17)<1,'dragging follows screen axes');
  const moved=await coordinates();
  assert.equal(moved.filter((v,i)=>JSON.stringify(v)!==JSON.stringify(world[i])).length,1);
  assert.equal(await page.innerText('h1'),'美食');
  await page.click('#zoom');
  assert.equal(await zoom(),100);
  assert.deepEqual(await coordinates(),moved);
  await page.click('#restore');
  assert.deepEqual(await points(),start);
  await page.click('#relate');
  if(phone)await tokyo.tap();else await tokyo.click();
  await page.mouse.move(0,0);
  assert.equal(await page.innerText('h1'),'美食');
  assert.equal(await page.innerText('aside h2'),'東京');
  assert.equal(await page.locator('#details .entry').count(),10);
  assert((await page.locator('.edge.hot').count())>0);
  assert(await page.locator('.flow:visible').count()>0);
  await page.screenshot({path:path.join(dir,'connections-'+width+'.png')});
  await page.locator('.entry').filter({hasText:'牛舌'}).click();
  assert.equal(await page.innerText('aside h2'),'牛舌');
  assert(await page.locator('[data-id="dish:牛舌"].active').count());
  await page.mouse.click(bg.x,bg.y);
  assert.equal(await page.locator('.edge.hot').count(),0);
  await page.click('#relate');
  // On phones, following 牛舌 advances to its outer-ring page.
  const current=await points();
  await space.focus();
  await page.keyboard.press('ArrowRight');
  assert.notDeepEqual(await points(),current);
  await page.keyboard.press('+');assert.equal(await zoom(),120);
  await page.keyboard.press('Home');assert.deepEqual(await points(),current);
  await page.click('[data-layout="galaxy"]');
  await page.waitForSelector('#space.changing');
  await page.waitForSelector('#space:not(.changing)');
  await page.click('#spin');await page.mouse.move(0,0);
  const galaxy=await points();
  await page.waitForTimeout(350);
  assert.notDeepEqual(await points(),galaxy,'automatic rotation');
  await page.click('#spin');
  const paused=await points();
  await page.waitForTimeout(170);
  assert.deepEqual(await points(),paused);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.click('[data-layout="rings"]');
  assert.equal(await page.locator('#space.changing').count(),0);
  await page.reload();
  await page.click('[data-layout="galaxy"]');
  assert.equal(await page.getAttribute('#spin','aria-pressed'),'false');
  const still=await points();
  await page.waitForTimeout(180);assert.deepEqual(await points(),still);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log(width,'camera, zoom, drag, connected nodes, motion and reduced motion passed');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{for(const width of [1366,390])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
