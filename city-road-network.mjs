/* Declarative viaduct centre lines. Y is the shared deck centre, not its top.
 * The intersection/vehicles in retro-renderer remain a separate traffic model.
 * All finite ends are either joined to another deck or beyond the visible city.
 */

const copy = p => p.slice();
const add = (p, direction, distance) => p.map((v, i) => v + direction[i] * distance);
const length = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const smoothGrade = t => t * t * t * (10 + t * (-15 + t * 6));

function rampPoints(start, end, startDirection, endDirection, segments = 72) {
  // Flat overlapping lead-ins lie on the parent centre lines. The first/last
  // sampled segments therefore match the parent's tangent exactly, including Y.
  const lead = 3;
  const a = add(start, startDirection, lead);
  const d = add(end, endDirection, -lead);
  const handle = Math.min(30, Math.hypot(d[0] - a[0], d[2] - a[2]) * .25);
  const b = add(a, startDirection, handle);
  const c = add(d, endDirection, -handle);
  const points = [copy(start), add(start, startDirection, lead / 2), a];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments, s = 1 - t;
    points.push([
      s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0],
      a[1] + (d[1] - a[1]) * smoothGrade(t),
      s * s * s * a[2] + 3 * s * s * t * b[2] + 3 * s * t * t * c[2] + t * t * t * d[2]
    ]);
  }
  points.push(add(end, endDirection, -lead / 2), copy(end));
  return points;
}

