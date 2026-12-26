// Optional end-to-end check with Playwright and a local Chrome installation.
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {pathToFileURL} = require("node:url");
const path = require("node:path");
const {createRequire} = require("node:module");
const localOrBundled = () => {
  try { return require("playwright"); }
  catch { return createRequire(process.execPath)("playwright"); }
};
const {chromium} = localOrBundled();

async function check(browser) {
  const page = await browser.newPage({viewport:{width:1280,height:800},offline:true});
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("request", request => {
    if (/^https?:/.test(request.url())) failures.push(request.url());
  });
  page.setDefaultTimeout(5000);
  if (process.argv[2]) {
    await page.goto(pathToFileURL(path.resolve(process.argv[2])).href);
    assert.equal(await page.locator(".node.current").getAttribute("data-node"),"signal-001");
    if (process.argv.includes("--conflict")) {
      assert.match(await page.locator(".review").textContent(),/signal-001.*Conflict.*0\.98/s);
    }
    await page.fill("#search","星空");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator(".detail").count(),2);
    await page.click("[data-mode=network]");
    assert.equal(await page.locator("#nodes .signal").count(),3);
    await page.click("[data-mode=sessions]");
    for (const [id, title] of [["001","Rooftop stargazing"],["002","Night landscape workshop"]]) {
      await page.selectOption("#session-select","session:signal-"+id+":1");
      assert.ok((await page.locator("#ranking button").first().textContent()).includes(title));
    }
    await page.locator("#ranking summary").first().click();
    assert.match(await page.locator("#ranking details").first().textContent(),/Distinctiveness/);
    assert.deepEqual(failures,[]);
    console.log("Offline example checks passed, including alias search and both rankings");
    return;
  }
  await page.goto(pathToFileURL(path.join(__dirname,"graph.html")).href);
  const sample = JSON.parse(readFileSync(path.join(__dirname,"graph.json"),"utf8"));
  const index = require("./web/engine.js").createEngine(sample);
  const bridge = index.related("signal-001")[0].shared[0].edge.target;
  const aliasTerm = index.terms("signal-001")[1];
  const shared = index.related("signal-003")[0].shared[0].edge.target;
  const first = selector => page.locator(selector).first();
  const click = selector => first(selector).click();
  const count = selector => page.locator(selector).count();
  const selected = () => page.evaluate(()=>state.selection);
  const includes = async (selector,text) => {
    assert.ok((await first(selector).textContent()).includes(text),selector+" lacks "+text);
  };
  assert.equal(await selected(),"signal-001");
  await click(".node[data-node='"+bridge+"']");
  assert.equal(await selected(),bridge);
  assert.equal(await count(".detail"),2);
  await click("[data-action=back]");
  await click("[data-action=note]");
  await includes("#modal","一句總結");
  await click("#modal [data-action=close]");
  await click(".expand");
  await page.keyboard.press("ArrowRight");
  await includes("#modal .counter","2 / 5");
  await page.keyboard.press("Escape");
  await click("[data-action=previous-photo]");
  await includes("aside .counter","1 / 5");
  await click("[data-tab=concepts]");
  assert.equal(await count("#terms button"),100);
  await page.fill("#filter-terms",aliasTerm.aliases.at(-1));
  await click("#terms button");
  assert.equal(await selected(),aliasTerm.target);
  await page.keyboard.press("/");
  await page.fill("#search",index.get(shared).aliases[0]);
  await page.keyboard.press("Enter");
  assert.equal(await selected(),shared);
  assert.equal(await count(".detail"),2);

  await click("[data-mode=network]");
  assert.equal(await count("#nodes .signal"),10);
  await click('.node[data-node="signal-005"]');
  await click("[data-action=focus]");
  assert.equal(await selected(),"signal-005");
  await click("[data-tab=sessions]");
  await click('aside [data-node="session:signal-005:3"]');
  await includes("#ranking button",index.get("signal-005").label);
  await page.selectOption("#session-select","session:signal-004:1");
  await includes("#ranking button",index.get("signal-004").label);
  await click("#ranking summary");
  await includes("#ranking details","Distinctiveness");
  await page.fill("#add-term",index.get(shared).label);
  await click('[data-interest="'+shared+'"]');
  assert.equal(await count("#ranking button"),4);
  await first('[data-weight="'+shared+'"]').press("Home");
  assert.equal(await count("#ranking button"),2);
  await click('[data-remove="'+shared+'"]');
  assert.equal(await count("[data-weight]"),3);
  await click("aside details summary");
  await page.selectOption("#context","category:photography");
  await click("[data-action=revert]");
  assert.equal(await count("[data-weight]"),3);

  await click("[data-mode=focus]");
  await click("[data-action=filters]");
  await click("#weights");
  assert.equal(await count(".edge-text"),0);
  await click("#weights");
  await click("[data-action=filters]");
  await click("[data-action=plus]");
  await includes("#zoom","122%");
  await click("#zoom");
  const pos = await first(".node.current").boundingBox();
  await page.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);
  await page.mouse.down();
  await page.mouse.move(pos.x+150,pos.y+70,{steps:10});
  await page.mouse.up();
  const end = await first(".node.current").boundingBox();
  assert.ok(end.x>pos.x+50,"Node did not follow drag");
  await click("[data-action=reset]");

  const download = page.waitForEvent("download");
  await click("[data-action=export]");
  const saved = await download;
  const read = file => JSON.parse(readFileSync(file,"utf8"));
  assert.deepEqual(read(await saved.path()),read(path.join(__dirname,"graph.json")));
  const decoded = await page.evaluate(async()=>{
    let photos=0;
    for(const s of signals) for(const file of s.images) {
      const image=new Image();
      image.src=media[file.path];
      await image.decode();
      if(image.naturalWidth>0) photos++;
    }
    for(const s of engine.sessions) {
      startSession(s.id);
      if(!document.querySelector("#ranking button")) throw new Error(s.id);
    }
    return {photos,sessions:engine.sessions.length,signals:signals.length};
  });
  assert.deepEqual(decoded,{photos:50,sessions:30,signals:10});
  for(const width of [320,390,768,820,1024,1280,1440]) {
    await page.setViewportSize({width,height:width<800?844:790});
    const errors = await page.evaluate(()=>{
      const errors=[];
      for (const s of signals) {
        selectNode(s.id);
        if(document.body.scrollWidth>innerWidth+2||panel.scrollWidth>panel.clientWidth+2)
          errors.push(s.id+" overflow");
        const boxes=selector=>[...document.querySelectorAll(selector)].map(el=>el.getBoundingClientRect());
        const nodes=boxes(".node"), labels=boxes(".node .label:not([hidden])");
        const collide=(a,b)=>a.left<b.right-2&&a.right>b.left+2&&a.top<b.bottom-2&&a.bottom>b.top+2;
        for (const [i,a] of labels.entries()) {
          if(nodes.concat(labels.slice(i+1)).some(b=>collide(a,b))) errors.push(s.id+" overlap");
        }
      }
      return errors;
    });
    assert.deepEqual(errors,[],`Layout errors at ${width}px`);
  }
  assert.deepEqual(failures,[]);
  console.log("Offline browser checks passed",decoded);
}

(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {await check(browser);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
