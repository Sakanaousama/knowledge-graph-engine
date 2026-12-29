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
// Keep the original primary topic and item identity. Only allow a second
// membership when a passage about this particular item supports it.
const topicRules=[
  ['文化','觀賞',/睇展覽同建築/, '展覽同建築都係參觀重點'],
  ['觀賞','文化',/昭和懷舊感|江戶街景|飛瀧神社御神體/, '街景或地標承載地方歷史同文化'],
  ['美食','文化',/1931年（昭和六年）開業/, '昭和時期開業嘅燒鳥老店'],
  ['美食','觀賞',/邊食和風晚餐邊睇東京夜景|邊睇風景邊食/, '沿途觀景亦係用餐體驗一部分'],
  ['文化','購物',/掃玩具/, '參觀玩具品牌總部同附近購物路線'],
  ['文化','體驗',/重疊蓋印/, '寺院參觀同集印活動'],
  ['住宿','觀賞',/正望富士山同河口湖/, '住宿本身提供觀景位置'],
  ['住宿','體驗',/房浸溫泉/, '住宿期間可以體驗天然溫泉'],
  ['體驗','美食',/葡萄任摘任食/, '採摘同品嚐水果'],
  ['購物','美食',/三色草莓|明太子豉油/, '以購買當地食品為主題'],
  ['體驗','購物',/產品同新作多過秋葉原/, '主題樂園內嘅動漫商品'],
  ['體驗','交通',/JR吾妻線|高千穗鐵道/, '由鐵道路線改建成體驗項目'],
  ['觀賞','交通',/都市型纜車/, '搭纜車觀賞夜景'],
  // Compilations require a specific item name and a matching excerpt.
  ['美食','文化',/月島（文字燒老街、佃島）/, '月島文字燒老街嘅飲食文化', /月島文字燒/],
  ['購物','文化',/神保町（世界最大古書街、咖哩激戰區）/, '古書街同二手書文化', /神保町古書/]
];
for(const x of items){
  x.topics=[x.topic];
  x.connections=[];
  for(const [primary,secondary,pattern,reason,scope] of topicRules){
    if(primary!==x.topic||x.topics.includes(secondary)||scope&&!scope.test(x.name))continue;
    for(const ref of x.refs){
      if(!scope&&items.some(y=>y!==x&&y.refs.includes(ref)))continue;
      const s=src[ref],quote=scope?s.note.match(pattern)?.[0]:s.summary;
      if(!quote||!pattern.test(quote)||!s.note.includes(quote))continue;
      x.topics.push(secondary);
      x.connections.push({topic:secondary,reason,quote,ref});
      break;
    }
  }
}
function add(id,label,kind){
  if(!groups.has(id)){groups.set(id,true);nodes.push({id,label,kind});}
}
for(const x of items){
  const r='region:'+x.region;
  x.id=r+'/'+x.topic+'/'+x.name;
  assert(!groups.has(x.id));
  add(r,x.region,'region');add(x.id,x.name,'item');
  for(const label of x.topics){
    const t=r+'/'+label;
    if(!groups.has(t))edges.push({from:r,to:t,kind:'HAS_TOPIC'});
    add(t,label,'topic');
    edges.push({from:t,to:x.id,kind:'INCLUDES',primary:label===x.topic,
      evidence:x.connections.find(c=>c.topic===label)});
  }
  for(const ref of x.refs){
    add(src[ref].id,src[ref].label,'signal');
    edges.push({from:x.id,to:src[ref].id,kind:'SUPPORTED_BY'});
  }
}
// A single topic hub connects its regional occurrences across the whole sample.
for(const topic of new Set(items.flatMap(x=>x.topics))){
  const hub='topic:'+topic;
  add(hub,topic,'topicHub');
  const members=items.filter(x=>x.topics.includes(topic));
  for(const r of new Set(members.map(x=>x.region))){
    const from='region:'+r;
    edges.push({from,to:hub,kind:'SHARES_ITEMS',count:members.filter(x=>x.region===r).length});
    edges.push({from:hub,to:from+'/'+topic,kind:'REGIONAL_TOPIC'});
  }
}
// Only use a summary across a whole signal when it describes one item.
const rules={
  '拉麵':/拉麵|ラーメン/,'文字燒':/文字燒/,'餃子':/餃子/,'牛舌':/牛舌/,
  '燒肉':/燒肉|焼肉/,'牛扒':/牛扒|牛排/,'燒鳥':/燒鳥/,'蟹料理':/蟹/,
  '海鮮':/魚定食|吞拿魚|海鮮|壽司/,'甜品・咖啡':/咖啡|甜品|班戟|雪糕|芭菲/,
  '京料理':/京料理/,'丼飯':/丼/,'放題':/放題|任食/,'特色餐飲':/列車|巴士|餐飲體驗/,
  '三文治':/三文治/,'壽喜燒':/壽喜燒/
};
for(const x of items.filter(x=>x.topics.includes('美食'))){
  const sid=src[x.refs[0]].id;
  const single=items.filter(i=>i.refs.includes(x.refs[0])).length===1;
  const fields=[['項目',x.name],['摘要菜式',x.dish],['外部資料',x.extra]];
  if(x.topic!=='美食'){
    fields.push(['跨主題',x.connections.find(c=>c.topic==='美食').quote]);
  }
  if(single){
    fields.push(['摘要',src[x.refs[0]].summary]);
    if(sid==='signal-004')fields.push(['原片摘要',src['004'].note.split('\n').find(s=>s.startsWith('原片介紹'))]);
    for(const e of graph.edges.filter(e=>e.semantic&&e.signalId===sid&&['SERVES','OFFERS'].includes(e.kind)))
      fields.push([e.kind,e.object]);
  }
  x.facets=[];
  for(const [label,pattern] of Object.entries({...rules,'水果':/葡萄|草莓/,'調味料':/明太子豉油/})){
    const evidence=fields.filter(([,v])=>v&&pattern.test(v));
    if(!evidence.length)continue;
    x.facets.push({label,evidence});
    add('dish:'+label,label,'foodCluster');
    edges.push({from:x.id,to:'dish:'+label,kind:'FEATURES',evidence});
  }
  assert(x.facets.length,x.name);
}
const out='dist/pilot-v0.6.0';
fs.mkdirSync(out,{recursive:true});
const payload={items,src,nodes,edges};
fs.writeFileSync(out+'/clusters.json',JSON.stringify(payload,null,2));
const template=fs.readFileSync('clusters.template.html','utf8')
  .replace('/*REGION_STYLE*/',()=>fs.readFileSync('region-graph.css','utf8'))
  .replace('/*REGION_GRAPH*/',()=>fs.readFileSync('region-graph.js','utf8'))
  .replace('/*FOOD_GRAPH*/',()=>fs.readFileSync('food-graph.js','utf8'));
for(const [filename,region] of [['index',''],['tokyo','東京']]){
  const page=template.replace('/*START_REGION*/',JSON.stringify(region))
    .replace('/*DATA*/',()=>JSON.stringify({items,src}).replaceAll('<','\\u003c'));
  fs.writeFileSync(out+'/'+filename+'.html',page);
}
fs.copyFileSync('AUTOMATION_PLAN.md',out+'/AUTOMATION_PLAN.md');
console.log(items.length,'items',nodes.length,'nodes',edges.length,'edges');