function buildDistantRoadNetwork() {
  // Three inhabited corridors turn from the sides into the city. There is no
  // full-width fence of parallel expressways along the station-facing edge.
  const roads=[],joins=[],byId=new Map(),horizonZ=-1800;
  function append(id,kind,width,points){const r={id,kind,width,points};roads.push(r);byId.set(id,r);return r;}
  function curve(a,b,c,d,n=48){const points=[];for(let i=0;i<=n;i++){const t=i/n,s=1-t;points.push(a.map((v,k)=>s*s*s*v+3*s*s*t*b[k]+3*s*t*t*c[k]+t*t*t*d[k]));}return points;}
  function arterial(id,width,y,side,bend,finish){
    const start=[side*1350,y,bend[1]],a=[bend[0],y,bend[1]],d=[finish[0],y,finish[1]];
    const b=[a[0]-side*210,y,a[2]],c=[d[0],y,d[2]+155];
    append(id,'arterial',width,[start,...curve(a,b,c,d),[d[0],y,horizonZ]]);
  }
  arterial('lower-corridor',4.8,12,-1,[-230,4],[76,-390]);
  arterial('middle-corridor',4.2,42,1,[308,-174],[-54,-635]);
  arterial('upper-corridor',4.2,79,-1,[-306,-60],[152,-970]);
  function location(id,segment,t){const r=byId.get(id),a=r.points[segment],b=r.points[segment+1];return a.map((v,k)=>v+(b[k]-v)*t);}
  function tangent(id,segment){const r=byId.get(id),a=r.points[segment],b=r.points[segment+1],l=length(a,b);return a.map((v,k)=>(b[k]-v)/l);}
  function contact(child,at,parent,point,kind='tee'){
    // parentAt is the normalized arc position, valid for straight or curved roads.
    const r=byId.get(parent);let total=0,best=Infinity,arc=0;
    for(let i=1;i<r.points.length;i++){
      const a=r.points[i-1],b=r.points[i],v=b.map((q,k)=>q-a[k]),den=v.reduce((sum,q)=>sum+q*q,0),l=Math.sqrt(den);
      const t=Math.max(0,Math.min(1,point.reduce((sum,q,k)=>sum+(q-a[k])*v[k],0)/den));
      const err=Math.hypot(...point.map((q,k)=>q-a[k]-v[k]*t));if(err<best){best=err;arc=total+l*t;}total+=l;
    }
    joins.push({road:child,at,parent,parentAt:arc/total,point:copy(point),kind});
  }
  // The high roads emerge from, pass behind and reappear between real districts.
  function cross(id,width,y,z,x1,x2,west,east){
    append(id,'district-crossing',width,[[x1,y,z],[x2,y,z]]);
    contact(id,0,west,[x1,y,z]);contact(id,1,east,[x2,y,z]);
  }
  // Parallel inner routes join the same entrance, diverge gently and continue
  // into haze. These spines provide visible vanishing lines between buildings.
  function branch(id,parent,segment,width,dx,endZ){
    const a=location(parent,segment,.5),dir=tangent(parent,segment),d=[a[0]+dx,a[1],endZ];
    const points=curve(a,add(a,dir,65),[d[0],d[1],d[2]+140],d,42);
    append(id,'spine',width,[...points,[d[0],d[1],horizonZ]]);contact(id,0,parent,a,'tangent-merge');return d;
  }
  const low=branch('lower-east','lower-corridor',0,3.3,600,-660);
  const middle=branch('middle-west','middle-corridor',0,3.1,-620,-770);
  const high=branch('upper-west','upper-corridor',0,3.1,410,-1110);
  cross('inner-low-crossing',3.0,12,-790,76,low[0],'lower-corridor','lower-east');
  cross('inner-middle-crossing',2.9,42,-925,middle[0],-54,'middle-west','middle-corridor');
  cross('inner-upper-crossing',2.8,79,-1240,high[0],152,'upper-west','upper-corridor');
  // Grade transitions start on long straight entry sections and merge with
  // straight northbound sections, preserving exact endpoint tangents.
  function ramp(id,from,startX,to,endZ,side){
    const parent=byId.get(from),target=byId.get(to),a=[startX,parent.points[0][1],parent.points[0][2]],d=[target.points.at(-1)[0],target.points.at(-1)[1],endZ];
    append(id,'ramp',2.8,rampPoints(a,d,[side,0,0],[0,0,-1],96));
    contact(id,0,from,a,'tangent-merge');contact(id,1,to,d,'tangent-merge');
  }
  ramp('rise-lower-middle','lower-corridor',-350,'middle-corridor',-790,1);
  ramp('rise-middle-upper','middle-corridor',425,'upper-corridor',-1110,-1);
  const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};let totalLength=0,maximumRampGrade=0;
  for(const r of roads){for(const p of r.points)for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],p[k]);bounds.max[k]=Math.max(bounds.max[k],p[k]);}for(let i=1;i<r.points.length;i++){const a=r.points[i-1],b=r.points[i];totalLength+=length(a,b);if(r.kind==='ramp')maximumRampGrade=Math.max(maximumRampGrade,Math.abs(a[1]-b[1])/Math.hypot(a[0]-b[0],a[2]-b[2]));}}
  const terminals=[];for(const r of roads)for(const at of [0,1])if(!joins.some(j=>j.road===r.id&&j.at===at))terminals.push({road:r.id,at,point:copy(r.points[at?r.points.length-1:0]),reason:at?'far-haze':'outside-city-and-view'});
  return {roads,joins,metadata:{version:3,distant:true,extent:1800,sideExtent:1350,horizonZ,bounds,
    levels:[{id:'low',y:12,z:4},{id:'middle',y:42,z:-174},{id:'high',y:79,z:-60}],
    roadCount:roads.length,rampCount:2,connectedComponents:1,maximumRampGrade,totalLength,terminals,
    northSouthAxes:6,frontalExpresswayLayers:0,depthBands:[4,-60,-174,-635,-970,-1240],
    centerlineConvention:'shared-deck-centre-y',overlapLead:3,
    visibleCore:{minX:-740,maxX:740,minZ:-1300,maxZ:10},stationFieldProtected:true,trafficModelUnchanged:true,
    crossingRule:'Declared junctions connect; all other crossings remain grade separated.'}};
}

