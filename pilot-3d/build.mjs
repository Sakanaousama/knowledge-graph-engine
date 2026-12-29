import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=file=>fs.readFileSync(file,'utf8');
const used=['three','d3-force-3d','d3-binarytree','d3-dispatch','d3-octree','d3-quadtree','d3-timer'];
const licenses=used.map(name=>{
  const root=['three','d3-force-3d'].includes(name)?'node_modules':path.resolve(fs.realpathSync('node_modules/d3-force-3d'),'..');
  return name+'\n'+read(path.join(root,name,'LICENSE'));
}).join('\n\n');
const {outputFiles}=await build({
  absWorkingDir:process.cwd(),entryPoints:['./lesson.js'],bundle:true,format:'iife',minify:true,write:false,
  plugins:[{name:'lesson-text',setup(api){
    api.onResolve({filter:/\?text$|^licenses$/},args=>({path:args.path,namespace:'text'}));
    api.onLoad({filter:/.*/,namespace:'text'},args=>({
      loader:'text',contents:args.path==='licenses'?licenses:read(args.path.split('?')[0])
    }));
  }}]
});
const script=outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html=read('index.template.html').replace('/*APP*/',()=>script);
const dest='../dist/3d-step-1';
fs.mkdirSync(dest,{recursive:true});
fs.writeFileSync(dest+'/index.html',html);
console.log('Wrote standalone lesson',dest,Buffer.byteLength(html),'bytes');
