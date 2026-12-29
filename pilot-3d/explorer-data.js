import snapshot from './public-data.json' with {type:'json'};
const {items,src}=snapshot;
export {src,items};

const keys={
  region:x=>[x.region],
  topic:x=>x.topics,
  dish:x=>(x.facets||[]).map(f=>f.label),
  item:x=>[x.name]
};
// A summary for a roundup might mention other venues. Only index a source's
// full text if the source belongs to this single item.
const uses=new Map();
for(const x of items)for(const id of x.refs)uses.set(id,(uses.get(id)||0)+1);
const fields=x=>[x.region,x.name,...x.topics,...keys.dish(x),x.dish,x.extra,x.address,...x.refs,
  ...x.refs.filter(id=>uses.get(id)===1).map(id=>src[id].summary)];
const index=new Map(items.map(x=>[x,fields(x).join(' ').normalize('NFKC').toLowerCase()]));

function group(rows,kind){
  const groups=new Map();
  for(const x of rows){
    for(const label of new Set(keys[kind](x))){
      const id=kind+':'+(kind==='item'?items.indexOf(x):label);
      if(!groups.has(id))groups.set(id,{id,label,kind,rows:[]});
      groups.get(id).rows.push(x);
    }
  }
  return [...groups.values()].sort((a,b)=>b.rows.length-a.rows.length);
}
function join(a,b){
  const rows=a.rows.filter(x=>b.rows.includes(x));
  return rows.length?{source:a,target:b,weight:rows.length,rows}:null;
}

export function graphFor({topic,region,dish,query}){
  const q=query.trim().normalize('NFKC').toLowerCase();
  const rows=items.filter(x=>(!topic||x.topics.includes(topic))&&(!region||region===x.region)
    &&(!dish||keys.dish(x).includes(dish))&&(!q||index.get(x).includes(q)));
  const regions=group(rows,'region'),topics=group(rows,'topic'),dishes=group(rows,'dish'),places=group(rows,'item');
  let inner,outer,related=false;
  if(topic==='美食'&&!region&&!dish){
    inner=regions;outer=dishes;
  }else if(topic||q){
    inner=region?(topic==='美食'?dishes:topics):regions;
    outer=places;
  }else if(region){
    inner=[];outer=topics;related=true;
    if(topics.length===1){inner=topics;outer=places;related=false}
  }else{
    const top=[...regions,...topics].filter(n=>n.label!=='地區待核實'&&n.rows.length>=Math.max(2,rows.length*.05))
      .sort((a,b)=>b.rows.length-a.rows.length).slice(0,10);
    inner=top.filter(n=>n.kind==='region');
    outer=top.filter(n=>n.kind==='topic');
    related=true;
  }
  // Arrange the outer ring near its connected hubs. No links are inferred from the order.
  const firstHub=n=>inner.findIndex(h=>h.rows.some(x=>n.rows.includes(x)));
  outer.sort((a,b)=>firstHub(a)-firstHub(b));
  const nodes=[...inner,...outer];
  const links=related&&region
    ?nodes.flatMap((a,i)=>nodes.slice(i+1).map(b=>join(a,b))).filter(Boolean)
    :inner.flatMap(a=>outer.map(b=>join(a,b))).filter(Boolean);
  return {nodes,links,rows,inner,outer,related,regions,topics,dishes,places};
}

export function pageOf(graph,width,page){
  const {inner,outer,links}=graph;
  const size=width<380?5:width<530?7:width<700?12:18;
  const pages=Math.max(1,Math.ceil(outer.length/size));
  page=Math.max(0,Math.min(page,pages-1));
  const rim=outer.slice(page*size,(page+1)*size);
  const hubs=inner.filter(h=>pages===1||links.some(e=>e.source===h&&rim.includes(e.target)));
  const nodes=[...hubs,...rim];
  return {page,pages,nodes,inner:hubs,outer:rim,
    links:links.filter(e=>nodes.includes(e.source)&&nodes.includes(e.target))};
}
