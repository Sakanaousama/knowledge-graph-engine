const assert=require('node:assert/strict');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const data=require('./dist/pilot-v0.4.0/clusters.json');
const ids=new Set(data.nodes.map(n=>n.id));
for(const e of data.edges)assert(ids.has(e.from)&&ids.has(e.to));
const tokyo=data.items.filter(x=>x.region==='東京');
console.log(tokyo.length,tokyo.filter(x=>x.topic==='美食').length);
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [320,390,768,1366]){
   const p=await browser.newPage({offline:true,viewport:{width,height:820}});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4000);
   await p.goto(require('node:url').pathToFileURL(require('node:path').resolve('dist/pilot-v0.4.0/index.html')).href);
   const click=s=>p.locator('#map button').filter({hasText:s}).first().click();
   const overflow=()=>p.evaluate(()=>[...document.querySelectorAll('#map button')].filter(b=>b.scrollHeight>b.clientHeight+1||b.scrollWidth>b.clientWidth+1).map(b=>b.textContent));
   assert.deepEqual(await overflow(),[]);
   const nodes=await p.locator('#map button').evaluateAll(bs=>bs.map(b=>({name:b.firstChild.textContent,x:b.offsetLeft+b.offsetWidth/2,y:b.offsetTop+b.offsetHeight/2,r:b.offsetWidth/2})));
   assert.equal(nodes[0].name,'美食');
   for(const a of nodes)for(const b of nodes)if(a!==b)assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r);
   assert(await p.locator('#map line').count()>0);
   await click('文化');
   assert.equal(await p.locator('article').count(),5);
   await p.locator('#choices button').filter({hasText:'東京'}).click();
   assert.equal(await p.locator('article').count(),3);
   await p.click('nav button');
   await click('東京');assert.deepEqual(await overflow(),[]);await click('美食');
   assert.equal(await p.locator('article').count(),tokyo.filter(x=>x.topic==='美食').length);
   await p.click('nav button');await click('京都');await click('美食');
   assert.equal(await p.locator('article').count(),13);
   await p.fill('#query','親子丼');assert.equal(await p.locator('article').count(),1);
   await p.fill('#query','PotatoShip');assert.equal(await p.locator('article').count(),1);
   assert.equal(await p.locator('article > details').count(),2);
   await p.locator('summary').first().click();
   assert(await p.locator('article a').first().isVisible());
   assert.deepEqual(errors,[]);await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
