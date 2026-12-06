import {getRoadParapetCuts} from './city-road-network.mjs?v=27';
// Continuous road sections: neighbouring cross-sections share exact positions.
// Curves are never assembled from separated rotated boxes.
export function appendCityRoadMeshes(THREE,root,network,{walls,edge,dark,uvScale},{distant,box,loft}){
  const buckets=new Map(),slab=distant?1.45:.34;
  const asphalt=distant?dark:walls[1].clone();
  if(!distant){asphalt.name='Road asphalt';asphalt.color.setHex(0x60686b);}
  const edgePaint=distant?null:new THREE.MeshLambertMaterial({name:'Road edge paint',color:0xc4c1ac,flatShading:true});
  const lanePaint=distant?null:new THREE.MeshLambertMaterial({name:'Road centre paint',color:0xb49d63,flatShading:true});
  function tri(m,a,b,c){
    let data=buckets.get(m);if(!data){data={p:[],uv:[]};buckets.set(m,data);}
    const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]);
    const n=[Math.abs(ab[1]*ac[2]-ab[2]*ac[1]),Math.abs(ab[2]*ac[0]-ab[0]*ac[2]),Math.abs(ab[0]*ac[1]-ab[1]*ac[0])],axis=n.indexOf(Math.max(...n));
    for(const p of [a,b,c]){data.p.push(...p);data.uv.push((axis===0?p[2]:p[0])*uvScale,(axis===1?p[2]:p[1])*uvScale);}
  }
  const quad=(m,a,b,c,d)=>{tri(m,a,b,c);tri(m,a,c,d);};
  function frames(points){return points.map((p,i)=>{const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],length=Math.hypot(b[0]-a[0],b[2]-a[2]);return {p,right:[-(b[2]-a[2])/length,0,(b[0]-a[0])/length]};});}
  function ribbon(points,width,height,offset,m,underside=m,topMaterial=m){
    if(points.length<2)return;
    const rings=frames(points).map(({p,right})=>{
      const x=right[0]*width*.5,z=right[2]*width*.5,y=p[1]+offset;
      return [[p[0]-x,y+height*.5,p[2]-z],[p[0]+x,y+height*.5,p[2]+z],[p[0]-x,y-height*.5,p[2]-z],[p[0]+x,y-height*.5,p[2]+z]];
    });
    for(let i=0;i<rings.length-1;i++){
      const a=rings[i],b=rings[i+1];quad(topMaterial,a[0],a[1],b[1],b[0]);quad(underside,a[2],b[2],b[3],a[3]);quad(m,a[0],b[0],b[2],a[2]);quad(m,a[1],a[3],b[3],b[1]);
    }
    const a=rings[0],b=rings.at(-1);quad(m,a[0],a[2],a[3],a[1]);quad(m,b[0],b[1],b[3],b[2]);
  }
  function pathData(points){const distances=[0];for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));return {points,distances,total:distances.at(-1)};}
  function at(path,d){
    d=Math.max(0,Math.min(path.total,d));let i=1;while(i<path.distances.length-1&&path.distances[i]<d)i++;
    const a=path.points[i-1],b=path.points[i],t=(d-path.distances[i-1])/(path.distances[i]-path.distances[i-1]);return a.map((v,k)=>v+(b[k]-v)*t);
  }
  function subpath(path,start,end){const result=[at(path,start)];for(let i=1;i<path.points.length-1;i++)if(path.distances[i]>start+1e-6&&path.distances[i]<end-1e-6)result.push(path.points[i]);result.push(at(path,end));return result;}
  function distanceAt(path,p){
    let best=Infinity,result=0;
    for(let i=1;i<path.points.length;i++){
      const a=path.points[i-1],d=path.points[i].map((v,k)=>v-a[k]),den=d.reduce((s,v)=>s+v*v,0),t=Math.max(0,Math.min(1,d.reduce((s,v,k)=>s+(p[k]-a[k])*v,0)/den)),q=a.map((v,k)=>v+d[k]*t),error=Math.hypot(...q.map((v,k)=>v-p[k]));
      if(error<best){best=error;result=path.distances[i-1]+t*(path.distances[i]-path.distances[i-1]);}
    }return result;
  }
  const roadById=new Map(network.roads.map(r=>[r.id,r])),geometricCuts=getRoadParapetCuts(network);
  let movedSupports=0,skippedSupports=0;
  function supportClear(p,own){
    for(const road of network.roads){
      if(road===own)continue;
      for(let i=1;i<road.points.length;i++){
        const a=road.points[i-1],b=road.points[i],dx=b[0]-a[0],dz=b[2]-a[2],den=dx*dx+dz*dz;
        const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[2]-a[2])*dz)/den));
        const y=a[1]+(b[1]-a[1])*t;
        if(y+slab*.5+.7< -12||y-slab*.5>=p[1]-1.65)continue;
        if(Math.hypot(p[0]-a[0]-dx*t,p[2]-a[2]-dz*t)<road.width*.5+(2.8+Math.max(0,p[1])*.035)*.58)return false;
      }
    }return true;
  }
  for(const road of network.roads){
    const path=pathData(road.points);
    ribbon(road.points,road.width,slab,0,walls[1],edge,asphalt);
    ribbon(road.points,road.width*.58,distant?.55:.24,-slab*.72,edge);
    const cuts=network.joins.filter(j=>j.road===road.id||j.parent===road.id).map(j=>{
      const center=distanceAt(path,j.point),w=Math.max(roadById.get(j.road).width,roadById.get(j.parent).width),radius=w*.85+1.4;
      return [Math.max(0,center-radius),Math.min(path.total,center+radius)];
    }).concat(geometricCuts.filter(c=>c.road===road.id).map(c=>[c.start,c.end])).sort((a,b)=>a[0]-b[0]);
    const merged=[];for(const cut of cuts){const last=merged.at(-1);if(last&&cut[0]<=last[1])last[1]=Math.max(last[1],cut[1]);else merged.push(cut.slice());}
    const clear=[];let cursor=0;for(const cut of merged){if(cut[0]>cursor+.02)clear.push([cursor,cut[0]]);cursor=Math.max(cursor,cut[1]);}if(cursor<path.total-.02)clear.push([cursor,path.total]);
    for(const interval of clear){
      const points=subpath(path,...interval),sections=frames(points);
      for(const side of [-1,1]){
        const offsetPoints=sections.map(({p,right})=>[p[0]+right[0]*side*road.width*.46,p[1],p[2]+right[2]*side*road.width*.46]);
        ribbon(offsetPoints,distant?.17:.09,distant?.44:.24,slab*.5+(distant?.22:.12),walls[2]);
        if(edgePaint){
          const laneEdge=sections.map(({p,right})=>[p[0]+right[0]*side*road.width*.37,p[1],p[2]+right[2]*side*road.width*.37]);
          ribbon(laneEdge,.024,.002,slab*.5+.009,edgePaint);
        }
      }
      if(lanePaint&&road.kind!=='ramp'){
        const [start,end]=interval;
        for(let at=Math.ceil(start/2.1)*2.1;at+1.05<end;at+=2.1){
          ribbon(subpath(path,at,at+1.05),.027,.002,slab*.5+.01,lanePaint);
        }
      }
    }
    // Every visible deck has its own continuous support line, including ramps.
    for(let d=4;d<path.total;d+=distant?30:12){
      let p=at(path,d);
      if(distant&&!supportClear(p,road)){
        const alternate=[3,-3,6,-6].map(offset=>at(path,Math.max(1,Math.min(path.total-1,d+offset)))).find(q=>supportClear(q,road));
        if(!alternate){skippedSupports++;continue;}p=alternate;movedSupports++;
      }
      const top=p[1]-slab*.5-.35;
      if(distant){const pierWidth=2.8+Math.max(0,top)*.035;loft(p[0],p[2],pierWidth,pierWidth*.82,[[-12,1.15],[top-2.2,.62],[top,.62]],walls[1],.08);const cap=box(road.width+.8,.65,2.45,p[0],p[1]-slab*.5-.25,p[2],walls[2]),center=distanceAt(path,p),a=at(path,center-.2),b=at(path,center+.2);cap.rotation.y=Math.atan2(a[0]-b[0],a[2]-b[2]);}
      else{box(.62,p[1]+12,.70,p[0],(p[1]-12)/2-.25,p[2],walls[1]);box(road.width+.18,.30,.95,p[0],p[1]-slab*.5-.15,p[2],edge);}
    }
  }
  // A slight continuous junction plate covers overlapping lane footprints; its
  // top uses the same world UVs as both roads. Parapets open at every merge.
  for(const join of network.joins){
    const parent=roadById.get(join.parent),child=roadById.get(join.road),p=join.point,w=Math.max(parent.width,child.width)*1.12;
    const path=pathData(parent.points),center=distanceAt(path,p),a=at(path,center-.2),b=at(path,center+.2),L=Math.hypot(b[0]-a[0],b[2]-a[2]),dx=(b[0]-a[0])/L,dz=(b[2]-a[2])/L;
    ribbon([[p[0]-dx*w,p[1]+.012,p[2]-dz*w],[p[0]+dx*w,p[1]+.012,p[2]+dz*w]],w,slab,0,walls[1],edge,asphalt);
  }
  let triangles=0;
  for(const [material,data]of buckets){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(data.p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(data.uv,2));g.computeVertexNormals();g.computeBoundingSphere();const mesh=new THREE.Mesh(g,material);mesh.name='Continuous viaduct surface / connected junctions';root.add(mesh);triangles+=data.p.length/9;}
  return {triangles,roads:network.roads.length,joins:network.joins.length,continuousSections:true,junctionParapetOpenings:true,movedSupports,skippedSupports,lowerRoadSupportClearance:distant};
}
