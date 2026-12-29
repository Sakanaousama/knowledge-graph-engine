import {discover} from './communities.js';
import {items} from './explorer-data.js';

function intersection(a,b){
  const rows=a.rows.filter(x=>b.rows.includes(x));
  return rows.length?{source:a,target:b,rows,weight:rows.length}:null;
}

function taxonomy(graph,scope){
  const topics=graph.topics.filter(t=>!scope.topic||scope.topic===t.label);
  for(const topic of topics){
    if(topic.label==='美食'){
      topic.children=graph.dishes.filter(n=>!scope.dish||scope.dish===n.label);
      for(const d of topic.children)d.children=graph.places.filter(p=>d.rows.includes(p.rows[0]));
    }else if(scope.region){
      topic.children=graph.places.filter(p=>topic.rows.includes(p.rows[0]));
    }else{
      const regions=new Map();
      for(const row of topic.rows){
        const label=row.region;
        if(!regions.has(label))regions.set(label,{id:topic.id+'/region:'+label,label,kind:'region',rows:[],children:[]});
        regions.get(label).rows.push(row);
      }
      topic.children=[...regions.values()].sort((a,b)=>b.rows.length-a.rows.length);
      for(const r of topic.children)r.children=graph.places.filter(p=>r.rows.includes(p.rows[0]));
    }
  }
  return topics;
}

// One active path. Preserve siblings at every open level and never clone a
// venue to represent multiple relationships. Other views use fresh graphFor data.
export class Branches {
  constructor(graph,scope,semantic){
    this.semantic=semantic;
    this.path=[];
    this.pages=[];
    if(semantic){
      this.result=discover(graph.places,items);
      this.roots=[...this.result.groups,...this.result.singles];
    }else{
      this.roots=taxonomy(graph,scope);
      if(this.roots.length===1&&scope.topic){
        this.path.push(this.roots[0]);
        if(scope.dish&&this.roots[0].children.length===1)this.path.push(this.roots[0].children[0]);
      }
    }
  }
  get levels(){return [this.roots,...this.path.map(n=>n.children)]}
  get current(){return this.path.at(-1)}
  toggle(node){
    const level=this.levels.findIndex(row=>row.includes(node));
    if(level<0||!node.children?.length)return;
    const close=this.path[level]===node;
    this.path.length=level;this.pages.length=level+1;
    if(!close)this.path.push(node);
  }
  collapse(all=false){
    this.path.length=all?0:Math.max(0,this.path.length-1);
    this.pages.length=this.path.length+1;
  }
  pageSize(level,width){
    if(width<530)return level===0?7:5;
    if(width<750)return level===0?12:9;
    return 18;
  }
  reveal(node,width){
    const depth=this.levels.findIndex(row=>row.includes(node));
    if(depth<0)return;
    this.pages[depth]=Math.floor(this.levels[depth].indexOf(node)/this.pageSize(depth,width));
  }
  frame(width){
    const levels=this.levels;
    const slices=levels.map((level,i)=>{
      const size=this.pageSize(i,width);
      if(this.path[i])this.reveal(this.path[i],width);
      const page=this.pages[i]=Math.min(this.pages[i]||0,Math.max(0,Math.ceil(level.length/size)-1));
      return level.slice(page*size,(page+1)*size);
    });
    const nodes=[...new Set(slices.flat())],links=[];
    for(const [level,group] of slices.entries())for(const n of group){
      n.branch=true;n.level=level;n.expanded=this.path.includes(n);
    }
    if(this.semantic){
      for(const e of this.result.bridges){
        if(nodes.includes(e.source)&&nodes.includes(e.target)){
          links.push({...e,rows:[...new Set(e.evidence.flatMap(p=>[p.a.rows[0],p.b.rows[0]]))],bridge:true});
        }
      }
      for(const e of this.current?.internal||[]){
        if(nodes.includes(e.a)&&nodes.includes(e.b))
          links.push({source:e.a,target:e.b,weight:e.evidence.length,rows:[...e.a.rows,...e.b.rows],similar:true});
      }
    }else{
      for(const [i,a] of slices[0].entries())for(const b of slices[0].slice(i+1)){
        const edge=intersection(a,b);
        if(edge)links.push({...edge,bridge:true});
      }
    }
    for(let depth=1;depth<slices.length;depth++){
      for(const child of slices[depth]){
        const parent=this.path[depth-1];
        links.push({source:parent,target:child,rows:child.rows,weight:child.rows.length});
        // A venue can also belong to another visible dish or topic.
        if(child.kind==='item'&&!this.semantic)for(const other of slices[depth-1]){
          if(other===parent||!other.children.includes(child))continue;
          links.push({source:other,target:child,rows:child.rows,weight:1,bridge:true});
        }
      }
    }
    const depth=this.path.length;
    const pages=Math.max(1,Math.ceil(levels[depth].length/this.pageSize(depth,width)));
    const inner=depth?slices[0]:[];
    return {nodes,links,inner,outer:nodes.filter(n=>!inner.includes(n)),branch:true,page:this.pages[depth],pages};
  }
}
