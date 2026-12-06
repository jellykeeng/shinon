// One shared intersection. Coordinates use right-hand traffic on every approach.
export function signalState(state, time = 0) {
  if (state.relayFault || !state.greenSent || state.requestedSignal === 'red') return { ew: 'red', ns: 'red' };
  if (state.requestedSignal === 'amber') return { ew: 'amber', ns: 'red' };
  if (time < (state.clearanceUntil || 0)) return { ew: 'red', ns: 'red' };
  return { ew: 'green', ns: 'red' };
}

export function createTrafficModel() {
  const directions = [[1, 0], [-1, 0], [0, -1], [0, 1]];
  const colours = ['#babbaa', '#987c56', '#66858c', '#a96551', '#a1a999', '#505c62'];
  const lanes = directions.map((direction, lane) => ({
    direction, group: direction[0] ? 'ew' : 'ns',
    cars: Array.from({ length: 6 }, (_, i) => ({ s: -116 - i * 65, speed: 0, colour: colours[(i + lane * 2) % colours.length], id: lane * 6 + i }))
  }));
  let passed = 0;
  function update(dt, lights) {
    // Bounded substeps keep stop lines and following distances stable after a tab resumes.
    const count = Math.max(1, Math.ceil(Math.min(dt, .25) / .025));
    const step = Math.min(dt, .25) / count;
    for (let n = 0; n < count; n++) for (const lane of lanes) {
      const ordered = [...lane.cars].sort((a, b) => b.s - a.s);
      let leader = null;
      for (const car of ordered) {
        const previous = car.s;
        const green = lights[lane.group] === 'green';
        // Cars already over the line clear the crossing even after the light changes.
        let limit = !green && car.s <= -115 ? -116 : Infinity;
        if (leader) limit = Math.min(limit, leader.s - 49);
        const room = limit - car.s;
        const target = room < 2 ? 0 : Math.min(57, Math.sqrt(Math.max(0, room) * 50));
        car.speed += Math.max(-95 * step, Math.min(34 * step, target - car.speed));
        car.s = Math.max(car.s, Math.min(limit, car.s + Math.max(0, car.speed) * step));
        if (car.s >= limit - .01) car.speed = 0;
        if (previous <= 110 && car.s > 110) passed++;
        leader = car;
      }
      for (const car of lane.cars) if (car.s > 575) {
        car.s = Math.min(-430, ...lane.cars.filter(other => other !== car).map(other => other.s - 65));
        car.speed = 30;
      }
    }
  }
  return { lanes, update, get passed() { return passed; }, reset() { passed = 0; for (const lane of lanes) lane.cars.forEach((car, i) => { car.s = -116 - i * 65; car.speed = 0; }); } };
}

const palette = {
  ground: '#526055', road: '#303b37', pavement: '#778372', roof: '#b0b9a4',
  front: '#768779', side: '#5f736b', window: '#283e3c', line: '#cbc9ae', grass: '#61775d'
};

