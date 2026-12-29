// Project typed item -> concept <- item paths into a weighted item graph.
// Shared source IDs and geography alone are not semantic evidence.
function features(row){
  const tags=new Map();
  for(const label of row.topics)tags.set('topic:'+label,{kind:'topic',label});
  for(const {label} of row.facets||[])tags.set('dish:'+label,{kind:'dish',label});
  return tags;
}

export function discover(places,corpus){
  const frequency=new Map();
  for(const row of corpus)for(const key of features(row).keys())
    frequency.set(key,(frequency.get(key)||0)+1);

  // Compute rarity on the whole snapshot so filtering to one city does not
  // suddenly change a concept's meaning. A ubiquitous topic contributes no edge.
  const buckets=new Map();
  for(const p of places){
    for(const [key,tag] of features(p.rows[0])){
      const count=frequency.get(key);
      if(tag.kind==='topic'&&count>corpus.length/2)continue;
      if(!buckets.has(key))buckets.set(key,{...tag,key,items:[],count});
      buckets.get(key).items.push(p);
    }
  }
  const items=[...places].sort((a,b)=>a.id.localeCompare(b.id,'en'));
  const degree=new Map(items.map(p=>[p,0])),pairs=new Map();
  for(const tag of buckets.values()){
    const rarity=1+Math.log((corpus.length+1)/(tag.count+1));
    const weight=(tag.kind==='dish'?2:1)*rarity/Math.max(1,tag.count-1);
    for(const [i,a] of tag.items.entries())for(const b of tag.items.slice(i+1)){
      const key=[a.id,b.id].sort().join('|');
      if(!pairs.has(key))pairs.set(key,{a,b,weight:0,evidence:[]});
      const edge=pairs.get(key);
      edge.weight+=weight;
      edge.evidence.push({label:tag.label,kind:tag.kind,weight,key:tag.key});
      degree.set(a,degree.get(a)+weight);
      degree.set(b,degree.get(b)+weight);
    }
  }

  // Greedily merge the communities with the largest positive increase in
  // weighted modularity. Each iteration also contracts the corresponding edges.
  const total=[...degree.values()].reduce((a,b)=>a+b,0);
  // Finer communities on large views keep a single multi-tag item from
  // absorbing unrelated neighbourhoods. Small scopes use ordinary modularity.
  const resolution=Math.min(3,Math.max(1,places.length/20));
  const blocks=new Map(items.map(p=>[p,{members:[p],strength:degree.get(p),links:new Map()}]));
  for(const {a,b,weight} of pairs.values()){
    blocks.get(a).links.set(b,weight);
    blocks.get(b).links.set(a,weight);
  }
  while(total){
    let gain=1e-10,left,right;
    for(const [a,x] of blocks)for(const [b,weight] of x.links){
      if(a.id>=b.id)continue;
      const delta=weight-resolution*x.strength*blocks.get(b).strength/total;
      if(delta>gain){gain=delta;left=a;right=b}
    }
    if(!left)break;
    const x=blocks.get(left),y=blocks.get(right);
    x.members.push(...y.members);x.strength+=y.strength;
    x.links.delete(right);
    for(const [other,weight] of y.links){
      if(other===left)continue;
      const value=weight+(x.links.get(other)||0);
      x.links.set(other,value);
      blocks.get(other).links.delete(right);
      blocks.get(other).links.set(left,value);
    }
    blocks.delete(right);
  }

  const groups=[],singles=[],membership=new Map();
  for(const {members} of blocks.values()){
    if(members.length===1){singles.push(members[0]);continue}
    const internal=[...pairs.values()].filter(e=>members.includes(e.a)&&members.includes(e.b));
    const shared=new Map();
    for(const edge of internal)for(const tag of edge.evidence){
      if(!shared.has(tag.key))shared.set(tag.key,{...tag,score:0,items:new Set()});
      const term=shared.get(tag.key);
      term.score+=tag.weight;term.items.add(edge.a);term.items.add(edge.b);
    }
    const terms=[...shared.values()].sort((a,b)=>b.score-a.score||b.items.size-a.items.size);
    const label=terms.filter(t=>t.score>=terms[0].score*.25).slice(0,2).map(t=>t.label).join(' · ');
    const group={id:'cluster:'+members.map(p=>p.id).sort().join('/'),label,kind:'cluster',
      rows:members.flatMap(p=>p.rows),children:members,terms,internal};
    for(const p of members)membership.set(p,group);
    groups.push(group);
  }
  groups.sort((a,b)=>b.rows.length-a.rows.length);
  const bridges=new Map();
  for(const e of pairs.values()){
    const a=membership.get(e.a),b=membership.get(e.b);
    if(!a||!b||a===b)continue;
    const key=[a.id,b.id].sort().join('|');
    if(!bridges.has(key))bridges.set(key,{source:a,target:b,weight:0,evidence:[]});
    const bridge=bridges.get(key);
    bridge.weight++;bridge.evidence.push(e);
  }
  return {groups,singles,bridges:[...bridges.values()],pairs:[...pairs.values()]};
}