export function buildCityRoadNetwork(THREE, {distant = false} = {}) {
  if (distant) return buildDistantRoadNetwork();
  // THREE is accepted for the renderer's common asset interface. The network
  // itself is plain data and can be checked without a canvas or GPU.
  const extent = distant ? 500 : 240;
  const levels = distant ? [
    {id: 'low', y: .8, z: 13, width: 2.4},
    {id: 'middle', y: 9, z: -1, width: 2.4},
    {id: 'high', y: 18, z: -15, width: 2.4}
  ] : [
    {id: 'low', y: -3.2, z: 13, width: 1.60},
    {id: 'middle', y: 6.3, z: -19, width: 1.72},
    {id: 'high', y: 15.2, z: -66, width: 1.90}
  ];
  const roads = [], joins = [];
  const byId = new Map();
  const append = road => { roads.push(road); byId.set(road.id, road); return road; };

  for (const level of levels) append({
    id: `ew-${level.id}`, kind: 'expressway', width: level.width,
    points: [[-extent, level.y, level.z], [extent, level.y, level.z]]
  });

  function join(road, at, parent, parentAt, point, kind) {
    joins.push({road, at, parent, parentAt, point: copy(point), kind});
  }
  const spines = [
    {id: 'ns-low', x: -34, tier: 0, width: distant ? 1.80 : 1.30},
    {id: 'ns-middle-west', x: -12, tier: 1, width: distant ? 1.65 : 1.30},
    {id: 'ns-middle-east', x: 16, tier: 1, width: distant ? 1.80 : 1.44},
    {id: 'ns-high', x: 39, tier: 2, width: distant ? 1.95 : 1.56}
  ];
  for (const spine of spines) {
    const level = levels[spine.tier], point = [spine.x, level.y, level.z];
    append({id: spine.id, kind: 'spine', width: spine.width,
      points: [point, [spine.x, level.y, -extent]]});
    // Southward extension would put the distant viaducts over the station field.
    // Their south ends are deliberate T-junctions at the frontal expressways.
    join(spine.id, 0, `ew-${level.id}`, (spine.x + extent) / (extent * 2), point, 'tee');
  }

  function addRamp(id, fromId, startX, toId, endZ, direction) {
    const from = byId.get(fromId), to = byId.get(toId);
    const start = [startX, from.points[0][1], from.points[0][2]];
    const end = [to.points[0][0], to.points[0][1], endZ];
    append({id, kind: 'ramp', width: distant ? 1.12 : 1.04,
      points: rampPoints(start, end, direction, [0, 0, -1])});
    join(id, 0, fromId, (startX + extent) / (extent * 2), start, 'tangent-merge');
    join(id, 1, toId, (endZ - to.points[0][2]) / (to.points[1][2] - to.points[0][2]), end, 'tangent-merge');
  }

  // Both branches keep their rising section inside the city. Broad cubic plan
  // curves and quintic elevation avoid a diagonal stick abutting an empty space.
  addRamp('ramp-low-middle', 'ew-low', -82, 'ns-middle-east', distant ? -100 : -108, [1, 0, 0]);
  addRamp('ramp-middle-high', 'ew-middle', 88, 'ns-high', distant ? -156 : -170, [-1, 0, 0]);

  const terminals = [];
  for (const road of roads) for (const at of [0, 1]) {
    if (joins.some(j => j.road === road.id && j.at === at)) continue;
    terminals.push({road: road.id, at, point: copy(road.points[at ? road.points.length - 1 : 0]),
      reason: 'beyond-visible-city'});
  }
  const bounds = {min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity]};
  let totalLength = 0, maximumRampGrade = 0;
  for (const road of roads) {
    for (const point of road.points) for (let axis = 0; axis < 3; axis++) {
      bounds.min[axis] = Math.min(bounds.min[axis], point[axis]);
      bounds.max[axis] = Math.max(bounds.max[axis], point[axis]);
    }
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i];
      totalLength += length(a, b);
      if (road.kind === 'ramp') maximumRampGrade = Math.max(maximumRampGrade,
        Math.abs(b[1] - a[1]) / Math.max(.00001, Math.hypot(b[0] - a[0], b[2] - a[2])));
    }
  }
  return {roads, joins, metadata: {
    version: 1, distant, extent, levels: levels.map(l => ({...l})), bounds,
    roadCount: roads.length, rampCount: 2, connectedComponents: 1,
    centerlineConvention: 'shared-deck-centre-y', rampSamples: roads.at(-1).points.length,
    overlapLead: 3, maximumRampGrade, totalLength, terminals,
    visibleCore: {minX: -220, maxX: 220, minZ: -234, maxZ: 38},
    stationFieldProtected: true, trafficModelUnchanged: true,
    crossingRule: 'Only declared joins connect different roads; other crossings are grade separated.'
  }};
}

