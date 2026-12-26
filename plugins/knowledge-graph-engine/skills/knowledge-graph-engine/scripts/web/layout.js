"use strict";

// Positions are relative to the working area, with space reserved for controls.
function layout(engine, state, width, height) {
  const {get,terms,fields,bindings,related,signals} = engine;
  const {mode,sid,selection,session,amount} = state;
  const compact = width < 620, narrow = width < 460;
  const padding = width < 780 ? 75 : 95;
  const innerH = Math.max(250,height - 2*padding);
  const scale = Math.max(.55,Math.min(1.17,width/900,innerH/530));
  const points = new Map(), links = [];
  function place(id,x,y,size,above=false) {
    const kind = get(id).kind;
    points.set(id,{
      id,x:width*x/100,y:padding+innerH*y/100,
      d:Math.round(size*scale),kind,above
    });
  }
  const add = (a,b,tone,weight,info,secondary=false,text) =>
    links.push({a,b,tone,weight,info,secondary,text:text ?? weight.toFixed(2)});
  function link(e,other=false) {
    add(e.source,e.target,get(e.target).kind,e.weight,
      `${get(e.source).label} → ${get(e.target).label}\n${e.kind.replaceAll("_"," ")} · ${e.weight.toFixed(2)}`,other);
  }
  const spread = (i,n,start,end) => n<=1 ? (start+end)/2 : start+i*(end-start)/(n-1);
  if (mode === "focus") {
    const neighbors = related(sid);
    const all = terms(sid);
    const chosen = all.slice(0,amount);
    // Keep bridges and the specific search hit even when their source weight is low.
    const visible = [...new Set([...chosen,...all.filter(e=>bindings(e.target).length>1 || e.target===selection)])];
    const split = [...visible,...fields(sid)];
    const shared = split.filter(e=>bindings(e.target).length>1);
    const leaves = split.filter(e=>!shared.includes(e));
    const cx = neighbors.length ? (narrow?36:39) : 50;
    const cy = 48;
    place(sid,cx,cy,114);
    const size = e => get(e.target).kind==="category" ? 24 : 16+e.weight*15;
    const cats = leaves.filter(e=>get(e.target).kind==="category");
    const words = leaves.filter(e=>get(e.target).kind==="concept");
    const ordered = [...cats.slice(0,Math.ceil(cats.length/2)),...words,...cats.slice(Math.ceil(cats.length/2))];
    const gap = shared.length>0 ? Math.min(76,37+shared.length*6) : 180/ordered.length;
    ordered.forEach((e,i) => {
      const theta = spread(i,ordered.length,gap,360-gap) * Math.PI/180;
      const wobble = i%2 ? .9 : 1;
      const rx = neighbors.length ? (narrow ? 26 : 31) : 38;
      const x = cx+Math.cos(theta)*rx*wobble;
      const y = cy+Math.sin(theta)*44*wobble;
      place(e.target,x,y,size(e), Math.sin(theta)<-.55);
      link(e);
    });
    // Sort bridges by the positions of their destination signals to limit crossing.
    const order = e => {
      const hits = neighbors.map((n,i)=>n.shared.some(x=>x.edge.target===e.target)?i:-1).filter(i=>i>=0);
      return hits.reduce((a,b)=>a+b,0)/hits.length;
    };
    shared.sort((a,b)=>order(a)-order(b));
    const centerOf = n => n.shared.reduce((sum,p)=>sum+shared.indexOf(p.edge),0)/n.shared.length;
    neighbors.sort((a,b)=>centerOf(a)-centerOf(b));
    shared.forEach((e,i)=>{
      const y = spread(i,shared.length,Math.max(6,49-shared.length*8),Math.min(92,49+shared.length*8));
      place(e.target,narrow?61:63,y,size(e)+1, y<39);
      link(e);
    });
    neighbors.forEach((r,i)=>{
      const start=neighbors.length>3?5:neighbors.length>2?14:24;
      const y = spread(i,neighbors.length,start,96-start);
      const diameter = ((innerH*(96-2*start)/100/(neighbors.length-1 || 1)) - (compact?30:45))/scale;
      place(r.id,narrow?85:88,y,Math.min(69,Math.max(42,diameter)));
      for (const {other} of r.shared) link(other,true);
    });
  } else if (mode === "network") {
    // Project signal → common node ← signal. Singletons stay in the picture.
    const rest = new Set(signals.map(s=>s.id)), groups = [];
    while (rest.size) {
      const group = new Set([rest.values().next().value]);
      for (const id of group) {
        rest.delete(id);
        for (const r of related(id)) group.add(r.id);
      }
      groups.push([...group]);
    }
    groups.sort((a,b)=>b.length-a.length);
    const [main,...others] = groups;
    main.sort((a,b)=>related(b).length-related(a).length);
    const span = others.length ? 68 : 100;
    const center = main.length>=4;
    const ring = center ? main.slice(1) : main;
    if (center) place(main[0],span/2,47,91);
    ring.forEach((id,i)=>{
      const angle = 2*Math.PI*i/ring.length-Math.PI/2;
      place(id,span*(.5+.36*Math.cos(angle)),49+41*Math.sin(angle),79);
    });
    const side = others.flat();
    side.forEach((id,i)=>place(id,84,spread(i,side.length,7,89),73));
    for (const s of signals) for (const r of related(s.id)) {
      if (s.id>=r.id) continue;
      const list = r.shared.map(({edge})=>get(edge.target).label);
      add(s.id,r.id,r.concepts?"concept":"category",Math.min(1,r.shared.length/3),
          `Shared by ${s.id} and ${r.id}\n${list.join(" · ")}`,!r.concepts,String(list.length));
    }
  } else {
    const matches = engine.rank(session);
    const ids = [...session.interests.keys()];
    place(session.id,15,46,42);
    ids.forEach((id,i)=>{
      const interest = session.interests.get(id);
      const y = spread(i,ids.length,Math.max(4,46-(ids.length-1)*14),Math.min(92,46+(ids.length-1)*14));
      place(id,48,y,20+interest*12);
      add(session.id,id,"session",interest,`${get(id).label} · session interest ${interest.toFixed(2)}`);
    });
    matches.forEach((result,i)=>{
      place(result.id,83,spread(i,matches.length,Math.max(5,46-(matches.length-1)*20),Math.min(90,46+(matches.length-1)*20)),matches.length>4?59:89);
      for (const {edge} of result.parts) link(edge);
    });
  }
  return {points,links,scale,compact,narrow};
}
