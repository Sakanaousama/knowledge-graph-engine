"use strict";
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const {rows,regions,stats,edges,sourceCount}=JSON.parse($("#data").textContent);
const colors={"餐廳美食":"#bc583b","咖啡甜點":"#b04472","市集購物":"#91631a","散步行程":"#0e7d6b","景點體驗":"#3274ac","神社寺院":"#7757a6","住宿溫泉":"#277481","交通實用":"#535f86"};
const topics=Object.keys(colors).filter(t=>rows.some(r=>r.topic===t));
for (const {topic} of rows) if (!topics.includes(topic)) topics.push(topic);
const color=t=>Object.hasOwn(colors,t)?colors[t]:"#246463";
$("#region-total").textContent=regions.length+" 組";
$("#topic-total").textContent=topics.length+" 類";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=s=>s.normalize("NFKC").toLowerCase().trim().replace(/渋/g,"澀").replace(/浅/g,"淺").replace(/温/g,"溫").replace(/焼/g,"燒").replace(/浜/g,"濱").replace(/横/g,"橫").replace(/斎/g,"齋").replace(/桜/g,"櫻");
const byNum=new Map(rows.map(r=>[r.num,r]));
const num=r=>"#"+String(r.num).padStart(3,"0");
for (const r of rows) {
  r.text=norm([r.title,r.summary,r.group,r.topic,r.id,num(r),r.area,...r.terms.map(t=>t[0]),...r.aliases].join(" "));
}
const key="buddio-japan-bookmarks-v1";
let saved=new Set(),local=true;
try{saved=new Set(JSON.parse(localStorage.getItem(key)||"[]").filter(i=>byNum.has(i)))}catch{local=false}
let region="",topic="",only=false,stack=[];
const bookmark=on=>' <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="'+(on?'currentColor':'none')+'"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg>';
const title=(r)=>r.title.replace(/^\d{3}[- ]/,"");
const flag=r=>r.flag==="已收錄"?"":`<span class="${r.flag==="部分資料"?"":"warning"}">${esc(r.flag)}</span>`;
const meta=r=>`<div class="meta"><span class="tag" style="--t:${color(r.topic)}"><i class="dot"></i>${esc(r.topic)}</span><span>${esc(r.group)}</span><span class="num">${num(r)}</span>${flag(r)}</div>`;
const status=$("#status"),query=$("#query"),chart=$("#chart"),results=$("#results"),dialog=$("#panel"),detail=$("#detail");
const format=n=>n.toLocaleString("en");
$("#stats").textContent=`${rows.length} 篇筆記　·　${format(stats.nodes.concept)} 個概念　·　${format(edges)} 條關係`;
const isSmall=()=>innerWidth<=880;
function reset(){
  region=topic=query.value="";only=false;status.selectedIndex=0;draw();
}
function filter(){
 const words=norm(query.value).split(/\s+/).filter(Boolean);
 return rows.filter(r=>(!only||saved.has(r.num))&&(!status.selectedIndex||r.flag===status.value)&&words.every(w=>r.text.includes(w)));
}
function choose(g,t){
 region=g;topic=t;draw();
 if(isSmall() && (region||topic))$("aside").scrollIntoView({behavior:"smooth",block:"start"});
}
function edgeTip(z,e){
 const tip=$("#tip");
 if(!z){tip.hidden=true;return}
 tip.textContent=z;tip.hidden=false;
 tip.style.left=Math.max(6,Math.min(innerWidth-tip.offsetWidth-8,e.clientX+14))+"px";
 tip.style.top=Math.max(6,Math.min(innerHeight-tip.offsetHeight-8,e.clientY+12))+"px";
}
function network(base){
 const w=chart.clientWidth,h=chart.clientHeight,mini=w<550;
 const W=Math.max(w,mini?390:590),H=Math.max(h,mini?475:530,regions.length*36,topics.length*42),margin=mini?6:18;
 const box=mini?118:Math.min(195,Math.max(148,W*.20)),rightBox=mini?108:box-8;
 const left=margin+box,right=W-margin-rightBox;
 const row=(H-16)/regions.length, bh=Math.min(44,row-7);
 const gy=i=>8+row*(i+.5),ty=i=>15+(H-30)/topics.length*(i+.5);
 const pairs=[];
 for (const [gIndex,g] of regions.entries())for(const [tIndex,t] of topics.entries()){
   const size=base.filter(r=>r.group===g&&r.topic===t).length;
   if(!size)continue;
   const y=gy(gIndex),z=ty(tIndex);
   const a=y+(tIndex-(topics.length-1)/2)*1.5,b=z+(gIndex-(regions.length-1)/2)*1.45;
   const span=right-left;
   const d=`M${left} ${a} C${left+span*.45} ${a} ${right-span*.45} ${b} ${right} ${b}`;
   pairs.push({g,t,size,d,width:Math.max(1.55,Math.min(20,Math.sqrt(size)*2.2))})
 }
 const label=(name,count,x,y,width,height,fill,on,attr,index)=>{
  const ink=on?"#fff":fill;
  const numx=x+width-(mini?9:15),tx=x+(mini?9:14);
  const fs=mini?(name.length>5?12:13):name.length>5?14:15;
  const dotX=attr==="g"?left:right;
  return `<g class="node ${on?"on":""} ${!count?"off":""}" data-${attr}="${index}" tabindex="0" role="button" aria-pressed="${on}" aria-label="${esc(name)}，${count} 篇">
   <rect x="${x}" y="${y-height/2}" width="${width}" height="${height}" rx="9"/>
   <circle cx="${dotX}" cy="${y}" r="${Math.min(9,3+Math.sqrt(count)*.62)}" fill="${fill}" stroke="#faf9f5" stroke-width="2"/>
   <text x="${tx}" y="${y+5}" style="font-size:${fs}px;${attr==="t"?"fill:"+ink:""}">${esc(name)}</text>
   <text class="value" x="${numx}" text-anchor="end" y="${y+5}">${count}</text></g>`;
 }
 const wires=pairs.map((p,i)=>`<path class="wire" data-index="${i}" stroke="${color(p.t)}" d="${p.d}" stroke-width="${p.width}"/>`).join("");
 const targets=pairs.map((p,i)=>`<path class="hit" data-pair="${i}" d="${p.d}" stroke-width="${Math.max(9,p.width)}"/>`).join("");
 const groups=regions.map((g,i)=>label(g,base.filter(r=>r.group===g&&(!topic||r.topic===topic)).length,margin,gy(i),box,bh,"#246463",g===region,"g",i)).join("");
 const cats=topics.map((t,i)=>label(t,base.filter(r=>r.topic===t&&(!region||r.group===region)).length,right,ty(i),rightBox,Math.min(49,H/topics.length-13),color(t),t===topic,"t",i)).join("");
 chart.innerHTML=`<svg viewBox="0 0 ${W} ${H}" aria-label="每條線連接一個地區及一個旅行主題" role="group">${wires}${targets}${groups}${cats}</svg>`;
 function light(g,t){
  $$(".wire").forEach((el,i)=>{
    const p=pairs[i],active=(!g||p.g===g)&&(!t||p.t===t);
    el.style.opacity=!active ? .065 : (g||t) ? .88 : .43;
  });
  $$(".node").forEach(el=>el.classList.toggle("hi",Boolean((g && g===regions[el.dataset.g])||(t && t===topics[el.dataset.t]))));
 }
 light(region,topic);
 for(const el of $$(".node,.hit")){
   const {g,t,pair}=el.dataset;
   const a=pairs[pair],x=a?.g||regions[g]||"",y=a?.t||topics[t]||"";
   el.onpointerenter=()=>light(x,y);
   el.onpointermove=e=>{if(a&&e.pointerType==="mouse")edgeTip(`${x} × ${y}　${a.size} 篇`,e)};
   el.onpointerleave=()=>{light(region,topic);edgeTip("")};
   el.onclick=()=>{
    edgeTip("");
    let newG=a?x:g!==undefined?(x===region?"":x):region;
    let newT=a?y:t!==undefined?(y===topic?"":y):topic;
    if(newG && newT && !base.some(r=>r.group===newG&&r.topic===newT)){
       if(g!==undefined)newT="";else newG="";
    }
    choose(newG,newT);
   };
   el.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();el.onclick()}};
 }
}
function draw(){
 const base=filter(),matching=base.filter(r=>(!region||region===r.group)&&(!topic||topic===r.topic));
 const words=norm(query.value).split(/\s+/).filter(Boolean);
 const score=r=>words.reduce((n,t)=>n+(norm(title(r)).includes(t)?10:norm(r.summary).includes(t)?3:0),0)+(r.flag==="已收錄"?1:r.flag==="部分資料" ? .5 : 0);
 matching.sort((a,b)=>score(b)-score(a)||a.num-b.num);
 const fav=$("#favonly");
 fav.innerHTML=bookmark(only)+"收藏 "+saved.size;fav.setAttribute("aria-pressed",String(only));
 $("#crumbs").innerHTML='<button class="base" id="home">全日本</button>'+[region,topic].map((v,i)=>v?`<span>›</span><button data-remove="${i}">${esc(v)} ×</button>`:"").join("");
 $("#home").onclick=reset;
 $$("[data-remove]").forEach(b=>b.onclick=()=>b.dataset.remove==="0"?choose("",topic):choose(region,""));
 $("#caption").textContent=matching.length+" 篇";
 $("#count").textContent=matching.length;
 const suggestions=["拉麵","溫泉","神社","海鮮丼","合羽橋"];
 $("#quick").innerHTML=(region||topic?`<button class="chip" id="removeFilters">${esc([region,topic].filter(Boolean).join(" · "))} ×</button>`:"")+(query.value?`<button class="chip on" id="clearQ">${esc(query.value)} ×</button>`:suggestions.filter(q=>matching.some(r=>r.text.includes(q))).map(q=>`<button class="chip" data-query="${q}">${q}</button>`).join(""));
 if($("#removeFilters"))$("#removeFilters").onclick=()=>choose("","");
 if($("#clearQ"))$("#clearQ").onclick=()=>{query.value="";draw()};
 results.innerHTML=matching.map(r=>`<article class="record">
 <button class="read" data-open="${r.num}">${meta(r)}<h3>${esc(title(r))}</h3><p>${esc(r.summary)}</p></button>
 <button class="star ${saved.has(r.num)?"saved":""}" data-save="${r.num}" aria-label="收藏 ${num(r)}" aria-pressed="${saved.has(r.num)}">${bookmark(saved.has(r.num))}</button></article>`).join("")||'<div class="empty">搵唔到符合條件嘅筆記。<button class="chip" id="again">查看全部</button></div>';
 if($("#again"))$("#again").onclick=reset;
 results.scrollTop=0;network(base);
}
function openPanel(){
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
 $("#back").textContent=stack.length>1?"← 上一篇":"← 返回圖譜";
}
function show(n){
 const r=byNum.get(n); if(!r)return;
 if(stack.at(-1)!==n)stack.push(n);
 const warns=[...r.issues,...r.changes];
 const caution=r.flag==="歷史資料"?"原帖記錄已結束嘅活動或已結業嘅地方。":r.flag==="待核實"?"店名、位置或其他關鍵資料仍待核實。":"";

 detail.innerHTML=`${meta(r)}<h2>${esc(title(r))}</h2><p>${esc(r.summary)}</p>
 <div class="links">${r.drive?`<a href="${esc(r.drive)}" target="_blank" rel="noopener noreferrer">Drive 筆記及圖片 ↗</a>`:""}${r.link?`<a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(r.platform||"原帖")} 原帖 ↗</a>`:""}
 <button class="chip" data-save="${r.num}">${saved.has(n)?"移除收藏":"加入收藏"}</button></div>
 ${r.area?`<p class="small">摘要地區　${esc(r.area)}</p>`:""}
 ${caution||warns.length?`<div class="callout"><b>${caution||"原帖限制及整理備註"}</b><ul>${warns.map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>`:""}
 <h3>原始關鍵詞與權重</h3>
 <div class="words">${r.terms.slice(0,9).map(([term,weight])=>`<button class="chip" data-query="${esc(term)}">${esc(term)}　${weight.toFixed(2)}</button>`).join("")}</div>
 <details><summary>閱讀完整摘要</summary><pre>${esc(r.note)}</pre></details>
 ${r.sessions.length?`<p class="small">原有未評分主題　${r.sessions.map(esc).join("、")}</p>`:""}
 <h3>相關旅行筆記</h3><p class="small">按共同地區、主題及關鍵詞排列</p>
 ${r.related.map(([i,reasons])=>`<button class="related" data-open="${i}">${num(byNum.get(i))}　${esc(byNum.get(i).title)}<small>${reasons.map(esc).join(" · ")}</small></button>`).join("")}
 <p class="small">出發前請核實開放時間、價錢及預約要求。</p>`;
 openPanel();
}
function about(){
 stack=[];
 detail.innerHTML=`<div class="eng">SIGNAL BUDDIO / JAPAN</div><h2>呢張圖點睇？</h2>
 <p>左邊係地區，右邊係旅行主題。點選地區、主題或連線，就會見到相關筆記。粗線表示有較多筆記，並非路線距離或推薦程度。每篇只計入一個主要分區及一個主題。</p>
 <h3>${sourceCount} 份來源 → ${rows.length} 篇旅行筆記</h3><p>有 ${sourceCount-rows.length} 份來源未收錄，原因列喺來源清單。</p>
 <div class="links"><a href="sources.csv" download>下載完整來源清單</a><a href="graph.html" target="_blank" rel="noopener">開啟引擎原圖 ↗</a></div>
 <h3>原有權重同關係</h3><p>Knowledge Graph Engine 建立咗 ${format(stats.nodes.concept)} 個概念、${stats.nodes.category} 個分類、${stats.nodes.session} 個可評分情境。只有 ${stats.sharedConcepts} 個概念 ID 喺多篇筆記重用。呢個導覽頁另外以地區、主題及同名關鍵詞串連內容，保留原有概念 ID、證據同權重。</p>
 <p>各篇筆記嘅分類、關鍵詞配對同未評分情境如有調整，詳情見整理備註。</p>
 <h3>資料狀態</h3><p>「已收錄」只表示可供瀏覽。「部分資料」表示摘要有缺漏。「待核實」表示店名、地區等有疑問。「歷史資料」包括已結束嘅優惠及已結業景點。資料來自收藏，未有重新查證現況。</p>
 <h3>私隱</h3><p>本頁可以離線使用，按原帖或 Drive 連結先會離開本頁。收藏只保存在目前瀏覽器。${local?"":"此瀏覽器未能永久儲存收藏。"}</p>`;
 openPanel();
}
document.addEventListener("click",e=>{
 const el=e.target.closest("button");
 if(!el)return;
 const {open,save,query:q}=el.dataset;
 if(open)show(+open);
 if(save){
  const id=+save,scroll=results.scrollTop;
  saved.has(id)?saved.delete(id):saved.add(id);
  try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{local=false}
  draw();results.scrollTop=scroll;
  if(dialog.open)show(id);
 }
 if(q){if(dialog.open){dialog.close();region=topic="";status.selectedIndex=0;only=false}query.value=q;draw();if(isSmall())$("aside").scrollIntoView()}
});
$("#close").onclick=()=>dialog.close();
$("#back").onclick=()=>{if(stack.length<2)dialog.close();else{stack.pop();show(stack.at(-1))}};
dialog.onclose=()=>{stack=[]};
$("#favonly").onclick=()=>{only=!only;region=topic=query.value="";status.selectedIndex=0;draw()};
$("#about").onclick=$("#info").onclick=about;
status.onchange=draw;query.oninput=draw;$("#clear").onclick=reset;
new ResizeObserver(()=>network(filter())).observe(chart);
draw();
