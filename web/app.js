"use strict";
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const data = JSON.parse($("#data").textContent);
$("#data").remove();
const {graph,media} = data;
const engine = createEngine(graph);
const {get,from,to,signals,terms,fields,related,preset,bindings,affinity,rank} = engine;
const initial = signals[0].id;
const state = {
  mode:"focus",sid:initial,selection:initial,tab:"overview",photo:0,amount:7,
  session:engine.sessions.length ? preset(engine.sessions[0].id) : null
};
const esc = text => String(text).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt = n => n.toFixed(2);
const paths = {
  search:"M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0",
  help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2.2 M12 17h.01",
  download:"M12 3v12m-5-5 5 5 5-5 M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4",
  target:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 1v4m0 14v4M1 12h4m14 0h4",
  network:"M9 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M2 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M16 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M6 15l5-7m2 0 5 7M8 18h8",
  layers:"M12 2 2 7l10 5 10-5-10-5 M2 12l10 5 10-5 M2 17l10 5 10-5",
  sliders:"M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  fit:"M3 9V4h5M16 4h5v5M3 15v5h5M16 20h5v-5",plus:"M5 12h14M12 5v14",minus:"M5 12h14",
  left:"M15 6l-6 6 6 6",right:"M9 6l6 6-6 6",close:"M6 6l12 12M18 6 6 18",
  signal:"M4 3h16v18H4zM8 8h8M8 12h8M8 16h4",
  external:"M14 3h7v7m0-7L10 14M10 5H4v15h15v-6",
  photo:"M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M15 9h.01",
  book:"M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  back:"M10 5l-7 7 7 7M3 12h18"
};
const icon = (name,size=17) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
$$("[data-icon]").forEach(el=>el.innerHTML=icon(el.dataset.icon,el.dataset.icon==="help"?20:17));
const counts = graph.stats.nodes;
$("#stats").innerHTML = [...["signal","concept","category","session"].map(k=>[counts[k]||0,k==="category"?"categories":k+"s"]),[graph.edges.length,"relationships"]]
  .map(([n,label])=>`<span><b>${n.toLocaleString("en")}</b> ${label}</span>`).join("<i></i>");
const dot = kind => `<i class="dot ${kind}"></i>`;
const categoryLabels = {
  "culture.japan":"Japanese culture","art.lighting":"Light art","food.nagoya":"Nagoya food",
  "food.culture":"Food culture","food.tokyo":"Tokyo food","food.soft-meal":"Soft meals",
  "buying.home-goods":"Home goods","home.organization":"Home organization",
  "buying.japan-proxy":"Japan proxy shopping","buying.luggage":"Luggage",
  "places.new-opening":"New openings","places.shop":"Shops","places.hotel":"Hotels",
  "places.temple":"Temples","culture.elder-care":"Elder care","experience.onsen":"Onsen",
  "travel.itinerary":"Itineraries","news.hong-kong":"Hong Kong news"
};
const categoryName = id => {
  if(Object.hasOwn(categoryLabels,get(id).label))return categoryLabels[get(id).label];
  const words=get(id).label.split(".").reverse().join(" ").replaceAll("-"," ");
  return words[0].toUpperCase()+words.slice(1);
};
const label = id => get(id).kind==="category"?categoryName(id):get(id).label;
const clipped = (s,limit) => {
  let w=0,v="";
  for (const c of s) {
    w+=c.charCodeAt(0)<128?.55:1;
    if(w>limit) return v+"…";
    v+=c;
  }
  return v;
};
const img = (s,i=0) => s.images[i] ? `<img alt="${esc(s.images[i].caption)}" src="${media[s.images[i].path]}">` : "";
const thumb = s => s.images.length ? `<span class="thumb">${img(s)}</span>` : dot("signal");
const nodeBtn = (id,body,cls="row") => `<button class="${cls}" data-node="${esc(id)}">${body}</button>`;
const pill = id => nodeBtn(id,esc(label(id)),`pill ${get(id).kind}`);
const track = (w,k) => `<span class="track ${k}"><i style="width:${w*100}%"></i></span>`;
const metric = (title,w,k) => `<div class="line metric">${esc(title)}${track(w,k)}<span class="value">${fmt(w)}</span></div>`;
const subhead = (title,n="") => `<h3 class="subhead">${esc(title)}<small>${n}</small></h3>`;
const step = (action,title,glyph,cls="icon")=>`<button data-action="${action}" class="${cls}" aria-label="${title}" title="${title}">${icon(glyph)}</button>`;
const empty = text => `<p class="empty">${esc(text)}</p>`;

