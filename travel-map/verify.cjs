// Exercise the offline map using the supplied local collection, without sharing its contents.
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {createRequire} = require("node:module");
const {chromium} = (() => {
  try { return require("playwright"); }
  catch { return createRequire(process.execPath)("playwright"); }
})();

async function verify(browser, root) {
  const read = file => JSON.parse(readFileSync(path.join(root, file), "utf8"));
  const rows = read("overview.json").rows.filter(row => row.group);
  const graph = read("engine/graph.json");
  const page = await browser.newPage({viewport:{width:1440,height:900},offline:true});
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("request", request => { if (/^https?:/.test(request.url())) errors.push("Unexpected request"); });
  const open = name => page.goto(pathToFileURL(path.join(root, "engine", name)).href);
  const count = () => page.locator(".record").count();
  page.setDefaultTimeout(6000);
  await open("index.html");
  await page.waitForSelector(".wire");
  assert.equal(await count(), rows.length);
  const {group, topic, num} = rows[0];
  await page.getByRole("button", {name:group+"，"}).first().click();
  assert.equal(await count(), rows.filter(r => r.group === group).length);
  await page.getByRole("button", {name:topic+"，"}).first().click();
  assert.equal(await count(), rows.filter(r => r.group === group && r.topic === topic).length);
  await page.locator(".read").first().click();
  await page.click("dialog [data-save]");
  if (await page.locator(".related").count()) {
    await page.locator(".related").first().click();
    await page.click("#back");
  }
  await page.click("#close");
  await page.click("#favonly");
  assert.equal(await count(), 1);
  await page.click("#clear");
  await page.selectOption("#status", {label:"待核實"});
  assert.equal(await count(), rows.filter(r => r.flag === "待核實").length);
  await page.click("#clear");
  await page.fill("#query", "#" + String(num).padStart(3, "0"));
  assert.equal(await count(), 1);
  await page.click(".read");
  await page.click("details summary");
  assert.equal(await page.locator("pre").textContent(), graph.nodes.find(n => n.id === rows[0].id).note);
  await page.keyboard.press("Escape");
  await page.click("#clear");
  await page.locator("[data-pair]").first().dispatchEvent("click");
  assert.ok(await count() > 0);
  await page.click("#clear");
  await page.click("#about");
  await page.click("#close");
  for (const width of [1440,1280,1024,880,768,414,375,320]) {
    await page.setViewportSize({width,height:width>900?760:844});
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 1), "Overflow at "+width);
    if (width > 880) {
      const box = await page.locator("[data-g]").last().boundingBox();
      assert.ok(box.y + box.height < page.viewportSize().height);
    }
  }
  await page.setViewportSize({width:1440,height:900});
  await open("graph.html");
  await page.waitForSelector(".node.current");
  const term = graph.edges.find(e => e.kind === "contains");
  await page.fill("#search",term.target);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".detail");
  assert.deepEqual(errors, []);
  console.log("Offline travel map checks passed for", rows.length, "signals");
}

(async () => {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try { await verify(browser, path.resolve(process.argv[2])); }
  finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
