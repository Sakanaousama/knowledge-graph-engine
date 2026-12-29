import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=fileURLToPath(new URL('.',import.meta.url));
const read=file=>fs.readFileSync(path.resolve(dir,file),'utf8');
// Reuse only the reviewed data in the public snapshot. Never load local source notes.
const match=read('../docs/index.html').match(/const \{items,src\}=(\{.*\});/);
if(!match)throw new Error('Cannot locate the public snapshot in docs/index.html');
const data=JSON.parse(match[1]);
if(!data.items?.length||!data.src||data.items.some(x=>x.refs.some(id=>!data.src[id])))
  throw new Error('Missing items or public source summaries');

const {outputFiles}=await build({
  absWorkingDir:dir,entryPoints:['explorer.js'],format:'iife',bundle:true,write:false,minify:true,
  plugins:[{name:'public-data',setup(api){
    api.onResolve({filter:/^public-data$/},()=>({path:'data',namespace:'snapshot'}));
    api.onLoad({filter:/.*/,namespace:'snapshot'},()=>({loader:'json',contents:JSON.stringify(data)}));
  }}]
});
const d3=path.dirname(fs.realpathSync(path.join(dir,'node_modules/d3-force-3d')));
const licenses=['three','d3-force-3d','d3-binarytree','d3-dispatch','d3-octree','d3-quadtree','d3-timer'].map(name=>
  name+'\n'+read(path.join(['three','d3-force-3d'].includes(name)?'node_modules':d3,name,'LICENSE'))
).join('\n\n');
const html=read('explorer.html').replace('/*CSS*/',()=>read('explorer.css'))
  .replace('/*APP*/',()=>outputFiles[0].text.replace(/<\/script/gi,'<\\/script'))
  .replace('<!--LICENSE-->',()=>licenses.replaceAll('&','&amp;').replaceAll('<','&lt;'));
const dest=path.resolve(dir,'../dist/3d-explorer');
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(path.join(dest,'index.html'),html);
console.log('Built offline explorer',data.items.length,'items,',Object.keys(data.src).length,'sources');
