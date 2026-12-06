import {batchAsset} from './ai-terminal.mjs?v=27';
import {createCityMaterials} from './city-surfaces.mjs?v=65';
import {buildCityRoadNetwork} from './city-road-network.mjs?v=27';
import {appendCityRoadMeshes} from './city-road-mesh.mjs?v=46';
import {clearCityRoadCorridors} from './city-road-clearance.mjs?v=27';
import {createRemoteDistricts} from './city-districts.mjs?v=27';
export {addOvercastSky} from './city-sky.mjs?v=65';

// One architectural language for the city streets and the outpost's distant skyline.
export const CITY_FOG=0xaebac7;
export function createMetropolis(THREE,{distant=false,texture}={}){
  const root=new THREE.Group();root.name='SHINON metropolis / concrete crowns and layered viaducts';
  let seed=3907;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  // Retain the existing district positions after separating texture generation.
  for(let n=0;n<32;n++)random();
  const {walls,edge,dark,amber,material,uvScale}=createCityMaterials(THREE,{distant,texture});
  const geometries=new Map();
  function box(w,h,d,x,y,z,m=walls[0],parent=root){const key=[w,h,d].join(':');let g=geometries.get(key);if(!g){g=new THREE.BoxGeometry(w,h,d);const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;for(let i=0;i<p.count;i++){const a=Math.abs(n.getX(i))>.5?p.getZ(i):p.getX(i),b=Math.abs(n.getY(i))>.5?p.getZ(i):p.getY(i);uv.setXY(i,a*uvScale,b*uvScale);}geometries.set(key,g);}const o=new THREE.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;}
  // Eight clipped corners give concrete faces a readable edge without smoothing
  // away the low polygon silhouette. Every ring is structural geometry.
  function loft(x,z,w,d,levels,m,cut=.15,parent=root){
    const data=[],uvs=[];
    const ring=([y,sx,sz=sx])=>{const W=w*sx/2,D=d*sz/2,C=Math.min(W,D)*cut*2;return [[-W+C,y,-D],[W-C,y,-D],[W,y,-D+C],[W,y,D-C],[W-C,y,D],[-W+C,y,D],[-W,y,D-C],[-W,y,-D+C]];};
    const weatherU=Math.sin(x*.73+z*.41)*13.1,weatherV=Math.cos(x*.39-z*.21)*17.9;
    const rings=levels.map(ring),tri=(a,b,c)=>{const ab=b.map((v,i)=>v-a[i]),ac=c.map((v,i)=>v-a[i]),n=[Math.abs(ab[1]*ac[2]-ab[2]*ac[1]),Math.abs(ab[2]*ac[0]-ab[0]*ac[2]),Math.abs(ab[0]*ac[1]-ab[1]*ac[0])],axis=n.indexOf(Math.max(...n));for(const p of [a,b,c]){data.push(...p);uvs.push((axis===0?p[2]:p[0])*uvScale+weatherU,(axis===1?p[2]:p[1])*uvScale+weatherV);}};
    for(let n=0;n<rings.length-1;n++)for(let j=0;j<8;j++){const k=(j+1)%8,a=rings[n][j],b=rings[n][k],c=rings[n+1][k],d=rings[n+1][j];tri(a,c,b);tri(a,d,c);}
    for(let j=0;j<8;j++){const k=(j+1)%8;tri([0,levels[0][0],0],rings[0][j],rings[0][k]);tri([0,levels.at(-1)[0],0],rings.at(-1)[k],rings.at(-1)[j]);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(data,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.computeVertexNormals();const o=new THREE.Mesh(g,m);o.position.set(x,0,z);parent.add(o);return o;
  }
  function crown(x,z,h,w,d,m){
    const neck=h-w*.38-2.4;
    // Reference silhouette: a straight concrete shaft, broad four-sided flare,
    // one flat rim and small stepped service blocks. Corners are only clipped.
    loft(x,z,w,d,[[-12,.42],[neck-.35,.42],[neck,.43]],m,.05);
    loft(x,z,w,d,[[neck,.43],[h-2.7,.99],[h-2.35,1.02],[h-2.0,1.02]],m,.035);
    loft(x,z,w,d,[[h-2.0,.94],[h-1.76,.94]],edge,.035);
    loft(x,z,w,d,[[neck-.32,.445],[neck,.445]],edge,.05);
    loft(x-w*.09,z,w*.44,d*.43,[[h-1.76,1],[h-.78,1]],m,.045);
    loft(x+w*.20,z-d*.07,w*.19,d*.22,[[h-1.76,1],[h-.32,1]],m,.04);
    // Low rooftop equipment replaces the repeated rebar-like aerials.
    box(w*.16,.38,d*.20,x-w*.23,h-1.48,z+d*.20,edge);
    if(distant){for(let y=4;y<neck-2;y+=6)for(const side of [-1,1])box(w*.055,.30,.045,x+side*w*.11,y,z+d*.211,dark);}
    if(!distant)for(const side of [-1,1]){box(.055,Math.max(.3,neck*.76),.055,x+side*w*.105,neck*.41-1,z+d*.181,edge);for(let k=0;k<3;k++)box(.045,.10,.014,x+side*w*.31,h-2.40+k*.21,z+d*.497,dark);}
  }
  function portal(x,z,h,w,d,m,turn=false){
    const parent=new THREE.Group();parent.position.set(x,0,z);parent.rotation.y=turn?Math.PI/2:0;root.add(parent);
    const shape=new THREE.Shape();shape.moveTo(-w*.5,-12);shape.lineTo(w*.5,-12);shape.lineTo(w*.5,h-3.3);shape.lineTo(w*.35,h-1.7);shape.lineTo(-w*.35,h-1.7);shape.lineTo(-w*.5,h-3.3);shape.closePath();
    const hole=new THREE.Path(),inner=w*.255,shoulder=h-4.2;
    hole.moveTo(-inner,-12);hole.lineTo(-inner,shoulder);hole.lineTo(-inner+.48,shoulder+.78);hole.lineTo(inner-.48,shoulder+.78);hole.lineTo(inner,shoulder);hole.lineTo(inner,-12);hole.closePath();shape.holes.push(hole);
    const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:!distant,bevelSize:.065,bevelThickness:.065,bevelSegments:1,steps:1,curveSegments:distant?2:3});g.translate(0,0,-d/2);
    const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*uvScale,uv.getY(i)*uvScale);
    const o=new THREE.Mesh(g,m);parent.add(o);
    loft(0,0,w,d,[[h-1.65,.77],[h-1.22,.70]],edge,.20,parent);
    for(const side of [-1,1])loft(side*w*.39,0,w*.20,d*1.12,[[-12,1],[h-3.4,.76]],m,.23,parent);
    box(w*.15,.32,d*.32,0,h-1.10,0,edge,parent);
  }
  function spire(x,z,h,w,d,m){
    // Broad vertical façades and measured setbacks replace the pointed rockets.
    const variation=distant?(Math.sin(x*1.71+z*.39)+1)*.5:.5;
    const shoulder=distant?.55+variation*.24:.70,upper=distant?.84+variation*.12:.91;
    loft(x,z,w,d,[[-12,1],[h*shoulder-2,1]],m,.065);
    loft(x,z,w,d,[[h*shoulder-2.32,1.02],[h*shoulder-2,1.02]],edge,.065);
    loft(x-w*.06,z+d*.03,w,d,[[h*shoulder-2,.77],[h*upper-2,.77]],m,.065);
    loft(x-w*.11,z+d*.02,w,d,[[h*upper-2,.48],[h*1.055-2,.48]],m,.055);
    loft(x+w*.20,z-d*.12,w*.25,d*.30,[[h*shoulder-2,1],[h*.98-2,1]],m,.05);
    box(w*.19,.32,d*.24,x-w*.11,h*1.055-1.84,z,edge);
    if(!distant){for(const side of [-1,1]){box(.055,h*.63,.055,x+side*w*.39,h*.30-1.2,z+d*.48,edge);for(let k=0;k<Math.floor(h*.63/.85);k++)box(.06,.19,.018,x+side*w*.24,.55+k*.85,z+d*.503,dark);}}
    if(distant&&z>-100)for(let y=3;y<Math.min(h*.70-3,32);y+=4.2)for(const side of [-1,0,1])box(w*.15,.30,.045,x+side*w*.255,y,z+d*.502,dark);

  }
  function terrace(x,z,h,w,d,m){
    // Low industrial plinths break up the fringe and make tall shafts legible.
    loft(x,z,w,d,[[-12,1],[h*.66,1]],m,.055);
    loft(x-w*.12,z+d*.09,w*.71,d*.69,[[h*.66,1],[h*.90,1]],m,.055);
    loft(x+w*.18,z-d*.08,w*.30,d*.34,[[h*.66,1],[h,1]],m,.045);
    loft(x,z,w,d,[[h*.64,1.015],[h*.67,1.015]],edge,.055);
    for(let y=3;y<h*.61;y+=4.6)for(let n=-1;n<=1;n++)
      box(w*.13,.28,.045,x+n*w*.27,y,z+d*.502,dark);
  }
  // Keep each complete building together while reserving the real viaduct
  // corridors. Gathering into zero-offset groups preserves the original RNG,
  // geometry, texture phases and initial district positions.
  const buildingGroups=[];
  function gatherBuilding(fn,type){return(...args)=>{
    const previous=new Set(root.children),group=new THREE.Group();
    fn(...args);
    for(const child of [...root.children])if(!previous.has(child))group.add(child);
    group.name=`City ${type} / ${buildingGroups.length}`;
    group.userData.cityBuilding={id:buildingGroups.length,type,origin:[args[0],args[1]],height:args[2],width:args[3],depth:args[4],landmark:false};
    root.add(group);buildingGroups.push(group);return group;
  };}
  crown=gatherBuilding(crown,'crown');portal=gatherBuilding(portal,'portal');spire=gatherBuilding(spire,'spire');terrace=gatherBuilding(terrace,'terrace');
  let districtMetadata=null;
  if(distant){
    const layout=createRemoteDistricts();districtMetadata=layout.metadata;
    const builders={crown,spire,terrace};
    for(const b of layout.buildings){
      const g=builders[b.type](b.x,b.z,b.h,b.w,b.d,walls[b.material]);
      Object.assign(g.userData.cityBuilding,{landmark:b.landmark,district:b.district??-1});
    }
  }else{
  // A clear foreground junction, then an expanding metropolis instead of four enclosing blocks.
  portal(0,-44,19.0,7.0,2.5,walls[0]);
  const landmarks=distant?[[-60,-20,58,30],[-10,-50,73,34],[52,-25,76,36],[118,-76,85,34],[-122,-84,72,30],[20,-145,91,34]]:[[-10.3,-13.5,18.2,8.4],[11.5,-13.5,21,9.5],[-8.8,-27,25.0,8.8],[12,-34,29,10],[-20,4,25,9],[23,2,26,9.6]];
  for(const [x,z,h,w]of landmarks)crown(x,z,h,w,w*.82,walls[Math.abs(Math.round(x))%3]).userData.cityBuilding.landmark=true;
  let buildingCount=6;
  const rows=distant?[-18,-34,-55,-79,-108,-142,-182,-228]:[-16,-28,-42,-59,-79,-102,-129],cols=distant?[-210,-183,-157,-134,-112,-92,-73,-56,-40,-25,-10,7,23,40,58,77,98,121,147,176,208]:[-106,-89,-73,-58,-44,-31,-19,-7,7,19,31,44,58,73,89,106];
  for(let row=0;row<rows.length;row++)for(let col=0;col<cols.length;col++){
    let x=cols[col]+(random()-.5)*3,z=rows[row]+(random()-.5)*3;
    for(const roadX of [-34,-12,16,39])if(Math.abs(x-roadX)<4.4)x=roadX+(x<roadX?-4.4:4.4);
    for(const roadZ of [-19,-39,-66,-103])if(Math.abs(z-roadZ)<4.3)z=roadZ+(z<roadZ?-4.3:4.3);
    if(row===0&&Math.abs(x)<13)continue;
    if(distant&&landmarks.some(([lx,lz,,lw])=>Math.abs(x-lx)<lw*.58&&Math.abs(z-lz)<8))continue;
    const depth=row/(rows.length-1),h=distant?34+random()*26+depth*27:13+random()*13+depth*18,w=distant?8.0+random()*5.0:3.2+random()*2.5+depth*.6,d=distant?6+random()*4:3.2+random()*2.6,m=walls[(col+row)%3],kind=(col+row*3)%6;
    if(kind===0)crown(x,z,h*1.02,w*1.25,d*1.2,m);else if(kind===3&&!distant)portal(x,z,h*.80,w*1.55,d*.70,m,Boolean(col%2));else spire(x,z,h*.95,w*.79,d*.80,m);
    if(row<4&&col%3===0)spire(x+w*.65,z+d*.58,h*.48,w*.34,d*.38,walls[(col+row+1)%3]);
    buildingCount++;
  }
  for(const side of [-1,1])for(let row=0;row<(distant?0:4);row++)for(let col=0;col<5;col++){
    const x=side*(19+col*13+(row%2)*4),z=(row===0?8.5:12+row*9),h=14+random()*18,w=3.5+random()*2.5,m=walls[(row+col)%3];
    if((row+col)%3===0)crown(x,z,h,w,w*.83,m);else spire(x,z,h*.96,w*.81,w*.86,m);buildingCount++;
  }
  }
  let buildingCount=buildingGroups.length;
  const roadNetwork=buildCityRoadNetwork(THREE,{distant});
  root.updateMatrixWorld(true);
  const roadClearance=clearCityRoadCorridors(THREE,buildingGroups,roadNetwork,{distant});
  buildingCount=roadClearance.retainedBuildings;
  const roadMesh=appendCityRoadMeshes(THREE,root,roadNetwork,{walls,edge,dark,uvScale},{distant,box,loft});
  if(!distant){
    const paint=material('#d8ddd9'),glazing=material('#3a4d59'),front=new THREE.MeshBasicMaterial({color:0xa1bec7,toneMapped:false}),rear=new THREE.MeshBasicMaterial({color:0xb87567,toneMapped:false});
    for(const road of roadNetwork.roads.filter(r=>r.kind==='expressway')){const [a,b]=road.points,w=road.width;for(const side of [-1,1])for(let n=0;n<7;n++){
      const g=new THREE.Group();g.position.set(-25+n*.78+(side>0?0:28),a[1]+.16,a[2]+side*w*.23);g.rotation.y=side>0?0:Math.PI;root.add(g);
      box(.57,.10,.25,0,.09,0,paint,g);box(.33,.13,.21,-.015,.195,0,glazing,g);box(.20,.025,.18,-.04,.267,0,paint,g);box(.013,.022,.19,.288,.10,0,front,g);box(.013,.020,.18,-.288,.10,0,rear,g);
    }}
  }

  batchAsset(THREE,root);root.userData={language:'Broad four-sided inverted pyramids / unequal stepped skyscrapers / low terraced districts / layered viaducts',silhouetteFamilies:3,frontExpresswayLayers:roadNetwork.metadata.frontalExpresswayLayers??0,curvedRamps:2,distant,buildingCount,districts:districtMetadata,roadNetwork:roadNetwork.metadata,roadMesh,roadClearance,highwaySpans:roadNetwork.roads.length,rooftopNeedles:false,parapets:distant,facadeUvScale:uvScale,highwayLevels:roadNetwork.metadata.levels.map(l=>l.y),depth:distant?1229:150};
  return root;
}

