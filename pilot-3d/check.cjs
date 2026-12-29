const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('node:module').createRequire(process.execPath)('playwright');
const data=require('./graph-data.json');
(async()=>{
 const dir=path.resolve(__dirname,'../dist/3d-step-1');
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  for(const width of [1280,390,320]){
    const page=await browser.newPage({viewport:{width,height:875},offline:true});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(/^http/.test(r.url()))errors.push(r.url())});
    if(width===320)await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await page.goto(pathToFileURL(path.join(dir,'index.html')).href);
    page.setDefaultTimeout(3500);
    for(const key of ['tokyo','home','osaka']){
      await page.click('[data-scene="'+key+'"]');
      const graph=data[key];
      assert.deepEqual(errors,[]);
      const status=await page.innerText('#status');
      const rendering=await page.innerText('#mode');
      console.log(width,key,status,rendering);
      assert.equal(status,graph.nodes.length+' 個節點　·　'+graph.links.length+' 條連線');
      assert.equal(await page.locator('#pairs li').count(),graph.links.length);
      assert.equal(await page.locator('button[aria-pressed=true]').count(),1);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(width===320)assert.equal(await page.locator('#stage circle').count(),graph.nodes.length+(key==='tokyo'?4:0));
      else assert.match(rendering,/WebGL 2　/);
      await page.mouse.move(0,0);
      if(width===1280||key==='tokyo')await page.screenshot({path:path.join(dir,key+'-'+width+'.png')});
    }
    await page.locator('.tutorial summary').first().click();
    assert.match(await page.innerText('#program'),/THREE.SphereGeometry/);
    assert.deepEqual(errors,[]);
    await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
