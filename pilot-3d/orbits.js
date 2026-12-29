import {forceSimulation,forceLink,forceManyBody,forceCollide,forceX,forceY,forceZ} from 'd3-force-3d';

export const colors={region:'#495faf',dish:'#088671',item:'#d47940',topic:'#178470',cluster:'#7651a8',
  文化:'#c66238',購物:'#9555aa',觀賞:'#427cd1',美食:'#078972',住宿:'#6478bb',體驗:'#b27627',交通:'#557375'};
export const tint=n=>colors[n.kind==='topic'?n.label:n.kind]||colors.topic;
export function branchRadius(n,w){
  const base=n.kind==='item'?19:n.kind==='cluster'?27:n.level?20:31;
  const r=base+(n.kind==='item'?0:Math.sqrt(n.rows.length)*3);
  return Math.round(Math.min(47,r)*(w<530?.68:w<750?.84:1));
}
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const tau=Math.PI*2;

// Put the two sets on separate ellipses, then exchange outer slots to shorten links.
export function position(graph,w,h,layout){
  const {nodes,links,inner,outer}=graph;
  const mobile=w<530,small=w<700,hasItems=outer[0]?.kind==='item';
  const guide=[];
  function place(group,rx,ry,core){
    if(!group.length)return;
    if(group.length===1&&core)rx=ry=0;
    if(rx&&layout==='rings')guide.push({rx,ry,core});
    group.forEach((n,i)=>{
      const a=(i+(group.length%2===0?.5:0))*tau/group.length-Math.PI/2;
      n.x=w/2+Math.cos(a)*rx;
      n.y=h/2+Math.sin(a)*ry;
      n.z=(core?36:0)+Math.sin(a)*18;
      const count=Math.sqrt(n.rows.length);
      const sparse=nodes.length<=10;
      const base=core?(sparse?29:24):n.kind==='item'?19:(sparse?24:14);
      let radius=base+(n.kind==='item'?0:count*(sparse?6.2:5));
      if(!small&&core&&n.kind==='region')radius=Math.max(radius,30+count*7);
      if(!inner.length&&n.kind==='topic')radius=40+count*14;
      const limit=group.length<2?70:Math.min(rx,ry)*Math.sin(Math.PI/group.length)*(small?.8:1.05);
      n.radius=Math.max(12,Math.min(radius*(mobile?.68:small?.89:1),limit,!inner.length?92:sparse?64:56));
      if(graph.branch)n.radius=branchRadius(n,w);
      n.core=core;
    });
  }
  const ringY=h/2-(mobile?57:hasItems?68:66);
  place(inner,w*(mobile?.213:.202),h*(mobile?.20:.19),true);
  if(inner.length)place(outer,w/2-(mobile?44:hasItems?Math.min(90,w*.12):70),ringY,false);
  else place(outer,w*.244,h*.285,false);
  if(graph.branch&&nodes.length===1){nodes[0].x=w/2;nodes[0].y=h/2;guide.length=0}
  if(graph.branch&&inner.length===0&&outer.length>7){
    guide.length=0;
    const split=Math.floor(outer.length*.35);
    place(outer.slice(0,split),w*.18,h*.18,true);
    place(outer.slice(split),w*.38,h*.37,false);
  }
  const score=(n,p)=>links.reduce((s,e)=>e.target===n?
    s+Math.hypot(e.source.x-p.x,e.source.y-p.y)*Math.sqrt(e.weight):s,0);
  if(inner.length){
    for(let pass=0;pass<5;pass++)for(const a of outer)for(const b of outer){
      if(score(a,b)+score(b,a)+.01>=score(a,a)+score(b,b))continue;
      for(const key of ['x','y','z'])[a[key],b[key]]=[b[key],a[key]];
    }
  }
  if(layout==='galaxy'&&nodes.length>1){
    // Run the simulation to rest once. It must not pull a manually moved node back.
    for(const n of nodes){n.anchor={x:n.x,y:n.y,z:n.z};n.vx=n.vy=n.vz=0}
    const springs=links.map(({source,target})=>({source,target}));
    forceSimulation(nodes,3).stop()
      .force('link',forceLink(springs).distance(e=>e.source.radius+e.target.radius+(mobile?56:95)).strength(.13))
      .force('repel',forceManyBody().strength(mobile?-180:-470))
      .force('collide',forceCollide(n=>n.radius+(mobile?13:22)))
      .force('x',forceX(n=>n.anchor.x).strength(.115))
      .force('y',forceY(n=>n.anchor.y).strength(.115))
      .force('z',forceZ(n=>n.anchor.z).strength(.35)).tick(145);
    for(const n of nodes)confine(n,n.x,n.y,w,h);
  }
  return guide;
}

function confine(n,x,y,w,h){
  n.x=clamp(x,n.radius+7,w-n.radius-7);
  n.y=clamp(y,n.radius+7,h-n.radius-7);
}
