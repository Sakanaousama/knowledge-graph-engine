import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=fileURLToPath(new URL('.',import.meta.url));
const read=file=>fs.readFileSync(path.resolve(dir,file),'utf8');
const pages=process.argv.includes('--pages');
// Both targets use only the reviewed public snapshot. Never read the local notes.
const data=JSON.parse(read('public-data.json'));
if(!data.items?.length||!data.src||data.items.some(x=>x.refs.some(id=>!data.src[id])))
  throw new Error('Missing items or public source summaries');
if(Object.values(data.src).some(x=>Object.keys(x).length!==1||typeof x.summary!=='string')||
   /drive\.google|docs\.google|signal\.group|file:\/\/|[A-Z]:[\\/]+Users[\\/]/i.test(JSON.stringify(data)))
  throw new Error('Unexpected fields or non-public references in the public snapshot');

const {outputFiles}=await build({
  absWorkingDir:dir,entryPoints:['explorer.js'],format:'iife',bundle:true,write:false,minify:true,
  // Escape shader line breaks to preserve their whitespace across Git checkouts.
  supported:{'template-literal':false},
  define:{DEFAULT_VIEW:JSON.stringify(pages?'home':'sights')}
});
const d3=path.dirname(fs.realpathSync(path.join(dir,'node_modules/d3-force-3d')));
const licenses=['three','d3-force-3d','d3-binarytree','d3-dispatch','d3-octree','d3-quadtree','d3-timer'].map(name=>
  name+'\n'+read(path.join(['three','d3-force-3d'].includes(name)?'node_modules':d3,name,'LICENSE'))
).join('\n\n');
const html=read('explorer.html')
  .replace('<!--SITE-->',pages?'<a class="dev" href="/">項目首頁</a>':'<span class="dev">3D 開發版</span>')
  .replace('/*CSS*/',()=>read('explorer.css'))
  .replace('/*APP*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replace('<!--LICENSE-->',()=>licenses.replaceAll('&','&amp;').replaceAll('<','&lt;'));
const dest=path.resolve(dir,pages?'../docs':'../dist/3d-explorer');
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(path.join(dest,'index.html'),html);
console.log(pages?'Built Pages explorer':'Built offline explorer',data.items.length,'items,',Object.keys(data.src).length,'sources');
