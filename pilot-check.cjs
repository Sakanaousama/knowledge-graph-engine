const assert=require("node:assert/strict");
const {createEngine}=require("./web/engine.js");
const graph=require("./dist/pilot-v0.2.0/graph.json");
const engine=createEngine(graph);
assert.equal(engine.signals.length,50);
assert.equal(new Set(graph.pilot.draw).size,50);
for(const e of graph.edges){
  assert(engine.get(e.source)&&engine.get(e.target));
  if(e.semantic){
    assert(engine.get(e.signalId).note.includes(e.evidence[0]));
    for(const id of [e.source,e.target])assert(engine.bindings(id).some(x=>x.source===e.signalId));
  }
}
for(const c of engine.concepts)assert(engine.bindings(c.id).length);
for(const session of engine.sessions){
  const p=engine.preset(session.id);
  const ranks=engine.rank(p);
  assert(ranks.length&&ranks.every(r=>Number.isFinite(r.score)));
}
const {chromium}=require("node:module").createRequire(process.execPath)("playwright");
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try{
    const page=await browser.newPage({offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(require("node:url").pathToFileURL(require("node:path").resolve("dist/pilot-v0.2.0/graph.html")).href);
    for(const width of [1366,390]){
      await page.setViewportSize({width,height:820});
      await page.click("#explore");
      for(const tab of ["Evidence","Regions","Quality","Concepts","Relations"]){
        await page.click('[data-view="'+tab+'"]');
        assert(await page.locator('#kgList section').count()>0);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
      await page.fill("#kgQuery","PotatoShip");
      assert.equal(await page.locator("#kgList section").count(),4);
      await page.locator(".kgJump").first().click();
      for(const mode of ["network","sessions","focus"])await page.click('[data-mode="'+mode+'"]');
    }
    await page.click('[data-mode="sessions"]');
    await page.selectOption("#session-select","session:signal-077:1");
    await page.click("#kgDiscovery summary");
    const add=page.locator("#kgDiscovery button").first();
    const id=await add.getAttribute("data-interest");
    await add.click();
    assert(await page.evaluate(id=>state.session.interests.has(id),id));
    assert.deepEqual(errors,[]);
    console.log("Graph integrity, session scoring and offline browser checks passed");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