// Tangential slip roads share a lane footprint with their parent for much
// longer than the junction's width. Open both parapets for that whole footprint,
// rather than opening a small circle around the mathematical contact point.
// Distances in the result follow each road's sampled 3D centre line.
export function getRoadParapetCuts(network) {
  const margin = .65;
  const byId = new Map(network.roads.map(road => [road.id, road]));
  const paths = new Map(network.roads.map(road => {
    const distances = [0];
    for (let i = 1; i < road.points.length; i++)
      distances.push(distances.at(-1) + length(road.points[i - 1], road.points[i]));
    return [road.id, {points: road.points, distances, total: distances.at(-1)}];
  }));
  const cuts = [];
  const push = (road, start, end) => {
    const total = paths.get(road).total;
    start = Math.max(0, Math.min(total, start));
    end = Math.max(0, Math.min(total, end));
    if (end > start + 1e-7) cuts.push({road, start, end});
  };
  function project(path, point) {
    let distance = Infinity, arc = 0;
    for (let i = 1; i < path.points.length; i++) {
      const a = path.points[i - 1], b = path.points[i];
      const dx = b[0] - a[0], dz = b[2] - a[2], square = dx * dx + dz * dz;
      if (square < 1e-12) continue;
      const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[2] - a[2]) * dz) / square));
      const error = Math.hypot(point[0] - a[0] - dx * t, point[2] - a[2] - dz * t);
      if (error < distance) {
        distance = error;
        arc = path.distances[i - 1] + (path.distances[i] - path.distances[i - 1]) * t;
      }
    }
    return {distance, arc};
  }

  for (const join of network.joins) {
    if (join.kind !== 'tangent-merge') continue;
    const child = byId.get(join.road), parent = byId.get(join.parent);
    const childPath = paths.get(join.road), parentPath = paths.get(join.parent);
    const backwards = join.at === 1;
    const points = backwards ? child.points.slice().reverse() : child.points;
    // Both full road widths, plus the parapet half-thickness, make this a
    // conservative envelope even while the child turns away from the parent.
    const overlap = (parent.width + child.width) * .5 + .12;
    let previous = points[0], previousProjection = project(parentPath, previous);
    let travelled = 0, overlapLength = 0;
    let low = previousProjection.arc, high = previousProjection.arc;
    for (let i = 1; i < points.length; i++) {
      const point = points[i], projection = project(parentPath, point);
      const segment = length(previous, point);
      if (projection.distance > overlap) {
        // Interpolate the last partially overlapping segment. With the current
        // straight parents this is the exact lateral boundary of the envelope.
        const t = Math.max(0, Math.min(1,
          (overlap - previousProjection.distance) / Math.max(1e-12, projection.distance - previousProjection.distance)));
        const boundary = previous.map((v, axis) => v + (point[axis] - v) * t);
        const boundaryProjection = project(parentPath, boundary);
        overlapLength = travelled + segment * t;
        low = Math.min(low, boundaryProjection.arc);
        high = Math.max(high, boundaryProjection.arc);
        break;
      }
      travelled += segment;
      overlapLength = travelled;
      low = Math.min(low, projection.arc); high = Math.max(high, projection.arc);
      previous = point; previousProjection = projection;
    }
    const clearedLength = Math.min(childPath.total, overlapLength + margin);
    push(child.id, backwards ? childPath.total - clearedLength : 0,
      backwards ? childPath.total : clearedLength);
    push(parent.id, low - margin, high + margin);
  }

  cuts.sort((a, b) => a.road.localeCompare(b.road) || a.start - b.start);
  const merged = [];
  for (const cut of cuts) {
    const previous = merged.at(-1);
    if (previous && previous.road === cut.road && cut.start <= previous.end + 1e-7)
      previous.end = Math.max(previous.end, cut.end);
    else merged.push({...cut});
  }
  return merged;
}
