import {forceSimulation,forceLink,forceManyBody,forceCollide,forceX,forceY,forceZ} from 'd3-force-3d';

export const colors={region:'#495faf',dish:'#088671',item:'#d47940',topic:'#178470',
  文化:'#c66238',購物:'#9555aa',觀賞:'#427cd1',美食:'#078972',住宿:'#6478bb',體驗:'#b27627',交通:'#557375'};
export const tint=n=>colors[n.kind==='topic'?n.label:n.kind]||colors.topic;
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
    if(rx&&layout==='rings')guide.push({rx,ry});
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
      n.core=core;
    });
  }
  const ringY=h/2-(mobile?57:hasItems?68:66);
  place(inner,w*(mobile?.213:.202),h*(mobile?.20:.19),true);
  if(inner.length)place(outer,w/2-(mobile?44:hasItems?Math.min(90,w*.12):70),ringY,false);
  else place(outer,w*.244,h*.285,false);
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
  // Separated depths may still overlap on screen, especially on narrow phones.
  for(let pass=0;pass<18;pass++){
    let settled=true;
    for(let i=0;i<nodes.length;i++)for(const b of nodes.slice(i+1)){
      const a=nodes[i],dx=b.x-a.x,dy=b.y-a.y;
      const d=Math.hypot(dx,dy);
      const gap=Math.max(19,a.radius)+Math.max(19,b.radius)+6-d;
      if(gap<=.01)continue;
      const sx=d?dx*gap/(2*d):gap/2,sy=d?dy*gap/(2*d):0;
      confine(a,a.x-sx,a.y-sy,w,h);confine(b,b.x+sx,b.y+sy,w,h);
      settled=false;
    }
    if(settled)break;
  }
  return guide;
}

export function confine(n,x,y,w,h){
  n.x=clamp(x,n.radius+7,w-n.radius-7);
  n.y=clamp(y,n.radius+7,h-n.radius-7);
}

// A label may sit inside a large sphere or next to it. Reserve the other
// spheres first, then score candidate positions against already placed text.
export function captions(nodes,w,h){
  const occupied=nodes.map(n=>({x:n.x,y:n.y,w:2*n.radius+4,h:2*n.radius+4}));
  const overlap=(a,b)=>Math.max(0,Math.min((a.w+b.w)/2-Math.abs(a.x-b.x),a.w,b.w))*
    Math.max(0,Math.min((a.h+b.h)/2-Math.abs(a.y-b.y),a.h,b.h));
  for(const n of nodes){
    if(n.metrics)continue;
    const inside=n.kind!=='item'&&((n.radius>=23&&n.label.length<=2&&(n.core||n.kind==='topic'))||
      (n.radius>=31&&n.label.length<=3)||(n.radius>=36&&n.label.length<=5));
    n.text.classList.toggle('inside',inside);
    if(inside&&n.label.length>3)n.text.style.fontSize=Math.min(15,Math.floor(n.radius*1.76/n.label.length))+'px';
    n.metrics={inside,width:n.text.offsetWidth,height:n.text.offsetHeight,bw:n.button.offsetWidth,bh:n.button.offsetHeight};
  }
  for(const n of nodes.slice().reverse()){
    const {text}=n;
    const {inside,width,height,bw,bh}=n.metrics;
    if(inside)continue;
    const rx=width/2+n.radius+6,ry=height/2+n.radius+6;
    const sign=n.y<h*.37?-1:1,side=n.x<w/2?-1:1;
    const spots=[[0,sign*ry],[0,-sign*ry],[side*rx,0],[-side*rx,0],
      [side*rx*.8,sign*ry*.84],[-side*rx*.8,sign*ry*.84],[side*rx*.8,-sign*ry*.84],[-side*rx*.8,-sign*ry*.84]];
    let best=Infinity,box;
    for(const [dx,dy] of spots){
      const b={x:clamp(n.x+dx,width/2+5,w-width/2-5),y:clamp(n.y+dy,height/2+4,h-height/2-4),w:width+6,h:height+6};
      const cost=occupied.reduce((s,o)=>s+overlap(b,o),0)+Math.abs(dx)*.001;
      if(cost<best){best=cost;box=b}
      if(best===0)break;
    }
    text.style.left=(bw/2+box.x-n.x-width/2)+'px';
    text.style.top=(bh/2+box.y-n.y-height/2)+'px';
    occupied.push(box);
  }
}
