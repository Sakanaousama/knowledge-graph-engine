import program from './lesson.js?text';
import licenses from 'licenses';
import data from './graph-data.json';
import {tints} from './layout.js';

const el=id=>document.getElementById(id);
el('program').textContent=program;
el('licenses').textContent=licenses;
const descriptions={
  home:['由興趣出發','全站 65 個項目，呢度顯示最多項目嘅十個群組。球越大，群組包含嘅項目越多。','搵最粗嘅連線','京都嘅 13 個項目都屬於美食。連到京都嘅紫藍色球同美食嘅綠色大球之間，條線最粗。'],
  tokyo:['東京','四個主題共 15 個獨立項目。一個項目可以同時屬於兩個主題。','點解有呢條線？','橙色文化球同藍色觀賞球共用兩個項目，分別係根津美術館慢遊同淺草散步。'],
  osaka:['大阪美食','一邊係菜式或體驗，另一邊係餐廳或其他美食項目。每條線代表一個分類。','試搵三條線相連嘅橙色球','梅田ニクサカナ同時連到燒肉、海鮮同放題。拉麵同三文治分別形成獨立嘅小組。']
};
function row(target,name,value,color){
  const line=document.createElement('div'),key=document.createElement('span'),count=document.createElement('b');
  if(color){
    const dot=document.createElement('i');
    dot.style.setProperty('--tint',color);key.append(dot);
  }
  key.append(name);count.textContent=value;
  line.className='row';line.append(key,count);target.append(line);
}
export function updateGuide(key,graph,usingGL){
  const [title,hint,heading,example]=descriptions[key];
  for(const tab of document.querySelectorAll('[data-scene]')){
    tab.setAttribute('aria-pressed',String(tab.dataset.scene===key));
  }
  el('title').textContent=title;
  el('status').textContent=graph.nodes.length+' 個節點　·　'+graph.links.length+' 條連線';
  el('hint').textContent=hint;
  el('mode').textContent=(usingGL?'Three.js · WebGL 2':'SVG 平面預覽（瀏覽器未能啟動 WebGL 2）')+'　/　拖動球體或用方向鍵移動';
  const legend=el('legend');
  legend.replaceChildren();
  if(key==='tokyo'){
    for(const n of graph.nodes)row(legend,n.label,n.count+' 項',n.color);
  }else{
    const labels={region:'地區',topic:'主題',dish:'菜式與體驗',item:'餐廳與項目'};
    for(const kind of new Set(graph.nodes.map(n=>n.kind))){
      row(legend,labels[kind],graph.nodes.filter(n=>n.kind===kind).length+' 個',tints[kind]);
    }
  }
  const list=document.createElement('ul');
  for(const {source,target,weight} of graph.links){
    const li=document.createElement('li');
    li.textContent=source.label+' — '+target.label+(key==='osaka'?'':' · '+weight+' 項');
    list.append(li);
  }
  const details=document.createElement('details'),summary=document.createElement('summary');
  summary.textContent='連線清單（'+graph.links.length+'）';
  details.append(summary,list);details.open=key==='tokyo';
  el('pairs').replaceChildren(details);
  const strong=document.createElement('strong');strong.textContent=heading;
  el('sample').replaceChildren(strong,example);
  const edge=data[key].links[0];
  const nodes=data[key].nodes.filter(n=>n.id===edge.source||n.id===edge.target);
  el('example').textContent=JSON.stringify({nodes,links:[edge]},null,2);
}