let map, transform={x:0,y:0,z:1},drag=null;
const stage = $("#stage"),world = $("#world"),panel=$("#inspector"),modal=$("#modal");
function move() {
  const {x,y,z} = transform;
  world.style.transform = `translate(${x}px,${y}px) scale(${z})`;
  $("#zoom").textContent = Math.round(z*100)+"%";
  $("#tooltip").hidden = true;
}
function zoom(factor,x=stage.clientWidth/2,y=stage.clientHeight/2) {
  const t=transform,z=Math.max(.45,Math.min(3.5,t.z*factor)), ratio=z/t.z;
  transform={x:x+(t.x-x)*ratio,y:y+(t.y-y)*ratio,z};
  move();
}
function drawLines() {
  const weights = $("#weights").checked;
  $("#links").innerHTML=map.links.map(({a,b,tone,info,weight,secondary,text},i)=>{
    const u=map.points.get(a),v=map.points.get(b);
    const len=Math.max(1,Math.hypot(u.x-v.x,u.y-v.y));
    const f=.5+(u.d-v.d)/(4*len);
    const x=u.x+(v.x-u.x)*f,y=u.y+(v.y-u.y)*f;
    const line=`x1="${u.x}" x2="${v.x}" y1="${u.y}" y2="${v.y}"`;
    const show=weights && (state.mode==="network" || len>(u.d+v.d)/2+ (map.narrow?118:map.compact?90:55));
    return `<g class="${tone}" data-edge="${i}"><line ${line} class="edge${secondary?" secondary":""}" stroke-width="${.7+weight*1.4}"/>
      ${show?`<text x="${x}" y="${y}" text-anchor="middle" dy=".34em" class="edge-text">${esc(text)}</text>`:""}
      <line ${line} class="link-hit"/></g>`;
  }).join("");
}
// Use actual label dimensions, including CJK fonts. Give node labels priority
// over weight labels and shift the latter along their own lines when needed.
function collides(box, other) {
  return Math.abs(box.x-other.x)*2 < box.w+other.w+5 &&
    Math.abs(box.y-other.y)*2 < box.h+other.h+5;
}
function positionLabels() {
  const width=stage.clientWidth, height=stage.clientHeight;
  const blocked=[...map.points.values()].map(p=>({x:p.x,y:p.y,w:p.d+5,h:p.d+5}));
  $$("#nodes .label[hidden]").forEach(el=>el.hidden=false);
  const items=$$("#nodes .label").map(el=>{
    const p=map.points.get(el.parentElement.dataset.node);
    return {el,p,w:el.offsetWidth,h:el.offsetHeight};
  });
  for(const {el,p,w,h} of items) {
    const dx=(p.d+w)/2+8,dy=(p.d+h)/2+(p.id===state.selection?15:9);
    const sign=p.above?-1:1;
    const tries=[[0,sign*dy],[0,-sign*dy],[dx,0],[-dx,0],[0,sign*(dy+9)],[0,-sign*(dy+9)]];
    const positions=tries.map(([x,y])=>({
      x:Math.max(w/2+4,Math.min(width-w/2-4,p.x+x)),y:p.y+y,w,h
    }));
    const box=positions.find(b=>b.y-h/2>61 && b.y+h/2<height-56 && !blocked.some(o=>collides(b,o)));
    if(!box) {
      el.hidden=true;
      continue;
    }
    blocked.push(box);
    el.style.left=(box.x-p.x+p.d/2-w/2)+"px";
    el.style.top=(box.y-p.y+p.d/2-h/2)+"px";
    el.style.bottom="auto";
  }
  return blocked;
}
function positionWeights(blocked) {
  for(const el of $$("#links .edge-text")) {
    const {a,b}=map.links[el.parentNode.dataset.edge];
    const u=map.points.get(a),v=map.points.get(b);
    const baseX=+el.getAttribute("x"),baseY=+el.getAttribute("y");
    const candidates=[0,.09,-.09,.18,-.18,.26,-.26].map(f=>({
      x:baseX+(v.x-u.x)*f,y:baseY+(v.y-u.y)*f,w:state.mode==="network"?12:29,h:16
    }));
    const box=candidates.find(b=>!blocked.some(o=>collides(b,o)));
    if(!box) el.remove();
    else {
      blocked.push(box);
      el.setAttribute("x",box.x);
      el.setAttribute("y",box.y);
    }
  }
}
function settle() {
  positionWeights(positionLabels());
}
function draw(reset=true) {
  if(reset) transform={x:0,y:0,z:1};
  map=layout(engine,state,stage.clientWidth,stage.clientHeight);
  drawLines();
  const legend = state.mode==="network" ? [["signal","Signal"],["concept","Shared concept"],["category","Category only"]] :
    state.mode==="sessions" ? [["session","Session"],["concept","Concept"],["signal","Signal"]] :
    [["signal","Signal"],["concept","Concept"],["category","Category"]];
  $("#legend").innerHTML=legend.map(([k,t])=>`<span class="legend-item">${dot(k)}${t}</span>`).join("");
  $("#nodes").innerHTML=[...map.points.values()].map(({id,x,y,d,kind,above})=>{
    const n=get(id),isSignal=kind==="signal";
    const current=id===(state.mode==="sessions"?state.session.id:state.selection);
    const title = isSignal?n.label.split("（")[0]:label(id);
    const limit=map.narrow?4:map.compact?6:stage.clientWidth<900?7:10;
    const text=clipped(title,limit+(current&&isSignal?2:0));
    const font=map.narrow?11:map.compact?12:0;
    const style=`--d:${d}px;left:${x}px;top:${y}px`;
    return `<button class="node ${kind}${current?" current":""}${above?" above":""}" aria-label="${esc(n.label)}" data-node="${esc(id)}" style="${style}">
      <span class="mark">${isSignal?(img(n)||esc(n.id.slice(-3))):""}</span>
      ${$("#labels").checked?`<span class="label" ${font?`style="font-size:${font}px;padding:1px 3px"`:""}>${esc(text)}</span>`:""}</button>`;
  }).join("");
  settle();
  move();
}
function tip(e) {
  const el=e.target.closest(".node,[data-edge]"),box=$("#tooltip");
  if(!el || drag) {box.hidden=true;return;}
  if(el.dataset.edge) box.textContent=map.links[el.dataset.edge].info;
  else {
    const id=el.dataset.node,n=get(id);
    const extra=n.kind==="signal"?n.summary:n.kind==="concept"?n.aliases.join(" · "):n.kind==="category"?n.label:"";
    box.textContent=n.label+(extra && extra!==n.label?"\n"+extra:"");
  }
  box.hidden=false;
  const pos=stage.getBoundingClientRect(),yp=e.clientY-pos.top;
  box.style.left=Math.max(8,Math.min(e.clientX-pos.left+12,pos.width-box.offsetWidth-8))+"px";
  box.style.top=(yp>box.offsetHeight+18?yp-box.offsetHeight-12:yp+18)+"px";
}
stage.addEventListener("wheel",e=>{
  if(e.ctrlKey) return;
  e.preventDefault();
  const box=stage.getBoundingClientRect();
  zoom(Math.exp(-e.deltaY*.0014),e.clientX-box.left,e.clientY-box.top);
},{passive:false});
stage.ondragstart=e=>e.preventDefault();
stage.onpointerdown=e=>{
  if(e.button!==0 || drag) return;
  const el=e.target.closest(".node")||stage;
  const point=map.points.get(el.dataset.node)||transform;
  drag={id:e.pointerId,el,point,startX:point.x,startY:point.y,x:e.clientX,y:e.clientY,active:false};
};
stage.onpointermove=e=>{
  if(!drag) return tip(e);
  if(e.pointerId!==drag.id) return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.active && Math.hypot(dx,dy)<5) return;
  drag.active=true;
  drag.el.setPointerCapture(e.pointerId);
  stage.classList.add("dragging");
  $("#tooltip").hidden=true;
  const ratio=drag.el===stage?1:transform.z;
  drag.point.x=drag.startX+dx/ratio;
  drag.point.y=drag.startY+dy/ratio;
  if(drag.el===stage) move();
  else {
    drag.el.style.left=drag.point.x+"px";
    drag.el.style.top=drag.point.y+"px";
    drawLines();
  }
};
function endDrag(e) {
  if(!drag || e.pointerId!==drag.id) return;
  if(drag.active && e.type==="pointerup") {
    if(drag.el!==stage)settle();
    const suppress=event=>{event.stopPropagation();event.preventDefault();};
    stage.addEventListener("click",suppress,{once:true,capture:true});
    setTimeout(()=>stage.removeEventListener("click",suppress,true),0);
  }
  drag=null;
  stage.classList.remove("dragging");
}
window.addEventListener("pointerup",endDrag);
window.addEventListener("pointercancel",endDrag);
stage.onpointerleave=()=>$("#tooltip").hidden=true;

