// One-time projection of the local v0.6 snapshot. Exclude notes, source URLs and signatures.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {items,edges}=JSON.parse(fs.readFileSync(new URL('../dist/pilot-v0.6.0/clusters.json',import.meta.url)));
const home={nodes:[],links:[]},tokyo={nodes:[],links:[]},osaka={nodes:[],links:[]};
function node(view,id,label,kind,count){
  if(!view.nodes.some(n=>n.id===id)) view.nodes.push({id,label,kind,count});
}
function link(view,source,target,weight){
  view.links.push({source,target,weight});
}

// Match the ten hubs shown on the public v0.6 landing page.
for(const field of ['topic','region']){
  const names=x=>field==='topic'?x.topics:[x.region];
  for(const label of new Set(items.flatMap(names))){
    const count=items.filter(x=>names(x).includes(label)).length;
    if(label!=='地區待核實'&&count>=Math.max(2,items.length*.05))node(home,field+':'+label,label,field,count);
  }
}
home.nodes.sort((a,b)=>b.count-a.count);
home.nodes=home.nodes.slice(0,10);
const hubs=new Set(home.nodes.map(n=>n.id));
for(const e of edges){
  if(e.kind==='SHARES_ITEMS'&&hubs.has(e.from)&&hubs.has(e.to))link(home,e.from,e.to,e.count);
}

// Count each Tokyo item once per topic, once per shared pair.
const city=items.filter(x=>x.region==='東京');
for(const label of new Set(city.flatMap(x=>x.topics))){
  node(tokyo,'topic:'+label,label,'topic',city.filter(x=>x.topics.includes(label)).length);
}
for(const [i,a] of tokyo.nodes.entries()){
  for(const b of tokyo.nodes.slice(i+1)){
    const count=city.filter(x=>x.topics.includes(a.label)&&x.topics.includes(b.label)).length;
    if(count)link(tokyo,a.id,b.id,count);
  }
}

const places=items.filter(x=>x.region==='大阪'&&x.topics.includes('美食'));
for(const x of places){
  node(osaka,'item:'+x.name,x.name,'item',1);
  for(const f of x.facets){
    node(osaka,'dish:'+f.label,f.label,'dish',places.filter(y=>y.facets.some(t=>t.label===f.label)).length);
    link(osaka,'dish:'+f.label,'item:'+x.name,1);
  }
}
const scenes={home,tokyo,osaka};
for(const view of Object.values(scenes)){
  const ids=new Set(view.nodes.map(n=>n.id));
  assert.equal(ids.size,view.nodes.length);
  assert(view.links.every(e=>ids.has(e.source)&&ids.has(e.target)&&e.weight>0));
  console.log(view.nodes.map(n=>n.label).join(' / '),view.links.length);
}
fs.writeFileSync(new URL('graph-data.json',import.meta.url),JSON.stringify(scenes,null,2)+'\n');
