const concreteTextures=new WeakMap();

// Weathered low-resolution concrete, with irregular stains instead of panel tiles.
export function cityConcreteTexture(THREE){
  const cached=concreteTextures.get(THREE.CanvasTexture);
  if(cached)return cached;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d'),data=ctx.createImageData(256,256);
  let seed=8201;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const periodic=(x,y,period,periodY=period)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);const h=(a,b)=>{a=((a%period)+period)%period;b=((b%periodY)+periodY)%periodY;let n=Math.imul(a+17,374761393)^Math.imul(b+31,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};return (h(ix,iy)*(1-u)+h(ix+1,iy)*u)*(1-v)+(h(ix,iy+1)*(1-u)+h(ix+1,iy+1)*u)*v;};
  const soft=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
  for(let y=0;y<256;y++)for(let x=0;x<256;x++){
    const u=x/256,v=y/256;
    const broad=periodic(u*4,v*4,4),wear=periodic(u*11+2.3,v*11+1.7,11),fine=periodic(u*39,v*39,39);
    const blotch=soft(.43,.76,broad*.67+wear*.33);
    const rain=soft(.43,.79,periodic(u*29,v*3.0,29,3))*(.35+.65*periodic(u*7,v*7,7));
    const damp=soft(.52,.78,periodic(u*6+3.1,v*6+.8,6));
    const age=blotch*15+rain*16+damp*9;
    const value=184+(broad-.5)*9+(wear-.5)*7+(fine-.5)*5-age+(random()-.5)*5,i=(y*256+x)*4;
    data.data[i]=value+blotch*2;data.data[i+1]=value-1;data.data[i+2]=value-7-damp*3;data.data[i+3]=255;
  }
  ctx.putImageData(data,0,0);
  // No panel grid, repeated slot atlas or rectangular colour blocks. Broad
  // weathering and thin rain marks are filtered together at viewing distance.
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=THREE.NearestFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;
  concreteTextures.set(THREE.CanvasTexture,texture);
  return texture;
}

export function paintedCityMaterial(THREE,color,map=null,fill=.68){
    const m=new THREE.MeshLambertMaterial({color,map,flatShading:true});
    // A directional painted fill belongs only to city surfaces. The approved
    // station practicals and interior shading remain untouched.
    m.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 cityFillDirection=normalize((viewMatrix*vec4(-.40,.55,.92,0.)).xyz);
        float cityFillFace=.18+.82*max(0.,dot(normal,cityFillDirection));
        outgoingLight+=diffuseColor.rgb*vec3(1.04,.98,.88)*cityFillFace*${fill.toFixed(3)};
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=>`shinon-painted-city-${fill.toFixed(3)}`;
    m.userData.citySurfaceFill=fill;return m;
}

export function createCityMaterials(THREE,{distant=false,texture=cityConcreteTexture(THREE)}={}){
  const material=(color,map,fill)=>paintedCityMaterial(THREE,color,map,fill);
  const walls=[material('#d8cbb5',texture),material('#b8c3c5',texture),material('#d8d5c8',texture)];
  const edge=material('#8c9699',texture,.42),dark=material('#42525d',null,.22),amber=new THREE.MeshBasicMaterial({color:0xc5a16a,toneMapped:false});
  return {walls,edge,dark,amber,material,texture,uvScale:distant?.045:.25};
}