function hero(s,large=false) {
  const photo=img(s,state.photo);
  if(!photo) return "";
  return `<div class="hero">
    ${large?photo:`<button class="expand" data-action="gallery" aria-label="View photo">${photo}</button>`}
    ${s.images.length>1?step("previous-photo","Previous photo","left","photo-arrow prev")+step("next-photo","Next photo","right","photo-arrow next"):""}
    <span class="counter">${icon("photo",13)} ${state.photo+1} / ${s.images.length}</span>
    </div>${large?`<figcaption>${esc(s.images[state.photo].caption)}</figcaption>`:""}`;
}
function signalRow(id,description,score="") {
  const s=get(id);
  return nodeBtn(id,`${thumb(s)}<span class="body"><b>${esc(s.label)}</b><small>${esc(description)}</small></span>
    ${score!==""?`<span class="value">${fmt(score)}</span>`:""}${icon("right",15)}`);
}
function overview(s) {
  const neighbors=related(s.id);
  return `${subhead("Categories")}<div class="tags">${fields(s.id).map(e=>pill(e.target)).join("")}</div>
    ${subhead("Related signals",neighbors.length)}
    ${neighbors.map(r=>signalRow(r.id,r.shared.map(({edge})=>label(edge.target)).join(" · "))).join("") ||
      empty("No other signal shares a concept ID or category.")}
    ${s.unverifiedInformation.length?`<div class="notice"><b>Unverified information</b>${s.unverifiedInformation.map(t=>`<p>${esc(t)}</p>`).join("")}</div>`:""}`;
}
function termList(s,query="") {
  const hits=query?new Set(engine.search(query,"concept").map(n=>n.id)):null;
  return terms(s.id).filter(e=>!hits || hits.has(e.target)).map(e=>nodeBtn(e.target,
    `${dot("concept")}<span class="body"><b>${esc(e.keyword)}</b><small>${esc(e.types.join(" · ").replaceAll("_"," "))}</small></span>
    ${track(e.weight,"concept")}<span class="value">${fmt(e.weight)}</span>`)).join("") || empty("No matching concepts");
}
function signalPanel(s) {
  const idx=signals.indexOf(s),suggestions=from(s.id,"suggests");
  const tabs=[["overview","Overview"],["concepts","Concepts",terms(s.id).length],["sessions","Sessions",suggestions.length]];
  const url=/^https?:\/\//i.test(s.sourceUrl)?s.sourceUrl:null;
  panel.innerHTML=`<div class="heading"><h2>${icon("signal",19)} Signal details</h2>
    <div class="stepper">${step("previous","Previous signal","left")} ${idx+1} / ${signals.length} ${step("next","Next signal","right")}</div></div>
    <div class="content">
      ${hero(s)}<h1 lang="zh-HK">${esc(s.label)}</h1>
      <div class="inline source">${esc(s.id)}${s.platform?"<span>·</span>":""}
        ${url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(s.platform||"Original source")}${icon("external",13)}</a>`:esc(s.platform)}</div>
      ${s.warnings?.length?`<div class="notice review" role="note"><b>Source review · ${esc(s.id)}</b>${s.warnings.map(w=>`<p>${esc(w)}</p>`).join("")}</div>`:""}
      <p lang="zh-HK" class="summary">${esc(s.summary)}</p>
      <div class="line">${s.note?`<button class="link" data-action="note">${icon("book",16)} Read full note</button>`:""}
      ${state.mode==="network"?`<button class="link" data-action="focus">Focus here ${icon("right",15)}</button>`:""}</div>
    </div>
    <div class="tabs">${tabs.map(([key,t,count])=>`<button data-tab="${key}" aria-pressed="${key===state.tab}">${t}${count!=null?`<small>${count}</small>`:""}</button>`).join("")}</div>
    <div class="content">${state.tab==="overview"?overview(s):state.tab==="concepts"?
      `${subhead("Concepts","Signal weight")}<label class="input compact">${icon("search",15)}<input id="filter-terms" type="search" placeholder="Find a concept…" aria-label="Find a concept"></label><div id="terms">${termList(s)}</div>`:
      `${subhead("Suggested sessions","Est. affinity")}${suggestions.map(e=>nodeBtn(e.target,`${dot("session")}<span class="body"><b>${esc(get(e.target).label)}</b><small>${esc(from(e.target,"interested_in").map(t=>label(t.target)).join(" · "))}</small></span><span class="value">${fmt(e.weight)}</span>${icon("right",15)}`)).join("") ||empty("No sessions in this record.")}`}</div>`;
  if($("#filter-terms")) $("#filter-terms").oninput=e=>$("#terms").innerHTML=termList(s,e.target.value);
}
function inspection(n) {
  const concept=n.kind==="concept";
  const edges=bindings(n.id).sort((a,b)=>Number(b.source===state.sid)-Number(a.source===state.sid));
  panel.innerHTML=`<div class="heading"><button class="back" data-action="back">${icon("back")} Back to signal</button>${step("back","Close","close")}</div>
    <div class="content">
    <div class="inline source">${dot(n.kind)} ${concept?"Concept":"Category"} · ${esc(n.id)}</div>
    <h1>${esc(label(n.id))}</h1>
    ${concept?`<p class="muted">${esc(n.aliases.join(" · "))}</p>
      ${subhead("Types")}<div class="tags">${n.types.map(t=>`<span class="pill concept">${esc(t.replaceAll("_"," "))}</span>`).join("")}</div>
      ${state.session?`<button class="btn full" data-interest="${esc(n.id)}">${icon("layers")} ${state.session.interests.has(n.id)?"View in session":"Add to session"}</button>`:""}`:""}
    ${subhead("Linked signals",edges.length)}
    ${edges.map(e=>`<section class="detail">
      ${signalRow(e.source,concept?e.keyword:e.primary?"Primary category":"Secondary category")}
      ${metric(concept?"Signal weight":"Category weight",e.weight,n.kind)}
      ${concept?`${metric("Distinctiveness",e.globalDistinctiveness,"concept")}
        <small>${esc(e.distinctivenessMethod)} · Source confidence ${e.sourceConfidence===null?"unknown":fmt(e.sourceConfidence)}</small>
        ${subhead("Category affinities")}
        ${affinity(e.source,n.id).map(a=>metric(label(a.target),a.weight,"category")).join("")}
        ${subhead("Source evidence")}
        ${e.evidence.map(t=>`<p class="muted">${esc(t)}</p>`).join("")}
        <details><summary>Weighting notes</summary><p>${esc(e.reasoningSummary)}</p></details>`:""}</section>`).join("")}
    </div>`;
}
function sessionPanel() {
  const session=state.session;
  const suggestions=graph.pilot ? graph.edges.filter(e=>e.semantic &&
    session.interests.has(e.source)!==session.interests.has(e.target)) : [];
  const discovery=suggestions.length ? `<details id="kgDiscovery"><summary>Related interests · ${suggestions.length}</summary>
    <p>Choose a connected concept to include it in this session.</p>
    ${suggestions.map(e=>{
      const id=session.interests.has(e.source)?e.target:e.source;
      return `<section class="detail"><small>${esc(e.subject)} → ${esc(e.kind)} → ${esc(e.object)} · ${esc(e.signalId)}</small>
        <p>${esc(e.evidence[0])}</p><button class="btn full" data-interest="${esc(id)}">Add ${esc(label(id))}</button></section>`;
    }).join("")}</details>` : "";
  const options=signals.map(s=>`<optgroup label="${esc(s.label)}">${from(s.id,"suggests").map(e=>`<option value="${esc(e.target)}" ${session.id===e.target?"selected":""}>${esc(label(e.target))}</option>`).join("")}</optgroup>`).join("");
  const items=[...session.interests];
  panel.innerHTML=`<div class="heading"><h2>${icon("layers",20)} Session ranking</h2><button class="back" data-action="revert">Reset</button></div>
    <div class="content">
      <select id="session-select" aria-label="Session">${options}</select>
      <div class="source inline">${esc(session.source)} · Estimated affinity ${fmt(session.estimate)}</div>
      ${subhead("Session concepts","Interest")}
      ${items.map(([id,w])=>`<div class="adjust"><div class="line">${dot("concept")}<span class="name">${esc(label(id))}</span>
        <input type="range" min="0" max="1" step=".05" value="${w}" data-weight="${esc(id)}" aria-label="${esc(label(id))} interest">
        <output class="value">${fmt(w)}</output>
        <button class="icon" data-remove="${esc(id)}" aria-label="Remove ${esc(label(id))}">${icon("close",15)}</button></div></div>`).join("")}
      <label class="input compact">${icon("plus")}<input type="search" id="add-term" aria-label="Add a concept to this session" placeholder="Add a concept…"></label>
      <div id="add-matches"></div>
      ${discovery}
      <details><summary>Category context</summary>
        <p>The source signal supplies the default category mix. Select one category to test a different context.</p>
        <select id="context" aria-label="Category context"><option value="">Source category mix</option>${engine.categories.map(n=>`<option ${session.context===n.id?"selected":""} value="${esc(n.id)}">${esc(label(n.id))}</option>`).join("")}</select>
      </details>
      <div id="ranking" aria-live="polite"></div>
      <button class="link" data-action="help">${icon("help")} How scores work</button>
    </div>`;
  $("#session-select").onchange=e=>startSession(e.target.value);
  $("#context").onchange=e=>{
    session.context=e.target.value;
    session.categories=session.context?new Map([[session.context,1]]):preset(session.id).categories;
    renderRanking();draw(false);
  };
  $("#add-term").oninput=e=>{
    const query=e.target.value.trim();
    $("#add-matches").innerHTML=query?(engine.search(query,"concept").filter(n=>!session.interests.has(n.id)).slice(0,20)
      .map(n=>`<button class="row" data-interest="${esc(n.id)}">${icon("plus",16)}${esc(n.label)}</button>`).join("")||empty("No new concepts found")):"";
  };
  panel.querySelectorAll("[data-weight]").forEach(input=>input.oninput=()=>{
    const v=input.valueAsNumber;
    input.nextElementSibling.textContent=fmt(v);
    session.interests.set(input.dataset.weight,v);
    renderRanking();draw(false);
  });
  renderRanking();
}
function renderRanking() {
  const results=rank(state.session);
  $("#ranking").innerHTML=subhead("Matching signals",`${results.length} / ${signals.length}`)+
    (results.map(r=>`<div>${signalRow(r.id,r.parts.map(p=>p.edge.keyword).join(" · "),r.score)}
      <details><summary>Score breakdown</summary>${r.parts.map(p=>`<p><b>${esc(p.edge.keyword)}</b> · +${p.contribution.toFixed(3)}<br>
        Signal ${fmt(p.edge.weight)} · Category ${fmt(p.category)}<br>
        Interest ${fmt(p.interest)} · Distinctiveness ${fmt(p.edge.globalDistinctiveness)}</p>`).join("")}</details></div>`).join("") ||
      empty("Add a concept or raise its interest to see matches."))+
    `<p class="muted">Only exact concept IDs count. Changes last until you reset or pick a different session.</p>`;
}
function renderPanel() {
  if(state.mode==="sessions") sessionPanel();
  else if(get(state.selection).kind==="signal") signalPanel(get(state.sid));
  else inspection(get(state.selection));
}
function render() {
  $$("[data-mode]").forEach(el=>el.setAttribute("aria-pressed",el.dataset.mode===state.mode));
  $("#amount").hidden=$("#amount-label").hidden=state.mode!=="focus";
  $("#display-hint").textContent=({
    focus:"Shared concepts and selected search results stay visible. Dashed lines lead to related signals.",
    network:"Numbers count shared concepts and categories. Hover over a line for the names.",
    sessions:"Lines show session interest on the left and original signal weights on the right."
  })[state.mode];
  renderPanel();panel.scrollTop=0;draw();
}
function startSession(id) {
  state.session=preset(id);
  state.mode="sessions";
  state.selection=state.sid=state.session.source;
  state.photo=0;
  render();
}
function selectNode(id,viaSearch=false) {
  const n=get(id);
  if(n.kind==="session") return state.session?.id===id ? mode("sessions") : startSession(id);
  if(n.kind==="signal") {
    if(state.mode!=="network" || viaSearch) state.mode="focus";
    state.sid=id;
    state.tab="overview";
    state.photo=0;
  } else {
    state.mode="focus";
    const links=bindings(id);
    if(!links.some(e=>e.source===state.sid)) {
      state.sid=links.sort((a,b)=>b.weight-a.weight)[0].source;
      state.tab="overview";state.photo=0;
    }
  }
  state.selection=id;
  render();
}

const search=$("#search"),results=$("#results");
let hits=[],highlight=0;
function showHits() {
  const query=search.value.trim();
  hits=query?engine.search(query):signals;
  highlight=0;
  results.innerHTML=hits.map((n,i)=>{
    const hint=n.kind==="signal"?n.platform:n.kind==="category"?categoryName(n.id):
        n.kind==="session"?"Session":n.aliases.slice(0,3).join(" · ")||"Concept";
    return `<button class="row${i===0?" highlight":""}" data-result="${esc(n.id)}">
      ${n.kind==="signal"?thumb(n):dot(n.kind)}
      <span class="body"><b>${esc(n.label)}</b><small>${esc(hint)}</small></span>${icon("right",15)}</button>`;
  }).join("") || empty("No results. Try MUJI, Tokyo or 夜景.");
  results.hidden=false;
  results.scrollTop=0;
}
function pick(id) {
  results.hidden=true;search.value="";search.blur();
  selectNode(id,true);
}
search.onfocus=showHits;
search.oninput=showHits;
search.onclick=()=>{if(results.hidden)showHits();};
search.onkeydown=e=>{
  if(e.isComposing) return;
  if(e.key==="Escape"){results.hidden=true;search.blur();return;}
  if(!hits.length || results.hidden) return;
  if(e.key==="Enter") return pick(hits[highlight].id);
  if(!["ArrowUp","ArrowDown"].includes(e.key))return;
  e.preventDefault();
  results.children[highlight].classList.remove("highlight");
  highlight=(highlight+(e.key==="ArrowDown"?1:-1)+hits.length)%hits.length;
  results.children[highlight].classList.add("highlight");
  results.children[highlight].scrollIntoView({block:"nearest"});
};
function dialog(title,body,gallery=false) {
  modal.className=gallery?"gallery":"";
  modal.innerHTML=`<div class="heading"><h2 id="modal-title">${esc(title)}</h2>${step("close","Close dialog","close")}</div>${body}`;
  if(!modal.open) modal.showModal();
  modal.scrollTop=0;
}
function gallery() {
  const s=get(state.sid);
  dialog(s.label,hero(s,true),true);
}
function cyclePhoto(offset) {
  const s=get(state.sid);
  state.photo=(state.photo+offset+s.images.length)%s.images.length;
  panel.querySelector(".hero").outerHTML=hero(s);
  if(modal.open)gallery();
}
function help() {
  dialog("How the graph works",`<div class="body-text">
    <h3>Focus</h3><p>Choose a photo to explore a signal. Follow a green concept or purple category to inspect its evidence and weights. A dashed line shows how another signal connects through the same ID. Use Display to change how many top concepts appear. The Concepts tab lists them all.</p>
    <h3>Network</h3><p>Each photo is a signal. Solid lines share at least one exact concept ID. Dashed lines share only categories. Numbers count both kinds of shared IDs. Isolated signals have no exact links in this dataset.</p>
    <h3>Sessions</h3><p>Each supplied session starts with equal interest in the concepts it lists. Add or adjust concepts to rerank signals. The source's estimated affinity is shown separately. Original records stay unchanged.</p>
    <p>For each matching concept, the score combines 35% signal weight, 20% category affinity, 30% session interest and 15% estimated distinctiveness. Category affinity is averaged using the selected category weights. An absent category contributes zero.</p>
    <p>Each match contributes its score multiplied by its share of all interest. Missing concepts contribute zero. Scores are experimental estimates. They do not measure the truth of a claim.</p>
    <h3>Controls</h3><p>Drag the graph to pan, drag a node to move it, or scroll to zoom. Use the fit button to restore the layout. Press / to search by name, alias or ID and Escape to close.</p>
    <p>The graph and images come from the local export. Some photos illustrate the topic. See the full notes for provenance. Export JSON includes original weights, notes and file references. Images stay in the HTML.</p></div>`);
}
function exportGraph() {
  const url=URL.createObjectURL(new Blob([JSON.stringify(graph,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="graph.json";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function settings(open) {
  $("#settings").hidden=!open;
  $("#filters").setAttribute("aria-expanded",open);
}
function mode(value) {
  state.mode=value;
  state.selection=state.sid;
  render();
}
function cycle(offset) {
  const i=signals.findIndex(s=>s.id===state.sid);
  selectNode(signals[(i+offset+signals.length)%signals.length].id);
}
const actions={
  help,export:exportGraph,gallery,close:()=>modal.close(),
  note:()=>dialog(get(state.sid).label,`<div class="body-text"><pre lang="zh-HK">${esc(get(state.sid).note)}</pre></div>`),
  "previous-photo":()=>cyclePhoto(-1),"next-photo":()=>cyclePhoto(1),
  previous:()=>cycle(-1),next:()=>cycle(1),
  plus:()=>zoom(1.22),minus:()=>zoom(1/1.22),reset:()=>draw(),
  back:()=>{state.selection=state.sid;render();},
  focus:()=>mode("focus"),revert:()=>startSession(state.session.id),
  filters:()=>settings($("#settings").hidden)
};
document.addEventListener("click",e=>{
  if(!e.target.closest("#searchbox")) results.hidden=true;
  if(!e.target.closest("#filters,#settings"))settings(false);
  if(e.target===modal) {modal.close();return;}
  const button=e.target.closest("button");
  if(!button)return;
  const d=button.dataset;
  if(d.action) actions[d.action]();
  if(d.mode) mode(d.mode);
  if(d.node)selectNode(d.node);
  if(d.result)pick(d.result);
  if(d.tab) {
    state.tab=d.tab;
    const previous=panel.scrollTop;
    renderPanel();
    panel.scrollTop=previous;
  }
  if(d.interest) {
    if(!state.session.interests.has(d.interest))state.session.interests.set(d.interest,1);
    mode("sessions");
  }
  if(d.remove) {
    state.session.interests.delete(d.remove);
    renderPanel();draw();
  }
});
document.addEventListener("keydown",e=>{
  if(modal.open) {
    if(modal.classList.contains("gallery") && ["ArrowRight","ArrowLeft"].includes(e.key)) cyclePhoto(e.key==="ArrowRight"?1:-1);
    return;
  }
  if(e.key==="Escape"){results.hidden=true;settings(false);}
  if(e.key==="/"&&!e.target.matches("input,select,textarea")){e.preventDefault();search.focus();}
});
$("#amount").oninput=e=>{
  state.amount=e.target.valueAsNumber;
  $("#amount-value").textContent=state.amount;
  draw();
};
$("#weights").onchange=$("#labels").onchange=()=>draw(false);
$('[data-mode="sessions"]').disabled=!state.session;
new ResizeObserver(()=>draw()).observe(stage);
render();

if(graph.pilot) {
  const audit=graph.pilot;
  const links=graph.edges.filter(e=>e.semantic);
  const trigger=document.createElement("button");
  trigger.className="btn";
  trigger.id="explore";
  trigger.textContent="Explore";
  $(".actions").prepend(trigger);
  const jump=(id,text)=>'<button class="kgJump" data-jump="'+esc(id)+'">'+esc(text)+'</button>';
  const views=["Relations","Concepts","Evidence","Regions","Quality"];
  function openExplorer(view="Relations",initialQuery=""){
    dialog("Explore · v0.2.0",'<div class="body-text kgBrowse"><div class="kgTabs">'+
      views.map(v=>'<button aria-pressed="'+(v===view)+'" data-view="'+v+'">'+v+'</button>').join("")+
      '</div><input type="search" id="kgQuery" placeholder="Filter by name, type, ID or evidence…" aria-label="Filter explorer"><div id="kgList"></div></div>');
    const input=$("#kgQuery"),list=$("#kgList");
    input.value=initialQuery;
    function update(){
      const q=input.value.trim().toLowerCase();
      const ok=(...values)=>values.join(" ").toLowerCase().includes(q);
      let rows=[];
      if(view==="Relations"){
        rows=links.filter(e=>ok(e.subject,e.object,e.kind,e.signalId,e.evidence)).map(e=>
          '<section>'+jump(e.source,e.subject)+' → <small>'+esc(e.kind)+'</small> → '+jump(e.target,e.object)+
          '<div>'+jump(e.signalId,e.signalId)+' · '+esc(get(e.signalId).review)+' · support estimate '+fmt(e.weight)+'</div>'+
          '<details><summary>Evidence</summary>'+esc(e.evidence[0])+'</details></section>');
      }else if(view==="Concepts"){
        const hits=engine.concepts.filter(n=>ok(n.label,n.aliases,n.types,n.id))
          .sort((a,b)=>bindings(b.id).length-bindings(a.id).length);
        rows=hits.map(n=>()=>'<section>'+jump(n.id,n.label)+' · '+bindings(n.id).length+' signals<br>'+
          esc(n.types.join(" · "))+'<br><small>'+esc(n.aliases.join(" / "))+'</small></section>');
      }else if(view==="Evidence"){
        rows=signals.filter(s=>ok(s.id,s.label,s.note)).map(s=>'<section>'+jump(s.id,s.id+" · "+s.label)+
          '<p>'+esc(s.summary)+'</p><details><summary>Full source note</summary><pre>'+esc(s.note)+'</pre></details></section>');
      }else if(view==="Regions"){
        for(const region of new Set(signals.map(s=>s.region))){
          const group=signals.filter(s=>s.region===region&&ok(region,s.label,s.id,s.review));
          if(group.length)rows.push('<section><b>'+esc(region)+' · '+group.length+'</b>'+
            group.map(s=>'<div>'+jump(s.id,s.label)+' · '+esc(s.review)+'</div>').join("")+'</section>');
        }
      }else{
        const issues=Object.entries(audit.ambiguous).filter(([name,ids])=>ok(name,ids));
        rows=['<section><b>50 of 321 · seed '+esc(audit.seed)+'</b><p>'+
          (graph.stats.edges.contains-audit.supplemental)+' source keywords · '+audit.supplemental+' added relation endpoints · '+audit.multi+' multi-type mentions · '+audit.aliases+' with aliases</p>'+
          audit.relations+' relations across '+audit.covered+' signals · '+audit.images+' signals with images. Weights are source estimates. Distinctiveness uses sample frequency. Relation support is manually estimated from notes, not verified against original posts.</section>',
          '<h3>Possible fragments or repeated words</h3>',
          ...audit.reviewTerms.filter(t=>ok(...t)).map(([id,name])=>'<section>'+jump(id,id)+' '+esc(name)+'</section>'),
          '<h3>Unverified claims and unscored suggestions</h3>',
          ...signals.filter(s=>s.unscoredSessions.length||s.unverifiedInformation.length).filter(s=>ok(s.label,s.id,s.unverifiedInformation)).map(s=>'<section>'+jump(s.id,s.id+" · "+s.label)+'<br>'+esc(s.unverifiedInformation.join(" · "))+' '+esc(s.unscoredSessions.map(t=>t.session).join(" · "))+'</section>'),
          '<h3>Same label, distinct IDs · '+issues.length+'</h3>',
          ...issues.map(([name,ids])=>'<section>'+esc(name)+'<br>'+ids.map(id=>jump(id,id)).join(" ")+'</section>')];
      }
      list.innerHTML="";
      let start=0;
      function more(){
        const batch=rows.slice(start,start+60);
        list.insertAdjacentHTML("beforeend",batch.map(x=>typeof x==="function"?x():x).join(""));
        start+=batch.length;
        if(start<rows.length){
          const button=document.createElement("button");
          button.textContent="Show more · "+(rows.length-start)+" remaining";
          button.onclick=()=>{button.remove();more();};
          list.append(button);
        }else if(!start)list.textContent="No results";
      }
      more();
    }
    input.oninput=update;
    update();
  }
  trigger.onclick=()=>openExplorer();
  modal.addEventListener("click",event=>{
    const b=event.target.closest("button");
    if(b?.dataset.view)openExplorer(b.dataset.view);
    if(b?.dataset.jump){modal.close();selectNode(b.dataset.jump,true);}
  });
}
