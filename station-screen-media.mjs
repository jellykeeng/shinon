import {mainFilmScreen} from './station-archive-data.mjs?v=48';

export function createScreenMedia(THREE,screens){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=508;
  const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearFilter;
  texture.magFilter=THREE.LinearFilter;texture.generateMipmaps=false;
  let active=false,hover=-1,film=null,previous=0,dirty=true,filmFrame=-1,lastPaint=-1000;

  const displays=screens.map(screen=>{
    const isFilm=screen.index===mainFilmScreen;
    const uniforms={archiveImage:{value:texture},archiveAmount:{value:0},screenHover:{value:0},cctvFrame:{value:0},cctvChannel:{value:screen.index}};
    screen.mesh.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.fragmentShader='uniform sampler2D archiveImage;\nuniform float archiveAmount;\nuniform float screenHover;\nuniform float cctvFrame;\nuniform float cctvChannel;\n'+shader.fragmentShader;
      const filmGlass=`
        vec2 glass = (vMapUv-0.5)*2.0;
        vec2 lens = 0.5 + 0.5 * glass * (0.98 + 0.02 * dot(glass,glass));
        vec3 archival = texture2D(archiveImage,lens).rgb;
        float shade = 1.0 - 0.09 * dot(glass,glass);
        vec2 streak = vec2(glass.y-0.61-0.19*glass.x,glass.x+0.37);
        float reflection = exp(-dot(streak*streak,vec2(9.0,1.5)));
        archival = archival * shade + vec3(0.026,0.030,0.023) * reflection;
        float scan = 1.0 - 0.025 * step(0.65,fract(vMapUv.y*254.0));
        diffuseColor.rgb = mix(diffuseColor.rgb,archival*scan,archiveAmount);
      `;
      const cameraGrain=`
        vec2 grainCell = floor(vMapUv * vec2(384.0,256.0));
        vec2 grainOffset = vec2(cctvFrame + cctvChannel * 37.0, cctvFrame * 0.47);
        vec3 grainSeed = fract(vec3(grainCell.xyx + grainOffset.xyx) * 0.1031);
        grainSeed += dot(grainSeed, grainSeed.yzx + 33.33);
        float grain = fract((grainSeed.x + grainSeed.y) * grainSeed.z) - 0.5;
        float cctvScan = 1.0 - 0.021 * step(0.63, fract(vMapUv.y * 198.0));
        float luma = dot(diffuseColor.rgb, vec3(0.2126,0.7152,0.0722));
        diffuseColor.rgb = diffuseColor.rgb * vec3(0.97,1.0,0.98) * cctvScan
          + grain * (0.006 + 0.026 * clamp(luma,0.0,0.5));
      `;
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        ${isFilm?filmGlass:cameraGrain}
        float edge = min(min(vMapUv.x,1.0-vMapUv.x),min(vMapUv.y,1.0-vMapUv.y));
        float frame = (1.0-smoothstep(0.007,0.013,edge))*screenHover;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(0.35,0.47,0.30),frame*0.85);
      `);
    };
    screen.mesh.material.customProgramCacheKey=()=>isFilm?'shinon-film-glass-v48':'shinon-cctv-v48';
    return {index:screen.index,isFilm,uniforms};
  });

  function paintFilm(time){
    const media=film?.media,hasFrame=film?.powered&&media.readyState>=2;
    if(film?.powered&&!hasFrame&&filmFrame>=0)return;
    const frame=hasFrame?media.currentTime:-1;
    if(!dirty&&(filmFrame===frame||hasFrame&&time-lastPaint<32))return;
    ctx.fillStyle='#151d1c';ctx.fillRect(0,0,canvas.width,canvas.height);
    if(hasFrame&&!film.native){
      try{ctx.drawImage(media,0,0,canvas.width,canvas.height);}
      catch{film.useNative();}
    }
    lastPaint=time;filmFrame=frame;dirty=false;texture.needsUpdate=true;
  }

  return {
    set({open=active,hovered=hover,filmPlayer=film}={}){
      if(filmPlayer!==film||open!==active)dirty=true;
      film=filmPlayer;active=open;hover=hovered;
    },
    update(time,{immediate=false}={}){
      const dt=previous?Math.min(80,time-previous):16;previous=time;
      const speed=immediate?1:1-Math.exp(-dt/165),frame=immediate?0:Math.floor(time/78)%512;
      for(const {index,isFilm,uniforms} of displays){
        if(isFilm)uniforms.archiveAmount.value+=((active?1:0)-uniforms.archiveAmount.value)*speed;
        uniforms.screenHover.value+=((index===hover?1:0)-uniforms.screenHover.value)*speed;
        uniforms.cctvFrame.value=frame;
      }
      if(active)paintFilm(time);
    }
  };
}
