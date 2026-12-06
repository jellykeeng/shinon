    const metre = 2.7;
    const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const unit = a => { const length=Math.hypot(...a)||1; return a.map(x=>x/length); };
    const bound = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
    const viewAxes = forward => {
      const across=unit(cross(forward,[0,0,1]));
      return [across,cross(across,forward),forward];
    };
    const sectionX=[-.136,7.49],sectionZ=[-.17,8.24];
    function actorKey(actor) {
      const p=actor.player;
      return [actor.role,p.x,p.y,p.z,actor.yaw,Math.round(actor.phase*8),actor.gait].join(":");
    }
    const keyDirection = unit([-.55,-.72,.96]);
    const sunAxes = viewAxes(keyDirection.map(x=>-x));
    const identity = () => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
    function multiply(a,b) {
      const c=new Float32Array(16);
      for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
        c[4*j+i]=a[i]*b[4*j]+a[4+i]*b[4*j+1]+a[8+i]*b[4*j+2]+a[12+i]*b[4*j+3];
      }
      return c;
    }
    function point(m,x,y,z) {
      return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]];
    }
    function pose(rig,phase,gait,sliding) {
      const matrices=[];
      const breath=Math.sin(phase*1.1)*gait*.012;
      function joint(i) {
        if(matrices[i]) return matrices[i];
        const {name,parent,pivot}=rig.joints[i];
        const side=name.endsWith(".L")?1:-1;
        const stride=Math.sin(phase)*gait*side;
        let angle=0, lift=0;
        if(name.startsWith("upper_leg"))angle=-stride*.35+(sliding?.22:0);
        else if(name.startsWith("shin"))angle=Math.max(0,-stride)*.40-(sliding?.22:0);
        else if(name.startsWith("foot"))angle=stride*.11;
        else if(name.startsWith("upper_arm"))angle=stride*.28+(sliding?1.20:0);
        else if(name.startsWith("forearm"))angle=Math.max(0,stride)*.17+(sliding?.20:0);
        else if(name==="hips")lift=breath;
        const m=identity(), c=Math.cos(angle),s=Math.sin(angle),y=pivot[1],z=pivot[2];
        m[5]=c;m[6]=s;m[9]=-s;m[10]=c;
        m[13]=y-y*c+z*s;m[14]=z-y*s-z*c+lift;
        return matrices[i]=parent<0?m:multiply(joint(parent),m);
      }
      const buffer=new Float32Array(256);
      for(let i=0;i<16;i++)buffer.set(joint(i),i*16);
      return buffer;
    }
