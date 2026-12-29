import {forceSimulation,forceLink,forceManyBody,forceX,forceY,forceZ,forceCollide} from 'd3-force-3d';

// Starting positions for the first camera view, in graph-data.json node order.
// They are layout hints only. All actual edges and counts come from v0.6.
const seeds={
  home:[[0,0,16],[181,64,32],[-82,175,10],[49,165,-9],[-191,15,20],
    [-14,-161,8],[289,-44,0],[135,-144,-12],[-292,128,-8],[-162,-143,12]],
  tokyo:[[161,-7,11],[-58,-54,9],[-216,42,-9],[28,111,5]],
  osaka:[[-211,53,11],[-91,124,-7],[-272,-25,3],[9,22,20],[-76,-75,11],
    [82,-67,-4],[276,-77,4],[187,-144,-9],[289,28,2],[-128,-160,3],
    [73,165,2],[180,128,18],[-215,-151,-5],[282,169,-3]]
};
export const tints={region:'#5066bd',topic:'#068976',dish:'#078773',item:'#e27b43',
  美食:'#088e7e',文化:'#d76530',購物:'#9351b2',觀賞:'#4977d6'};

export function layout(key,data){
  const nodes=data.nodes.map((n,i)=>{
    const [x,y,z]=seeds[key][i]??[i*12,0,0];
    const radius=key==='tokyo'?26+19*Math.sqrt(n.count):
      key==='home'?14+8.6*Math.sqrt(n.count):n.kind==='item'?21:18+10*Math.sqrt(n.count);
    const color=tints[key==='tokyo'?n.label:n.kind]??tints.topic;
    return {...n,x,y,z,start:[x,y,z],radius,color};
  });
  // forceLink replaces IDs with node references. Leave the source JSON untouched.
  const links=data.links.map(e=>({...e}));
  const spring=forceLink(links).id(n=>n.id)
    .distance(e=>e.source.radius+e.target.radius+(key==='tokyo'?49:73))
    .strength(.095);
  const simulation=forceSimulation(nodes,3).stop()
    .force('links',spring)
    .force('repel',forceManyBody().strength(-115))
    .force('space',forceCollide(n=>n.radius+13))
    .force('x',forceX(n=>n.start[0]).strength(.38))
    .force('y',forceY(n=>n.start[1]).strength(.38))
    .force('z',forceZ(n=>n.start[2]).strength(.42));
  // Compute a settled snapshot before drawing. No animation loop in Step 1.
  simulation.tick(180);
  return {nodes,links};
}
