import {batchAsset} from './ai-terminal.mjs?v=27';

const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
const hash=(x,z)=>{let n=Math.imul(x,374761393)+Math.imul(z,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
function noise(x,z){const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a),v=smooth(z-b);return (hash(a,b)*(1-u)+hash(a+1,b)*u)*(1-v)+(hash(a,b+1)*(1-u)+hash(a+1,b+1)*u)*v;}
export function fieldHeight(x,z){
  // The original station footing and window landing stay perfectly level.
  const edge=smooth((Math.hypot(x,z)-23)/55);
  return -.50+edge*((noise(x/76,z/76)-.5)*4.4+(noise(x/27,z/27)-.5)*.8);
}

export function createStationLandscape(THREE){
  const root=new THREE.Group();root.name='Station meadow / worn track and low wind-cut grasses';
  let seed=7821;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const textureCanvas=document.createElement('canvas');textureCanvas.width=textureCanvas.height=256;
  const ctx=textureCanvas.getContext('2d'),pixels=ctx.createImageData(256,256);
  // Broad painted patches underneath sparse blade marks, rather than square noise.
  for(let z=0;z<256;z++)for(let x=0;x<256;x++){
    const a=x/256*Math.PI*2,b=z/256*Math.PI*2;
    const patch=Math.sin(a+Math.sin(b)*.8)*7+Math.cos(b*2+Math.sin(a))*4+Math.sin(a*4+b*3)*2;
    const grain=(random()-.5)*9,i=(z*256+x)*4;
    pixels.data[i]=148+patch+grain;pixels.data[i+1]=154+patch+grain;pixels.data[i+2]=115+patch*.8+grain;pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  for(let n=0;n<2400;n++){
    const x=random()*256,y=random()*256,dry=random()>.65;
    ctx.strokeStyle=dry?'#c0b78e50':'#67744f48';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+1+random()*2,y-2-random()*4);ctx.stroke();
  }
  const map=new THREE.CanvasTexture(textureCanvas);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.magFilter=THREE.NearestFilter;map.minFilter=THREE.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=4;
  const mat=new THREE.MeshLambertMaterial({color:0xd6dbc4,map,vertexColors:true,flatShading:true});
  const xs=[-2400,-1600,-1050,-650,-420,-280,-180,...Array.from({length:31},(_,i)=>-120+i*8),180,280,420,650,1050,1600,2400];
  const zs=[-2400,-1650,-1150,-820,-610,-450,-330,...Array.from({length:46},(_,i)=>-280+i*8),120,220,400];
  const positions=[],uvs=[],colours=[],indices=[];
  for(const z of zs)for(const x of xs){
    positions.push(x,fieldHeight(x,z),z);uvs.push(x/17,z/17);
    const n=noise(x/38,z/38),dry=noise(x/95+8,z/95-3),c=new THREE.Color().setRGB(.83+n*.15,.86+n*.13,.80+dry*.15);
    colours.push(c.r,c.g,c.b);
  }
  for(let z=0;z<zs.length-1;z++)for(let x=0;x<xs.length-1;x++){const a=z*xs.length+x,b=a+xs.length;indices.push(a,b,b+1,a,b+1,a+1);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const ground=new THREE.Mesh(geometry,mat);ground.name='Continuous rolling meadow / no checkerboard field panels';ground.receiveShadow=true;root.add(ground);

  // A lightly worn service track begins at the real north window, then meanders.
  const track={p:[],c:[]},profile=[-1,-.78,-.42,0,.42,.78,1],alpha=[0,.20,.54,.38,.54,.20,0];
  const center=z=>smooth((-z-8)/25)*(Math.sin((-z-8)/45)*6.4+Math.sin((-z-8)/19)*.65);
  const vertex=(x,z,a)=>{track.p.push(x,fieldHeight(x,z)+.025,z);track.c.push(.54,.49,.36,a);};
  for(let n=0;n<106;n++){
    const za=-7.2-n*1.8,zb=za-1.8,wa=1.55+(noise(za*.15,4)-.5)*.5,wb=1.55+(noise(zb*.15,4)-.5)*.5;
    for(let k=0;k<profile.length-1;k++){
      const pts=[[center(za)+profile[k]*wa,za,alpha[k]],[center(zb)+profile[k]*wb,zb,alpha[k]],[center(zb)+profile[k+1]*wb,zb,alpha[k+1]],[center(za)+profile[k+1]*wa,za,alpha[k+1]]];
      for(const i of [0,1,2,0,2,3])vertex(pts[i][0],pts[i][1],pts[i][2]*smooth((200+pts[i][1])/25));
    }
  }
  const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.Float32BufferAttribute(track.p,3));tg.setAttribute('color',new THREE.Float32BufferAttribute(track.c,4));tg.computeVertexNormals();
  const path=new THREE.Mesh(tg,new THREE.MeshLambertMaterial({vertexColors:true,transparent:true,opacity:.86,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}));path.name='Faded dirt and twin wheel ruts / feathered edges';root.add(path);

  const tufts={p:[],c:[]},grassPalette=['#68774d','#83905e','#a39e72','#747c53'].map(c=>new THREE.Color(c));
  for(let n=0;n<1600;n++){
    const z=-9-random()*165,x=(random()-.5)*(34+(-z)*1.1),trackDistance=Math.abs(x-center(z));
    if(Math.abs(x)<10&&z>-10||trackDistance<1.50||noise(x/7,z/7)<.53)continue;
    const y=fieldHeight(x,z)+.01,h=.18+random()*.32,c=grassPalette[n%4];
    for(let blade=0;blade<4;blade++){
      const a=random()*Math.PI,offset=(random()-.5)*.13,bx=x+offset,bz=z+(random()-.5)*.13,w=.012+random()*.017,dx=Math.cos(a)*w,dz=Math.sin(a)*w,lean=.04+random()*.09,H=h*(.65+random()*.5);
      const baseA=[bx-dx,y,bz-dz],baseB=[bx+dx,y,bz+dz],midA=[bx-dx*.60+lean*.48,y+H*.60,bz-dz*.6],midB=[bx+dx*.6+lean*.48,y+H*.60,bz+dz*.6],tip=[bx+lean,y+H,bz-.025];
      for(const point of [baseA,baseB,midB,baseA,midB,midA,midA,midB,tip]){tufts.p.push(...point);tufts.c.push(...c.toArray());}
    }
  }
  const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(tufts.p,3));gg.setAttribute('color',new THREE.Float32BufferAttribute(tufts.c,3));gg.computeVertexNormals();
  const grasses=new THREE.Mesh(gg,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,flatShading:true}));grasses.name='Batched sparse grass clumps / four tapered blades per clump';root.add(grasses);
  const stones=new THREE.Group();root.add(stones);const stoneMat=new THREE.MeshLambertMaterial({color:0x969789,flatShading:true}),stoneGeo=new THREE.IcosahedronGeometry(1,0);
  for(let n=0;n<105;n++){
    const z=-10-random()*120,x=center(z)+(random()>.5?1:-1)*(1.65+random()*14),r=.07+random()*.19;
    const stone=new THREE.Mesh(stoneGeo,stoneMat);stone.position.set(x,fieldHeight(x,z)+r*.20,z);stone.scale.set(r*1.5,r*.45,r);stone.rotation.y=random()*6.28;stones.add(stone);
  }
  batchAsset(THREE,stones);stones.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=true;}});
  root.userData={terrain:'continuous height and colour field',groundTriangles:indices.length/3,grassClumps:tufts.p.length/108,serviceTrack:true,clearWindowLanding:true};
  return root;
}
