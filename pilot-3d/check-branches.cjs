const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const {collisions}=require('./check-navigation.cjs');
const dir=path.resolve(__dirname,'../dist/3d-explorer');
const url=pathToFileURL(path.join(dir,'index.html')).href;
const crab='かにざんまい蟹與壽司放題';

async function checkModel(){
  const {graphFor,items,src}=await import('./explorer-data.js');
  const {Branches}=await import('./branches.js');
  const {discover}=await import('./communities.js');
  const {lookupReason,lookupLinks}=await import('./lookups.js');
  const graph=graphFor({query:''});
  const {groups,singles,pairs,bridges}=discover(graph.places,items);
  assert.equal(groups.length,14);
  assert.equal(singles.length,1);
  const all=[...groups.flatMap(g=>g.children),...singles];
  assert.equal(all.length,items.length);
  assert.deepEqual(new Set(all),new Set(graph.places));
  assert.equal(groups.reduce((n,g)=>n+g.internal.length,0)+bridges.reduce((n,e)=>n+e.weight,0),pairs.length);
  for(const e of pairs)for(const t of e.evidence){
    assert.notEqual(t.label,'美食');
    for(const p of [e.a,e.b]){
      const row=p.rows[0];
      assert(t.kind==='topic'?row.topics.includes(t.label):row.facets.some(f=>f.label===t.label));
    }
  }
  // Same location, same roundup and same broad topic alone must never merge.
  const sample=['A','B','A','C'].map((label,i)=>({id:'n'+i,rows:[{
    topics:['美食'],region:'大阪',refs:['same'],facets:[{label},{label}]
  }]}));
  const mock=discover(sample,sample.flatMap(n=>n.rows));
  assert.deepEqual(mock.groups.map(n=>n.label),['A']);
  assert.equal(mock.pairs.length,1);assert.equal(mock.pairs[0].evidence.length,1);
  assert.deepEqual(mock.singles,[sample[1],sample[3]]);
  const tree=new Branches(graph,{},false);
  const food=tree.roots.find(n=>n.label==='美食');
  tree.toggle(food);
  tree.toggle(food.children.find(n=>n.label==='蟹料理'));
  const frame=tree.frame(920);
  const obj=frame.nodes.find(n=>n.label===crab);
  assert.deepEqual(frame.links.filter(e=>e.target===obj).map(e=>e.source.label).sort(),['蟹料理','海鮮','放題'].sort());
  for(const x of items){
    const reason=lookupReason(x,x.refs.map(k=>src[k].summary));
    if(x.warning||x.region==='地區待核實'||x.name===crab||x.address?.includes('待確認'))assert(reason,x.name);
    if(x.name==='ぎをん 小森')assert.equal(reason,'');
  }
  const special='A & B / #東京 + 99%?';
  for(const [,link] of lookupLinks(special))assert.equal(new URL(link).searchParams.get('q'),special);
  console.log(items.length,'items,',groups.length,'communities,',singles.length,'independent,',bridges.length,'bridges');
}

