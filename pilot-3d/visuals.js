import * as THREE from 'three';

export function addLights(scene){
  const sky=new THREE.HemisphereLight(0xffffff,0xc8dbf4,1.38);
  const key=new THREE.DirectionalLight(0xfffaf0,2.4);
  const rim=new THREE.DirectionalLight(0xe0fbff,2.1);
  key.position.set(-5,7,4);
  rim.position.set(4,-3,-4);
  scene.add(sky,key,rim);
}
function curve(edge){
  const point=n=>new THREE.Vector3(n.x,n.y,n.z);
  const a=point(edge.source),b=point(edge.target);
  const mid=a.clone().lerp(b,.5);
  const bend=new THREE.Vector3(a.y-b.y,b.x-a.x,0).multiplyScalar(.10);
  return new THREE.QuadraticBezierCurve3(a,mid.add(bend),b);
}
function thickness(weight){return .75+.44*Math.sqrt(weight)}
export function drawLink(scene,edge,key){
  const path=curve(edge);
  const tube=new THREE.TubeGeometry(path,32,thickness(edge.weight),8,false);
  const ink=new THREE.MeshBasicMaterial({color:key==='tokyo'?0x527c76:0x83a9a4});
  const mesh=new THREE.Mesh(tube,ink);
  scene.add(mesh);
  return mesh;
}
export function moveLink(mesh,edge){
  mesh.geometry.dispose();
  mesh.geometry=new THREE.TubeGeometry(curve(edge),32,thickness(edge.weight),8,false);
}

// An orthographic camera preserves the apparent size of objects at different depths.
export function fitCamera(camera,nodes,w,h){
  const min=k=>Math.min(...nodes.map(n=>n[k]-n.radius));
  const max=k=>Math.max(...nodes.map(n=>n[k]+n.radius));
  const pad=nodes.length===4?52:32;
  const units=Math.max((max('x')-min('x')+pad*2)/w,(max('y')-min('y')+pad*2)/h);
  const x=(min('x')+max('x'))/2,y=(min('y')+max('y'))/2;
  camera.left=x-w*units/2;camera.right=x+w*units/2;
  camera.top=y+h*units/2;camera.bottom=y-h*units/2;
  camera.updateProjectionMatrix();
  return [camera.left,-camera.top,w*units,h*units].join(' ');
}

// The fallback uses the same computed positions in browsers without WebGL 2.
export function flatView(stage,{nodes,links},box){
  let svg=stage.querySelector('svg');
  if(!svg){
    svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    stage.append(svg);
  }
  svg.setAttribute('viewBox',box);
  const lines=links.map(e=>{
    const {v0:a,v1:m,v2:b}=curve(e);
    return '<path d="M'+a.x+' '+(-a.y)+' Q'+m.x+' '+(-m.y)+' '+b.x+' '+(-b.y)+'" fill="none" stroke="#7c9a96" stroke-width="'+2*thickness(e.weight)+'"/>';
  });
  const circles=nodes.map((n,i)=>{
    const attrs='cx="'+n.x+'" cy="'+(-n.y)+'"';
    return '<radialGradient id="g'+i+'" cx=".32" cy=".23" r=".8"><stop stop-color="white"/><stop offset=".28" stop-color="'+n.color+'"/><stop offset="1" stop-color="'+n.color+'" stop-opacity=".78"/></radialGradient>'+
      (nodes.length===4?'<circle '+attrs+' r="'+(n.radius+32)+'" opacity=".18" fill="'+n.color+'"/>':'')+
      '<circle '+attrs+' r="'+n.radius+'" fill="url(#g'+i+')"/>';
  });
  svg.innerHTML=lines.concat(circles).join('');
}