export function createTrafficScene() {
  const model = createTrafficModel();
  const heldModel = createTrafficModel();
  const textures = Array.from({ length: 3 }, () => { const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 360; return canvas; });
  let state = { greenSent: false, relayFault: false, requestedSignal: 'red' };
  let last = 0, lastTexture = -1, revision = 0, now = 0;
  const buildings = [
    [-390,-370,120,105,185],[-240,-370,110,105,127],[-382,-232,118,110,94],[-229,-229,99,99,150],
    [132,-370,104,108,175],[270,-370,132,108,112],[133,-230,105,101,78],[272,-230,125,101,156],
    [-390,128,115,113,132],[-235,130,109,103,69],[-391,274,115,125,185],[-235,268,109,127,110],
    [137,134,104,98,70],[272,130,125,113,143],[137,268,108,118,154],[277,275,126,120,89]
  ];
  function paint(canvas, time, camera = 2, poster = false) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#263d38'; ctx.fillRect(0, 0, w, h);
    const scale = Math.max(w / 1120, h / 600) * 1.10;
    const centreX = w * .51 + (camera === 1 ? w * .05 : camera === 3 ? -w * .04 : 0);
    const centreY = h * .47;
    const project = (x, y, z = 0) => [centreX + (x-y)*scale*.91, centreY + (x+y)*scale*.45-z*scale*.93];
    function poly(points, colour, line = '') {
      ctx.beginPath(); points.forEach((p, i) => { const q = project(...p); i ? ctx.lineTo(...q) : ctx.moveTo(...q); }); ctx.closePath();
      ctx.fillStyle = colour; ctx.fill(); if (line) { ctx.strokeStyle = line; ctx.lineWidth = Math.max(.5, scale*.6); ctx.stroke(); }
    }
    function rect(x,y,rw,rh,z,colour) { poly([[x,y,z],[x+rw,y,z],[x+rw,y+rh,z],[x,y+rh,z]],colour); }
    function box(x,y,bw,bd,bh, colours = [palette.roof, palette.front, palette.side], z = 0) {
      poly([[x,y+bd,z],[x+bw,y+bd,z],[x+bw,y+bd,z+bh],[x,y+bd,z+bh]],colours[1]);
      poly([[x+bw,y,z],[x+bw,y+bd,z],[x+bw,y+bd,z+bh],[x+bw,y,z+bh]],colours[2]);
      rect(x,y,bw,bd,z+bh,colours[0]);
    }
    function building(b, index) {
      const [x,y,bw,bd,bh] = b;
      poly([[x+bw,y,0],[x+bw+bh*.7,y+bh*.3,0],[x+bw+bh*.7,y+bd+bh*.3,0],[x+bw,y+bd,0]],'#15241f32');
      const c = index % 3;
      box(x,y,bw,bd,bh,c === 0 ? ['#a3b1a1','#728778','#566c61'] : c === 1 ? ['#bac1ac','#7e8c7d','#63766b'] : ['#91a49a','#627d71','#4f695f']);
      // Broad flat windows and roof details, with no photographic or noisy texture.
      for (let z = 22; z < bh - 14; z += 26) {
        for (let k = 15; k < bw - 13; k += 24) poly([[x+k,y+bd+.1,z],[x+k+10,y+bd+.1,z],[x+k+10,y+bd+.1,z+11],[x+k,y+bd+.1,z+11]],(index+k+z)%5===0?'#c6c1a0':'#3a5249');
        for (let k = 15; k < bd - 13; k += 25) poly([[x+bw+.1,y+k,z],[x+bw+.1,y+k+11,z],[x+bw+.1,y+k+11,z+11],[x+bw+.1,y+k,z+11]],'#30493f');
      }
      box(x+bw*.22,y+bd*.25,bw*.45,bd*.4,7,['#7d9180','#536d5d','#496353'],bh);
      if (bh > 140) box(x+bw*.65,y+bd*.2,3,3,42,['#ced1b6','#526c5e','#405d4e'],bh);
    }
    rect(-850,-850,1700,1700,-3,palette.ground);
    rect(-850,-66,1700,132,0,palette.road);rect(-66,-850,132,1700,.05,palette.road);
    const groundPatches = [[-615,-615,538,538],[77,-615,538,538],[-615,77,538,538],[77,77,538,538]];
    for (const [x,y,rw,rh] of groundPatches) { box(x,y,rw,rh,5,['#7b8777','#65735f','#60705e']); }
    // Kerbs, centre markings, crosswalks and approach-specific stop lines.
    for (const n of [-71,66]) { rect(-700,n,625,5,1,'#aab39b');rect(76,n,624,5,1,'#aab39b');rect(n,-700,5,625,1,'#aab39b');rect(n,76,5,624,1,'#aab39b'); }
    for (let t = -650; t < 650; t += 48) if (Math.abs(t)>125) { rect(t,-1.5,24,3,1,'#c1ba92');rect(-1.5,t,3,24,1,'#c1ba92'); }
    for (let t = -54; t < 55; t += 15) { rect(-94,t,17,7,1,'#b5bdab');rect(77,t,17,7,1,'#b5bdab');rect(t,-94,7,17,1,'#b5bdab');rect(t,77,7,17,1,'#b5bdab'); }
    rect(-113,8,4,48,1,palette.line);rect(109,-56,4,48,1,palette.line);rect(8,109,48,4,1,palette.line);rect(-56,-113,48,4,1,palette.line);
    const lights = signalState(state,time);
    const activeLights = camera === 2 ? lights : { ew:'red',ns:'red' };
    if (state.briefed && camera === 2) { rect(-575,61,1130,1.5,1,'#bea36688'); }
    const visibleModel = camera === 2 ? model : heldModel;
    const items = buildings.map((b,i) => ({ depth:b[0]+b[1]+b[2]+b[3], draw:()=>building(b,i) }));
    for (const lane of visibleModel.lanes) for (const car of lane.cars) {
      const [dx,dy] = lane.direction;
      const x = dx*car.s-dy*24, y = dy*car.s+dx*24;
      const bw = dx ? 30 : 14, bd = dx ? 14 : 30;
      items.push({depth:x+y+20,draw:()=>{
        poly([[x-bw/2+5,y-bd/2+6,1],[x+bw/2+5,y-bd/2+6,1],[x+bw/2+5,y+bd/2+6,1],[x-bw/2+5,y+bd/2+6,1]],'#0b181f6e');
        box(x-bw/2,y-bd/2,bw,bd,9,[car.colour,'#52615a','#344b45'],3);
        box(x-bw*.25,y-bd*.25,bw*.50,bd*.5,5,['#819797','#233c3e','#1b3536'],12);
        if (dx) rect(x+dx*12-2,y-5,3,3,12,'#d8d0ac'); else rect(x-5,y+dy*12-2,3,3,12,'#d8d0ac');
      }});
    }
    for (const [x,y,group] of [[-102,80,'ew'],[80,-102,'ew'],[-82,-102,'ns'],[100,82,'ns']]) items.push({depth:x+y+8,draw:()=>{
      box(x,y,3,3,55,['#a5ae97','#334a3d','#2b4136']);
      const top = project(x+1,y+1,60);
      ctx.fillStyle='#202e28';ctx.fillRect(top[0]-4*scale,top[1]-9*scale,9*scale,24*scale);
      for (const [i,col] of ['red','amber','green'].entries()) { ctx.beginPath();ctx.arc(top[0]+.5*scale,top[1]+(-4+i*7)*scale,2.1*scale,0,Math.PI*2);ctx.fillStyle=activeLights[group]===col?({red:'#c37456',amber:'#d2b667',green:'#adc996'}[col]):'#475747';ctx.fill(); }
    }});
    items.sort((a,b)=>a.depth-b.depth).forEach(item=>item.draw());
    // Subtle atmospheric depth and a lens vignette keep the low-poly scene cohesive.
    const haze=ctx.createLinearGradient(0,0,0,h);haze.addColorStop(0,'#70958f42');haze.addColorStop(.5,'#708b7700');haze.addColorStop(1,'#0f24252b');ctx.fillStyle=haze;ctx.fillRect(0,0,w,h);
    const lens=ctx.createRadialGradient(w*.5,h*.5,w*.15,w*.5,h*.5,w*.72);lens.addColorStop(0,'#0c1c1900');lens.addColorStop(1,'#0c1c1980');ctx.fillStyle=lens;ctx.fillRect(0,0,w,h);
    if (!poster) { ctx.strokeStyle='#d1d3bc09';ctx.lineWidth=1;for(let y=1;y<h;y+=4){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();} }
  }
  return {
    textures, model,
    get revision() { return revision; },
    setState(next) { state=next; revision++; },
    tick(time, reduced = false) {
      now=time;
      const dt=last?Math.min(.12,(time-last)/1000):0;last=time;
      if (!reduced) model.update(dt,signalState(state,time));
      if (time-lastTexture>(reduced?1000:80)) {
        textures.forEach((canvas,index)=>paint(canvas,time,index+1));lastTexture=time;revision++;
      }
    },
    draw(canvas, options = {}) { paint(canvas,now,options.camera||2,!!options.poster); },
    reset() { model.reset();heldModel.reset();last=0;revision++; }
  };
}
