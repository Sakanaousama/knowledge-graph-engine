const unclear=/未明|不詳|未知|待核實|待確認|未確認|未能確認|未證實|候選|無法讀取|新舊版本|請先核對|以預訂安排為準|請查當年公告|請向服務商確認/;

// Only the reviewed display name belongs in the query. Never include summaries,
// URLs, user-entered filters or a guessed branch, even for ambiguous records.
export function lookupReason(x,summaries){
  if(!x.name?.trim())return '';
  if(x.warning||[x.name,x.region,x.address,...summaries].some(t=>unclear.test(t||'')))return '資料待核實';
  if(!x.address?.trim()){
    if(x.region==='全國與跨區'&&summaries.some(s=>/連鎖餐廳|分店/.test(s)))return '分店及地址未列明';
    if(x.topics.some(t=>['美食','住宿','觀賞'].includes(t))&&!/手信|比較|散步路線/.test(summaries.join(' ')))return '未列明地址';
  }
  return '';
}

export function lookupLinks(name){
  const q=encodeURIComponent(name);
  return [
    ['Google','https://www.google.com/search?q='+q],
    ['ChatGPT','https://chatgpt.com/?q='+q+'&temporary-chat=true'],
    ['Claude','https://claude.ai/new?q='+q]
  ];
}

export function appendLookups(aside,x,summaries){
  const reason=lookupReason(x,summaries);
  if(!reason)return;
  const section=document.createElement('section');
  section.className='lookups';
  section.setAttribute('aria-label','查證資料');
  section.innerHTML='<div><strong></strong><button type="button" aria-live="polite">複製名稱</button></div><nav aria-label="用項目名稱查證"></nav>';
  section.querySelector('strong').textContent=reason;
  const copy=section.querySelector('button');
  copy.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(x.name);
      copy.textContent='已複製';
    }catch{
      const selection=window.getSelection();
      selection.selectAllChildren(aside.querySelector('h2'));
      copy.textContent='已選取，請手動複製';
    }
  };
  for(const [label,url] of lookupLinks(x.name)){
    const a=document.createElement('a');
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    a.title='用 '+label+' 查證「'+x.name+'」（新分頁）';
    a.setAttribute('aria-label',a.title);
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use=document.createElementNS(svg.namespaceURI,'use');
    use.setAttribute('href','#logo-'+label);
    svg.setAttribute('aria-hidden','true');
    svg.append(use);
    a.append(svg,label);
    section.querySelector('nav').append(a);
  }
  aside.append(section);
}
