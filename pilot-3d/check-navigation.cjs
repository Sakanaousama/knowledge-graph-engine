const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const url=pathToFileURL(path.resolve(__dirname,'../dist/3d-explorer/index.html')).href;

function collisions(){
  const stage=document.querySelector('#space');
  const boxes=[...stage.querySelectorAll('.node:not(.offstage)')].map(b=>{
    const label=b.querySelector('.caption'),p=b.getBoundingClientRect();
    return {name:b.title,x:p.x+p.width/2,y:p.y+p.height/2,r:b.node.radius,
      text:label.getBoundingClientRect(),hidden:getComputedStyle(label).visibility==='hidden'};
  });
  const issues=[];
  for(const [i,a] of boxes.entries()){
    if(a.hidden)issues.push('hidden '+a.name);
    const p=a.text;
    for(const [j,b] of boxes.entries()){
      if(i===j)continue;
      if(i<j){
        if(Math.hypot(a.x-b.x,a.y-b.y)<a.r+b.r-.2)issues.push('balls '+a.name+' / '+b.name);
        const q=b.text;
        if(p.left<q.right&&p.right>q.left&&p.top<q.bottom&&p.bottom>q.top)
          issues.push('labels '+a.name+' / '+b.name);
      }
      const dx=Math.max(0,p.left-b.x,b.x-p.right),dy=Math.max(0,p.top-b.y,b.y-p.bottom);
      if(Math.hypot(dx,dy)<b.r-.2)issues.push('text on sphere '+a.name+' / '+b.name);
    }
  }
  return issues;
}

async function check(browser,width){
  const mobile=width<500;
  const page=await browser.newPage({viewport:{width,height:900},offline:true,hasTouch:mobile,isMobile:mobile});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  if(width===320)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await page.emulateMedia({reducedMotion:'reduce'});
  const stable=()=>page.waitForSelector('#space:not(.changing):not(.departing)');
  let count=0;
  for(const name of ['food','tokyo']){
    await page.goto(url+'#'+name);
    await page.waitForFunction(text=>document.querySelector('h1').textContent===text,name==='food'?'美食':'東京');
    if(name==='food'){
      const centers=await page.locator('.node').evaluateAll(ns=>ns.slice(0,2).map(b=>{
        const r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
      }));
      await page.mouse.move(centers[0].x,centers[0].y);
      await page.mouse.down();
      await page.mouse.move(centers[1].x,centers[1].y,{steps:7});
      assert.deepEqual(await page.evaluate(collisions),[]);
      await page.mouse.up();
      assert.deepEqual(await page.evaluate(collisions),[]);
      const held=await page.locator('.node').first().boundingBox();
      assert(Math.hypot(held.x+held.width/2-centers[1].x,held.y+held.height/2-centers[1].y)<1);
      assert.equal(await page.innerText('h1'),'美食');
      await page.click('#restore');
    }
    for(const layout of ['rings','galaxy']){
      await page.click('[data-layout="'+layout+'"]');
      await page.click('#restore');
      for(let i=0;i<24;i++){
        await page.evaluate(i=>{
          const stage=document.querySelector('#space');
          const key=k=>stage.dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true}));
          key('ArrowRight');key('ArrowRight');
          key(i<7||i>=20?'ArrowUp':'ArrowDown');
          if(i===6||i===17)key('-');
          if(i===11||i===14)key('+');
        },i);
        const issues=await page.evaluate(collisions);
        assert.deepEqual(issues,[],width+' '+name+' '+layout+' angle '+i+' '+issues.join('; '));
        count++;
      }
    }
  }
  await page.goto(url+'#home');
  await page.waitForSelector('[data-id="region:東京"]');
  await page.emulateMedia({reducedMotion:'no-preference'});
  const enter=async(id,heading)=>{
    const el=page.locator('[data-id="'+id+'"]');
    const r=await el.evaluate(b=>b.node.radius);
    if(mobile)await el.tap();else await el.click();
    await page.waitForFunction(({id,r})=>{
      const box=document.querySelector('.departing');
      const focus=box&&[...box.querySelectorAll('.node')].find(b=>b.dataset.id===id);
      return focus&&focus.node.radius>r*1.1;
    },{id,r});
    await page.waitForSelector('.arriving');
    await stable();
    assert.equal(await page.innerText('h1'),heading);
    assert.deepEqual(await page.evaluate(collisions),[]);
    assert.equal(await page.locator('#space').evaluate(el=>el.inert),false);
  };
  await enter('region:東京','東京');
  await enter('topic:美食','東京 · 美食');
  assert.match(await page.innerText('#stats'),/^10 個項目/);
  await page.goBack();
  await page.waitForFunction(()=>document.querySelector('h1').textContent==='東京');
  await stable();
  await page.click('[data-id="topic:美食"]');
  await page.waitForSelector('.departing');
  await page.click('#nav a[href="#sights"]');
  await page.waitForFunction(()=>document.querySelector('h1').textContent==='觀賞');
  await stable();
  await page.waitForTimeout(400);
  assert.equal(await page.innerText('h1'),'觀賞');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.click('[data-id="region:東京"]');
  await page.waitForFunction(()=>document.querySelector('h1').textContent==='東京 · 觀賞');
  assert.equal(await page.locator('.changing,.departing').count(),0);
  assert.deepEqual(errors,[]);
  console.log(width,count,'collision checks, animated focus, history, interruption and reduced motion passed');
  await page.close();
}

module.exports={collisions};
if(require.main===module)(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{for(const width of [1366,768,390,320])await check(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
