const fs=require('node:fs'), assert=require('node:assert/strict');
const graph=require('./dist/pilot-v0.2.0/graph.json');
const src=Object.fromEntries(graph.nodes.filter(n=>n.kind==='signal').map(s=>[s.id.slice(-3),s]));
const items=fs.readFileSync('private/cluster-items.txt','utf8').trim().split(/\r?\n/).map(line=>{
  const [region,topic,...tail]=line.split(' ');
  const refs=tail.pop().split(',');
  return {region,topic,refs,name:tail.join(' ')};
});
const food=require('./private/cluster-food.json');
for(const {id,...f} of food){
  assert(!f.link||/^https:\/\//.test(f.link));
  items.push({...f,region:id==='143'?'京都':'東京',topic:'美食',refs:[id]});
}
for(const [id,count] of [['143',13],['245',3]])assert.equal(food.filter(f=>f.id===id).length,count);
assert.deepEqual([...new Set(items.flatMap(x=>x.refs))].sort(),Object.keys(src).sort());
const groups=new Map(),edges=[],nodes=[];
function add(id,label,kind){
  if(!groups.has(id)){groups.set(id,true);nodes.push({id,label,kind});}
}
for(const x of items){
  let r='region:'+x.region,t=r+'/'+x.topic;
  x.id=t+'/'+x.name;
  assert(!groups.has(x.id));
  if(!groups.has(t))edges.push({from:r,to:t,kind:'HAS_TOPIC'});
  add(r,x.region,'region');add(t,x.topic,'topic');add(x.id,x.name,'item');
  edges.push({from:t,to:x.id,kind:'INCLUDES'});
  for(const ref of x.refs){
    add(src[ref].id,src[ref].label,'signal');
    edges.push({from:x.id,to:src[ref].id,kind:'SUPPORTED_BY'});
  }
}
// A single topic hub connects its regional occurrences across the whole sample.
for(const topic of new Set(items.map(x=>x.topic))){
  const hub='topic:'+topic;
  add(hub,topic,'topicHub');
  const members=items.filter(x=>x.topic===topic);
  for(const r of new Set(members.map(x=>x.region))){
    const from='region:'+r;
    edges.push({from,to:hub,kind:'SHARES_ITEMS',count:members.filter(x=>x.region===r).length});
    edges.push({from:hub,to:from+'/'+topic,kind:'REGIONAL_TOPIC'});
  }
}
const out='dist/pilot-v0.4.0';
fs.mkdirSync(out,{recursive:true});
const payload={items,src,nodes,edges};
fs.writeFileSync(out+'/clusters.json',JSON.stringify(payload,null,2));
const template=fs.readFileSync('clusters.template.html','utf8');
fs.writeFileSync(out+'/index.html',template.replace('/*DATA*/',()=>JSON.stringify({items,src}).replaceAll('<','\\u003c')));
fs.copyFileSync('AUTOMATION_PLAN.md',out+'/AUTOMATION_PLAN.md');
console.log(items.length,'items',nodes.length,'nodes',edges.length,'edges');