async function checkBrowser(browser,width){
  const mobile=width<500;
  const p=await browser.newPage({viewport:{width,height:900},offline:true,hasTouch:mobile,isMobile:mobile,
    reducedMotion:width===1366?'no-preference':'reduce'});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected request '+r.url())});
  if(width===320)await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  const press=async l=>{
    if(mobile)await l.tap();else await l.click();
    await p.waitForSelector('#space:not(.changing):not(.departing)');
  };
  const mode=name=>press(p.locator('[data-view="'+name+'"]'));
  const node=name=>p.locator('.node[title="'+name+'"]');
  const entry=name=>p.locator('#details .entry').filter({hasText:name}).first();
  const check=async step=>{
    const issues=await p.evaluate(collisions);
    assert.deepEqual(issues,[],width+' '+step+' '+issues.join(', '));
    assert.deepEqual(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  };
  await p.goto(url+'#home');
  await mode('expand');
  const food=node('美食');
  const root=await food.elementHandle();
  await food.press('ArrowRight');
  const before=await root.evaluate(b=>b.node.world.toArray());
  await press(p.locator('#more'));
  await press(food);
  assert.equal(await food.getAttribute('aria-expanded'),'true');
  assert.equal(await p.innerText('#zoom'),'120%');
  assert(await root.evaluate(b=>b.isConnected));
  assert.deepEqual(await root.evaluate(b=>b.node.world.toArray()),before);
  await press(p.locator('#zoom'));
  if(mobile){
    await press(p.locator('#pages button').last());
    assert.match(await p.innerText('#pages'),/2 \/ 4/);
    await press(p.locator('#pages button').first());
  }
  await press(mobile?entry('牛舌'):node('牛舌'));
  assert.equal(await node('牛舌').getAttribute('aria-expanded'),'true');
  assert.equal(await p.locator('.node[data-id^="item:"]').count(),3);
  assert.equal(p.url(),url+'#home');
  assert(await root.evaluate(b=>b.isConnected));
  await check('牛舌');
  await press(node('牛たん炭焼 利久'));
  assert.match(await p.innerText('aside'),/分店未明/);
  assert.equal(await p.locator('.lookups a').count(),3);
  await press(p.locator('.back'));
  await press(p.locator('#branchPath button').first());
  assert.equal(await p.locator('.node[data-id^="item:"]').count(),0);
  await press(food);
  assert.equal(await food.getAttribute('aria-expanded'),'false');
  await press(node('觀賞'));
  await press(entry('東京'));
  assert.equal(await p.locator('.node[data-id^="item:"]').count(),3);
  await press(p.locator('#branchPath button').last());
  await mode('clusters');
  assert.match(await p.innerText('#branchPath'),/14 個群組 · 1 個獨立項目/);
  await check('clusters');
  await press(entry('特色餐飲'));
  await check('特色餐飲');
  assert.match(await p.innerText('.why'),/觀賞 2 項/);
  assert.equal(await p.locator('.edge.similar').count(),1);
  await press(p.locator('.why summary'));
  assert.match(await p.innerText('.why'),/WILLER/);
  await press(node('WILLER 夜景餐廳巴士'));
  assert.match(await p.innerText('.why'),/西鐵美食觀光列車/);
  await press(p.locator('.why button').first());
  assert.equal(await p.innerText('aside h2'),'西鐵美食觀光列車');
  await press(p.locator('.back'));
  await press(entry('文化'));
  await check('culture');
  await p.emulateMedia({reducedMotion:'reduce'});
  await press(p.locator('[data-layout=galaxy]'));
  await check('galaxy');
  await press(p.locator('[data-layout=rings]'));
  await p.goto(url+'#topic=美食&region=東京&dish=牛舌');
  await p.waitForFunction(()=>document.querySelector('h1').textContent==='東京 · 美食 · 牛舌');
  assert.match(await p.innerText('#stats'),/^2 個項目/);
  await press(entry('牛舌'));
  assert.doesNotMatch(await p.innerText('#details'),/車站限定/);
  await mode('expand');
  assert.equal(await p.locator('.node[data-id^="item:"]').count(),2);
  if(mobile)await p.locator('.search').tap();
  await p.fill('#query','大阪');
  assert.match(await p.innerText('#details'),/未有結果/);
  await mode('clusters');
  assert.equal(await p.locator('.node').count(),0);
  await p.fill('#query','利久');
  assert.match(await p.innerText('#branchPath'),/0 個群組 · 1 個獨立項目/);
  await mode('browse');
  await p.goto(url+'#topic=美食&dish=蟹料理');
  await p.waitForFunction(()=>document.querySelector('h1').textContent==='美食 · 蟹料理');
  const q=encodeURIComponent(crab);
  for(const b of await p.locator('.node[data-id^="item:"]').all()){
    await press(b);
    assert.equal(await p.locator('.lookups a svg').count(),3);
  }
  await press(node(crab));
  assert.match(await p.innerText('aside'),/分店及地址未列明/);
  assert.match(await p.innerText('aside'),/P21/);
  assert.equal(await p.locator('a[href*="/maps/"]').count(),0);
  const links=await p.locator('.lookups a').evaluateAll(as=>as.map(a=>[a.href,a.rel,a.target]));
  assert.deepEqual(links,['https://www.google.com/search?q='+q,'https://chatgpt.com/?q='+q+'&temporary-chat=true',
    'https://claude.ai/new?q='+q].map(href=>[href,'noopener noreferrer','_blank']));
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.copied=s}}));
  await press(p.locator('.lookups button'));
  assert.equal(await p.evaluate(()=>window.copied),crab);
  await p.evaluate(()=>{navigator.clipboard.writeText=()=>Promise.reject()});
  await press(p.locator('.lookups button'));
  assert.equal(await p.evaluate(()=>getSelection().toString()),crab);
  await check('crab');
  await p.screenshot({path:path.join(dir,'lookup-'+width+'.png'),fullPage:true});
  await p.goto(url+'#topic=美食&region=京都');
  await press(entry('ぎをん 小森'));
  assert.equal(await p.locator('.lookups').count(),0);
  assert.equal(await p.locator('a[href*="/maps/"]').count(),1);
  assert.deepEqual(errors,[]);
  await p.close();
  console.log(width,'expansion, clustering, evidence, filters, lookup links, copy and fallback passed');
}

(async()=>{
  await checkModel();
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{for(const width of [1366,768,390,320])await checkBrowser(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
