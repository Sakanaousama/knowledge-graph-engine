const assert=require('node:assert/strict');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const data=require('./dist/pilot-v0.6.0/clusters.json');
const ids=new Set(data.nodes.map(n=>n.id));
for(const e of data.edges)assert(ids.has(e.from)&&ids.has(e.to));
const tokyo=data.items.filter(x=>x.region==='東京');
assert.equal(tokyo.length,15);
assert.equal(tokyo.filter(x=>x.topics.length>1).length,7);
assert.equal(new Set(data.items.map(x=>x.id)).size,65);
for(const x of data.items){
  for(const c of x.connections)assert(data.src[c.ref].note.includes(c.quote));
  for(const topic of x.topics)assert(data.edges.some(e=>e.kind==='INCLUDES'&&e.to===x.id&&e.from==='region:'+x.region+'/'+topic));
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [320,390,768,1366]){
   const p=await browser.newPage({offline:true,viewport:{width,height:820}});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(4000);
   await p.goto(require('node:url').pathToFileURL(require('node:path').resolve('dist/pilot-v0.6.0/index.html')).href);
   const click=s=>p.locator('#map button').filter({hasText:s}).first().click();
   const overflow=()=>p.evaluate(()=>[...document.querySelectorAll('#map button')].filter(b=>b.scrollHeight>b.clientHeight+1||b.scrollWidth>b.clientWidth+1).map(b=>b.textContent));
   assert.deepEqual(await overflow(),[]);
   const nodes=await p.locator('#map button').evaluateAll(bs=>bs.map(b=>({name:b.firstChild.textContent,x:b.offsetLeft+b.offsetWidth/2,y:b.offsetTop+b.offsetHeight/2,r:b.offsetWidth/2})));
   assert.equal(nodes[0].name,'美食');
   for(const a of nodes)for(const b of nodes)if(a!==b)assert(Math.hypot(a.x-b.x,a.y-b.y)>=a.r+b.r);
   assert(await p.locator('#map line').count()>0);
   await click('文化');
   assert.equal(await p.locator('article').count(),data.items.filter(x=>x.topics.includes('文化')).length);
   await p.locator('#choices button').filter({hasText:'東京'}).click();
   assert.equal(await p.locator('aside section > details').count(),7);
   await p.locator('.lens[aria-label*="文化 × 觀賞"]').click();
   assert.equal(await p.locator('aside section > details').count(),2);
   assert.match(await p.locator('aside').innerText(),/淺草雷門/);
   await p.locator('aside section > details > summary').first().click();
   await p.locator('blockquote').waitFor();
   assert.match(await p.locator('blockquote').innerText(),/展覽同建築/);
   await p.locator('.lens[aria-label*="美食 × 文化"]').click();
   assert.equal(await p.locator('aside section > details').count(),2);
   assert.match(await p.locator('aside').innerText(),/文字燒/);
   await p.click('nav button');
   await click('東京');assert.deepEqual(await overflow(),[]);await click('美食');
   const itemNodes=p.locator('.plot [data-kind=item]');
   const foodNames=tokyo.filter(x=>x.topic==='美食').map(x=>x.name);
   assert.deepEqual((await itemNodes.allTextContents()).sort(),foodNames.sort());
   assert.deepEqual(await overflow(),[]);
   assert(await p.locator('.plot path').count()>=10);
   await click('牛舌');
   assert.equal(await itemNodes.count(),2);
   await click('利久');
   assert.match(await p.locator('aside').innerText(),/鹽味牛舌/);
   await p.click('nav button');await click('美食');
   assert.deepEqual(await overflow(),[]);
   await click('文字燒');assert.equal(await itemNodes.count(),1);
   await p.click('nav button');await click('美食');await click('東京');
   assert.deepEqual((await itemNodes.allTextContents()).sort(),foodNames.sort());
   await p.click('nav button');await click('美食');await click('拉麵');await click('大阪');
   assert.equal(await itemNodes.count(),2);
   await p.click('nav button');await click('京都');await click('美食');
   assert.equal(await itemNodes.count(),13);assert.deepEqual(await overflow(),[]);
   await p.fill('#query','親子丼');assert.equal(await p.locator('article').count(),1);
   await p.click('nav button');await p.fill('#query','PotatoShip');assert.equal(await p.locator('article').count(),1);
   assert.equal(await p.locator('article > details').count(),2);
   await p.locator('summary').first().click();
   assert(await p.locator('article a').first().isVisible());
   for(const r of new Set(data.items.map(x=>x.region))){
     const problems=await p.evaluate(r=>{
       go(r);
       const orbs=[...document.querySelectorAll('.orb')].map(b=>({
         name:b.dataset.topic,x:b.offsetLeft,y:b.offsetTop,r:b.offsetWidth/2
       }));
       const failures=[];
       const local=items.filter(x=>x.region===r);
       for(const [i,a] of orbs.entries())for(const b of orbs.slice(i+1)){
         const common=local.filter(x=>x.topics.includes(a.name)&&x.topics.includes(b.name));
         const distance=Math.hypot(a.x-b.x,a.y-b.y);
         if((distance<a.r+b.r)!==!!common.length)failures.push([a.name,b.name,'false overlap or separation']);
         for(const c of orbs.slice(i+1)){
           if(c===b||!common.length||common.some(x=>x.topics.includes(c.name)))continue;
           const d=(a.r*a.r-b.r*b.r+distance*distance)/(2*distance);
           const h=Math.sqrt(a.r*a.r-d*d),dx=(b.x-a.x)/distance,dy=(b.y-a.y)/distance;
           for(const sign of [-1,1])if(Math.hypot(a.x+d*dx-sign*h*dy-c.x,a.y+d*dy+sign*h*dx-c.y)<c.r-1)
             failures.push([a.name,b.name,c.name,'false triple overlap']);
         }
       }
       const badges=[...document.querySelectorAll('.lens')];
       for(const b of badges){
         const parents=orbs.filter(n=>Math.hypot(b.offsetLeft-n.x,b.offsetTop-n.y)<n.r);
         if(parents.length!==2)failures.push(['misplaced badge',b.title]);
       }
       return failures;
     },r);
     assert.deepEqual(problems,[],width+' '+r+' '+JSON.stringify(problems));
   }
   await p.goto(require('node:url').pathToFileURL(require('node:path').resolve('dist/pilot-v0.6.0/tokyo.html')).href);
   assert.match(await p.locator('aside h2').innerText(),/文化 × 觀賞/);
   if(width===1366)await p.screenshot({path:'dist/pilot-v0.6.0/tokyo.png',fullPage:true});
   console.log('Passed',width);
   assert.deepEqual(errors,[]);await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