export async function createScene(canvas,fallback,media,traffic) {
      media={STATION_MESH:'./assets/station/station.mesh',SKYLINE:'./assets/skyline.webp',FIELD_CITY:'./assets/station.webp',ROOM_FALLBACK:'./assets/room-fallback.webp',...media};
      const asset=await (await fetch("./assets/station/scene.json")).json();
      const embedded=document.querySelector("#station-mesh-inline");
      let raw;
      if(embedded) {
        const binary=atob(embedded.textContent.trim());
        raw=new Uint8Array(binary.length);
        for(let i=0;i<binary.length;i++)raw[i]=binary.charCodeAt(i);
        raw=raw.buffer;
      } else {
        const response=await fetch(media.STATION_MESH);
        if(!response.ok)throw new Error("The station mesh could not be loaded.");
        raw=await response.arrayBuffer();
      }
      const vertices=new Float32Array(raw);
      if(vertices.length!==asset.vertices*asset.stride)throw new Error("Incomplete station mesh.");
      const viewport=canvas.parentElement;
      const black=[0,0,0];
      const corners=sectionX.flatMap(x=>[-.06,4.98].flatMap(y=>sectionZ.map(z=>[x,y,z])));
      function extents(basis) {
        return basis.map(axis=>{
          const values=corners.map(v=>dot(axis,v));
          const min=Math.min(...values),max=Math.max(...values);
          return [(min+max)/2,max-min];
        });
      }
      const shadowBounds=extents(sunAxes);
      const cityMaterial=m=>m.kind==="skyline"||m.kind==="fieldcity";
      const activePart=(g,state)=>!g.part||g.part===(state.windowOpen?"open":"closed");
      let eyeX=2.8;
      const tangent=Math.tan(65*Math.PI/360),near=.08,far=90;
      let width=1,height=1,pixelRatio=1,cameraZ=6.75,eyeY=-1.65,revision=0,softwareMode=false;
      function projection(basis,center,scales) {
        const [a,b,c]=basis,[sx,sy,sz]=scales;
        return new Float32Array([
          a[0]*sx,b[0]*sy,c[0]*sz,0,a[1]*sx,b[1]*sy,c[1]*sz,0,a[2]*sx,b[2]*sy,c[2]*sz,0,
          -center[0]*sx,-center[1]*sy,-center[2]*sz,1
        ]);
      }
      function cameraMatrix() {
        const sy=1/tangent,sx=sy*height/width;
        const a=(far+near)/(far-near),b=-2*far*near/(far-near);
        return new Float32Array([
          sx,0,0,0, 0,0,a,1, 0,sy,0,0,
          -eyeX*sx,-cameraZ*sy,b-a*eyeY,-eyeY
        ]);
      }
      function project([x,y,z]) {
        const depth=y-eyeY,focal=height/(2*tangent);
        return {x:width/2+(x-eyeX)*focal/depth,y:height/2-(z-cameraZ)*focal/depth,d:depth};
      }
      function setCamera(z) { cameraZ=z; }
      function root(actor) {
        const c=Math.cos(actor.yaw),s=Math.sin(actor.yaw),p=actor.player;
        return new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,p.x,p.y,p.z,1]);
      }
      function resize(w,h) {
        const nextWidth=Math.max(1,w),nextHeight=Math.max(1,h);
        const maxWidth=softwareMode?1280:2560;
        const ratio=Math.min(Math.max(1,window.devicePixelRatio||1),1.75,maxWidth/nextWidth);
        if(width===nextWidth&&height===nextHeight&&pixelRatio===ratio&&revision)return;
        width=nextWidth;height=nextHeight;pixelRatio=ratio;
        eyeX=!softwareMode&&width/height<.8?3.4:2.8;
        eyeY=-Math.min(1.65,2.5/(tangent*width/height));
        for(const target of [canvas,fallback]) {
          target.width=Math.round(width*pixelRatio);
          target.height=Math.round(height*pixelRatio);
        }
        revision++;
      }

      function webgl() {
        if(new URLSearchParams(location.search).get("view")==="still")throw new Error("Still preview selected.");
        const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false});
        if(!gl)throw new Error("WebGL is not available.");
        const skin=String.raw`
          attribute vec3 aPosition,aNormal;
          attribute vec2 aUV;
          attribute float aJoint;
          uniform mat4 uView,uRoot,uLight,uBones[16];
          uniform bool uSkinned;
          varying highp vec3 vWorld,vNormal;
          varying highp vec2 vUV;
          varying highp vec4 vLight;
          void main() {
            mat4 m=uRoot;
            if(uSkinned)m=m*uBones[int(aJoint+.5)];
            vec4 w=m*vec4(aPosition,1.);
            vWorld=w.xyz;
            vNormal=mat3(m)*aNormal;
            vUV=aUV;
            vLight=uLight*w;
            gl_Position=uView*w;
          }`;
        const mainFragment=String.raw`
          precision highp float;
          varying highp vec3 vWorld,vNormal;
          varying highp vec2 vUV;
          varying highp vec4 vLight;
          uniform sampler2D uAlbedo,uShadow;
          uniform vec4 uColor;
          uniform vec3 uEmission,uKey,uEye;
          uniform vec2 uClip;
          uniform float uRough,uMetal,uMode,uIntensity;
          uniform bool uTextured,uTile,uGlass,uCast;
          vec3 linearize(vec3 c) {
            return mix(c/12.92,pow((c+vec3(.055))/1.055,vec3(2.4)),step(vec3(.04045),c));
          }
          float lit() {
            vec3 p=vLight.xyz*.5+.5;
            if(!uCast||p.x<.003||p.y<.003||p.x>.997||p.y>.997||p.z>1.)return 1.;
            float z=p.z-.0024;
            float sum=0.;
            for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++) {
              vec2 d=texture2D(uShadow,p.xy+vec2(float(i),float(j))*.00081).rg;
              sum+=step(z,d.x+d.y/255.);
            }
            return sum/9.;
          }
          void main() {
            if(vWorld.z<uClip.x||vWorld.z>uClip.y)discard;
            vec3 n=normalize(vNormal);
            if(!gl_FrontFacing)n=-n;
            vec2 uv=uTile?fract(vUV):vUV;
            vec3 tex=uTextured?linearize(texture2D(uAlbedo,uv).rgb):vec3(1.);
            vec3 base=uColor.rgb*tex;
            vec3 view=normalize(uEye-vWorld);
            if(uMode>.5&&uMode<2.5) {
              vec3 display=tex;
              if(uMode<1.5)display*=vec3(.83,1.,1.09)*(.97+.03*sin(vUV.y*280.))*uIntensity;
              else display*=vec3(.95,1.,1.07)*1.07;
              gl_FragColor=vec4(pow(clamp(display,0.,1.),vec3(.45455)),1.);
              return;
            }
            if(uGlass) {
              float edge=pow(1.-abs(dot(n,view)),2.);
              gl_FragColor=vec4(vec3(.39,.57,.61),uColor.a*(.35+.38*edge));
              return;
            }
            float upFacing=max(0.,n.z),skyFacing=max(0.,n.y);
            float city=smoothstep(.7,4.85,vWorld.y);
            vec3 bounce=vec3(.15,.20,.225)+vec3(.075,.09,.09)*upFacing+vec3(.075,.12,.15)*city*(.4+.6*skyFacing);
            float floorBase=clamp(floor(vWorld.z/2.7),0.,2.)*2.7;
            vec3 lampPoint=vec3(.28,2.96,floorBase+2.31)-vWorld;
            float lamp=2.40/(1.+dot(lampPoint,lampPoint)*.62)*(.55+.45*max(0.,dot(n,normalize(lampPoint))));
            bounce+=lamp*vec3(1.,.73,.39);
            // Emission comes from the existing CRT bank, not an added room light.
            vec3 crtPoint=vec3(4.47,3.1,floorBase+1.38)-vWorld;
            float crt=step(5.3,floorBase)*1.25/(1.+dot(crtPoint,crtPoint)*1.1);
            bounce+=crt*vec3(.36,.66,.73);
            float diffuse=max(0.,dot(n,uKey));
            float visibility=lit();
            vec3 sun=vec3(.79,.70,.53)*diffuse*(.13+.87*visibility);
            vec3 h=normalize(view+uKey);
            float spec=pow(max(0.,dot(n,h)),mix(55.,5.,uRough))*visibility*diffuse;
            float fabric=1.;
            float floorDistance=max(0.,vWorld.z-floorBase);
            float wallDistance=max(0.,min(min(vWorld.x,5.6-vWorld.x),4.8-vWorld.y));
            float contact=1.-.40*exp(-wallDistance*3.2)*exp(-floorDistance*3.0);
            vec3 color=base*fabric*contact*(bounce+sun)*(1.-.14*uMetal)+spec*mix(vec3(.036),base*.65,uMetal)+uEmission*.44;
            color=vec3(1.)-exp(-1.50*color);
            color=mix(vec3(dot(color,vec3(.2126,.7152,.0722))),color,1.08);
            gl_FragColor=vec4(pow(clamp(color,0.,1.),vec3(.45455)),uColor.a);
          }`;
        const shadowFragment=String.raw`
          precision highp float;
          varying highp vec3 vWorld;
          uniform vec2 uClip;
          void main() {
            if(vWorld.z<uClip.x||vWorld.z>uClip.y)discard;
            float z=gl_FragCoord.z*255.;
            gl_FragColor=vec4(floor(z)/255.,fract(z),0.,1.);
          }`;
        function program(fragment,uniforms) {
          const p=gl.createProgram();
          for(const [type,src] of [[gl.VERTEX_SHADER,skin],[gl.FRAGMENT_SHADER,fragment]]) {
            const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
            if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
            gl.attachShader(p,s);
          }
          gl.linkProgram(p);
          if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
          return {
            p, loc:Object.fromEntries(uniforms.map(n=>[n,gl.getUniformLocation(p,n==="uBones"?"uBones[0]":n)])),
            attributes:[["aPosition",3,0],["aNormal",3,12],["aUV",2,24],["aJoint",1,32]].map(([n,c,o])=>[gl.getAttribLocation(p,n),c,o])
          };
        }
        const common=["uView","uRoot","uLight","uBones","uSkinned","uClip"];
        const main=program(mainFragment,[...common,"uAlbedo","uShadow","uColor","uEmission","uKey","uEye","uRough","uMetal","uMode","uIntensity","uTextured","uTile","uGlass","uCast"]);
        const shadow=program(shadowFragment,common);
        const vertexBuffer=gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
        const empty=identity();
        function bind(pass) {
          gl.useProgram(pass.p);gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);
          for(const [location,n,offset] of pass.attributes)if(location>=0){
            gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,n,gl.FLOAT,false,36,offset);
          }
        }
        let loadedTextures=0;
        const textureLoads=[];
        function texture(url) {
          const id=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,id);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([230,232,222,255]));
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          if(url) {
            const im=new Image();
            const ready=new Promise(resolve=>{
              im.onload=()=>{
                gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,id);
                gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
                loadedTextures++;
                resolve();
              };
              im.onerror=()=>resolve();
            });
            textureLoads.push(ready);
            im.src=url;
          }
          return id;
        }
        const plain=texture();
        const tiles=Object.fromEntries(Object.entries(asset.textures).map(([k,v])=>[k,texture(v)]));
        const feeds=traffic.textures.map(()=>texture());
        let trafficRevision=-1;
        const skyline=texture(media.SKYLINE),fieldcity=texture(media.FIELD_CITY);
        const size=1536,shadowTex=gl.createTexture();
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadowTex);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        const depth=gl.createRenderbuffer(),shadowFB=gl.createFramebuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
        gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,shadowTex,0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
        const shadowReady=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        const isScreen=m=>m.kind.startsWith("feed");
        const solid=g=>!asset.materials[g.mat].blend;
        const casts=g=>solid(g)&&!cityMaterial(asset.materials[g.mat]);
        const glDraw=g=>gl.drawArrays(gl.TRIANGLES,g.start,g.count);
        const light=projection(sunAxes,shadowBounds.map(([mid])=>mid),shadowBounds.map(([,span])=>1.83/span));
        let previousShadow="",previousFrame="";
        function position(pass,body=null) {
          const u=pass.loc;
          gl.uniform1i(u.uSkinned,body?1:0);
          gl.uniformMatrix4fv(u.uRoot,false,body?.root||empty);
          if(body)gl.uniformMatrix4fv(u.uBones,false,body.bones);
        }
        const draw=(actors,state)=>{
          const movement=state.windowOpen+":"+actors.map(actorKey).join("/");
          if(trafficRevision!==traffic.revision) {
            traffic.textures.forEach((source,index)=>{
              gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,feeds[index]);
              gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
            });
            trafficRevision=traffic.revision;
          }
          const frameKey=[revision,cameraZ.toFixed(4),movement,state.channel,state.moving,state.requestedSignal,trafficRevision,loadedTextures].join(":");
          if(previousFrame===frameKey)return;
          previousFrame=frameKey;
          const groups=asset.static.filter(g=>activePart(g,state));
          const bodies=actors.map(actor=>{
            const rig=asset.operators[actor.role];
            return {rig,root:root(actor),bones:pose(rig,actor.phase,actor.gait,!!actor.player.slide)};
          });
          const camera=cameraMatrix();
          gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(true);
          if(shadowReady&&movement!==previousShadow) {
            previousShadow=movement;
            gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFB);gl.viewport(0,0,size,size);
            gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
            bind(shadow);
            gl.uniformMatrix4fv(shadow.loc.uView,false,light);gl.uniform2fv(shadow.loc.uClip,sectionZ);
            position(shadow);groups.filter(casts).forEach(glDraw);
            for(const body of bodies){position(shadow,body);body.rig.groups.forEach(glDraw);}
            gl.bindFramebuffer(gl.FRAMEBUFFER,null);
          }
          gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.08,.09,.08,1.);
          gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
          bind(main);
          const u=main.loc;
          gl.uniformMatrix4fv(u.uView,false,camera);gl.uniformMatrix4fv(u.uLight,false,light);
          gl.uniform2fv(u.uClip,sectionZ);gl.uniform3fv(u.uKey,keyDirection);
          gl.uniform3fv(u.uEye,[eyeX,eyeY,cameraZ]);
          gl.uniform1i(u.uShadow,1);gl.uniform1i(u.uAlbedo,0);
          gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadowTex);
          gl.uniform1i(u.uCast,shadowReady?1:0);
          function material(g) {
            const m=asset.materials[g.mat],screen=isScreen(m),city=cityMaterial(m);
            const mode=screen?1:city?2:m.kind==="cloth"?3:0;
            const index=screen?Number(m.kind.slice(-1))-1:-1;
            const tex=screen?feeds[index]:city?(m.kind==="fieldcity"?fieldcity:skyline):tiles[m.texture];
            gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex||plain);
            gl.uniform1i(u.uTextured,tex?1:0);gl.uniform1i(u.uTile,mode===0?1:0);
            gl.uniform1i(u.uGlass,m.kind==="glass"?1:0);
            gl.uniform4fv(u.uColor,m.color);
            let emission=m.emit||black;
            if(g.mask===2&&g.mat===19&&state.requestedSignal==="green"&&!state.relayFault)emission=[.23,.46,.15];
            if(g.mask===2&&g.mat===20&&state.requestedSignal==="red")emission=[.4,.06,.03];
            gl.uniform3fv(u.uEmission,emission);
            gl.uniform1f(u.uMetal,m.metal);gl.uniform1f(u.uRough,m.rough);
            gl.uniform1f(u.uMode,mode);
            gl.uniform1f(u.uIntensity,index===state.channel-1?1.17:.92);
            glDraw(g);
          }
          position(main);groups.filter(solid).forEach(material);
          for(const body of bodies){position(main,body);body.rig.groups.forEach(material);}
          position(main);
          gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
          groups.filter(g=>!solid(g)).forEach(material);
          gl.depthMask(true);
        };
        draw.ready=Promise.all(textureLoads);
        return draw;
      }

      async function fallbackRenderer() {
        const context=fallback.getContext("2d");
        const image=new Image();
        image.src=media.ROOM_FALLBACK;
        await image.decode();
        let previous="";
        return ()=>{
          const progress=bound((6.75-cameraZ)/.45,0,12);
          const key=[revision,progress.toFixed(3)].join(":");
          if(key===previous)return;
          previous=key;
          const a=Math.floor(progress),b=Math.min(12,a+1),blend=progress-a;
          const ratio=fallback.width/fallback.height;
          const sw=Math.min(960,540*ratio),sh=Math.min(540,960/ratio);
          function paint(index,opacity) {
            const x=(index%4)*960+(960-sw)/2,y=Math.floor(index/4)*540+(540-sh)/2;
            context.globalAlpha=opacity;
            context.drawImage(image,x,y,sw,sh,0,0,fallback.width,fallback.height);
          }
          paint(a,1);
          if(blend>.001)paint(b,blend);
          context.globalAlpha=1;
        };
      }
      let render;
      async function useSoftware(){
        softwareMode=true;
        resize(width,height);
        const draw=await fallbackRenderer();
        canvas.hidden=true;fallback.hidden=false;viewport.dataset.renderer="software";
        render=draw;
      }
      try { render=webgl();await render.ready;viewport.dataset.renderer="webgl"; }
      catch(error) { console.info("Station software renderer",error.message);await useSoftware(); }
      canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();render=()=>{};useSoftware().catch(console.error);});
      return {resize,setCamera,project,draw(actors,state){render(actors,state);}};
    }

