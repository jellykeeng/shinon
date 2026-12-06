/* Reserve the complete road/vehicle envelope against actual building triangles.
 * This runs before road meshes/supports are appended. It never removes a road.
 */
export function clearCityRoadCorridors(THREE, buildings, network, {distant = false} = {}) {
  const sideMargin = .25, vehicleHeight = .42, undersideMargin = .05;
  const slab = distant ? 1.45 : .34;
  const volumes = [];
  const v = () => new THREE.Vector3();
  for (const road of network.roads) {
    const frames = road.points.map((p, i) => {
      const a = road.points[Math.max(0, i - 1)], b = road.points[Math.min(road.points.length - 1, i + 1)];
      const n = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return {p, right: [-(b[2] - a[2]) / n, (b[0] - a[0]) / n]};
    });
    for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1], b = frames[i];
      const n = Math.hypot(b.p[0] - a.p[0], b.p[2] - a.p[2]);
      const direction = [(b.p[0] - a.p[0]) / n, (b.p[2] - a.p[2]) / n];
      const right = [-direction[1], direction[0]], origin = [(a.p[0] + b.p[0]) / 2, (a.p[2] + b.p[2]) / 2];
      const box = new THREE.Box3(), world = new THREE.Box3();
      for (const frame of [a, b]) for (const sign of [-1, 1]) for (const up of [false, true]) {
        const x = frame.p[0] + frame.right[0] * sign * (road.width / 2 + sideMargin);
        const z = frame.p[2] + frame.right[1] * sign * (road.width / 2 + sideMargin);
        const y = frame.p[1] + (up ? slab / 2 + vehicleHeight : -slab / 2 - undersideMargin);
        world.expandByPoint(new THREE.Vector3(x, y, z));
        box.expandByPoint(new THREE.Vector3((x - origin[0]) * right[0] + (z - origin[1]) * right[1], y,
          (x - origin[0]) * direction[0] + (z - origin[1]) * direction[1]));
      }
      volumes.push({road: road.id, origin, direction, right, box, world});
    }
  }

  const triangle = new THREE.Triangle(v(), v(), v());
  const trianglePoints = [triangle.a, triangle.b, triangle.c];
  const entries = buildings.map(group => {
    group.updateWorldMatrix(true, true);
    const parts = [], bounds = new THREE.Box3(), footprint = new THREE.Box2();
    group.traverse(mesh => {
      if (!mesh.isMesh) return;
      const p = mesh.geometry.attributes.position, index = mesh.geometry.index;
      const positions = new Float64Array(p.count * 3), box = new THREE.Box3();
      for (let i = 0; i < p.count; i++) {
        const point = v().fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
        positions[i * 3] = point.x; positions[i * 3 + 1] = point.y; positions[i * 3 + 2] = point.z;
        box.expandByPoint(point);
      }
      bounds.union(box);
      const indices = index ? index.array : null, count = index ? index.count : p.count;
      // The base footprint keeps a displaced block out of its neighbours. Roof
      // overhangs remain free to overlap in projection, as in the original city.
      for (let i = 0; i < count; i += 3) {
        const vertices = [0, 1, 2].map(k => {
          const n = (indices ? indices[i + k] : i + k) * 3;
          return [positions[n], positions[n + 1], positions[n + 2]];
        });
        for (let k = 0; k < 3; k++) {
          const a = vertices[k], b = vertices[(k + 1) % 3];
          if ((a[1] <= .5 && b[1] >= .5) || (b[1] <= .5 && a[1] >= .5)) {
            const t = Math.abs(b[1] - a[1]) < 1e-10 ? 0 : (.5 - a[1]) / (b[1] - a[1]);
            footprint.expandByPoint(new THREE.Vector2(a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t));
          }
        }
      }
      parts.push({positions, indices, count, box});
    });
    return {group, info: group.userData.cityBuilding, parts, bounds, footprint, dx: 0, dz: 0, active: true};
  });
  let triangleTests = 0;
  const overlaps = (box, volume, dx, dz) => !(box.max.x + dx < volume.min.x || box.min.x + dx > volume.max.x ||
    box.max.y < volume.min.y || box.min.y > volume.max.y || box.max.z + dz < volume.min.z || box.min.z + dz > volume.max.z);
  function collisions(entry, dx = entry.dx, dz = entry.dz, detailed = false) {
    const hits = new Set();
    for (const volume of volumes) {
      if (hits.has(volume.road) || !overlaps(entry.bounds, volume.world, dx, dz)) continue;
      let found = false;
      for (const part of entry.parts) {
        if (!overlaps(part.box, volume.world, dx, dz)) continue;
        for (let i = 0; i < part.count; i += 3) {
          for (let k = 0; k < 3; k++) {
            const n = (part.indices ? part.indices[i + k] : i + k) * 3;
            const x = part.positions[n] + dx - volume.origin[0], z = part.positions[n + 2] + dz - volume.origin[1];
            trianglePoints[k].set(x * volume.right[0] + z * volume.right[1], part.positions[n + 1],
              x * volume.direction[0] + z * volume.direction[1]);
          }
          triangleTests++;
          if (volume.box.intersectsTriangle(triangle)) { found = true; break; }
        }
        if (found) break;
      }
      if (found) { if (!detailed) return true; hits.add(volume.road); }
    }
    return detailed ? [...hits] : false;
  }
  function footprintOverlap(a, dx, dz, b) {
    if (a.footprint.isEmpty() || b.footprint.isEmpty()) return false;
    const margin = .18;
    return !(a.footprint.max.x + dx + margin < b.footprint.min.x + b.dx || a.footprint.min.x + dx - margin > b.footprint.max.x + b.dx ||
      a.footprint.max.y + dz + margin < b.footprint.min.y + b.dz || a.footprint.min.y + dz - margin > b.footprint.max.y + b.dz);
  }
  const before = entries.map(entry => collisions(entry, 0, 0, true));
  const moved = [], skipped = [];
  // At equal displacement prefer the north side of a viaduct, keeping the
  // frontal decks readable against the building mass behind them.
  const directionOrder = [18, 0, 12, 6, ...Array.from({length: 24}, (_, i) => i).filter(i => ![18, 0, 12, 6].includes(i))];
  function search(entry, maximum, avoidNeighbours) {
    for (let radius = .75; radius <= maximum; radius += .75) {
      for (const k of directionOrder) {
        const angle = k * Math.PI / 12;
        const dx = Math.abs(Math.cos(angle)) < 1e-10 ? 0 : Math.cos(angle) * radius;
        const dz = Math.abs(Math.sin(angle)) < 1e-10 ? 0 : Math.sin(angle) * radius;
        if (collisions(entry, dx, dz)) continue;
        if (avoidNeighbours && entries.some(other => other !== entry && other.active && footprintOverlap(entry, dx, dz, other))) continue;
        return {dx, dz};
      }
    }
    return null;
  }
  function move(entry, position, roadsBefore) {
    entry.dx = position.dx; entry.dz = position.dz;
    entry.group.position.x += entry.dx; entry.group.position.z += entry.dz;
    moved.push({id: entry.info.id, type: entry.info.type, landmark: entry.info.landmark,
      from: entry.info.origin.slice(), to: [entry.info.origin[0] + entry.dx, entry.info.origin[1] + entry.dz],
      offset: [entry.dx, entry.dz], roadsBefore});
  }
  // Main crowns always survive; only their positions can change.
  for (const entry of entries.filter(e => e.info.landmark)) {
    const roadsBefore = before[entries.indexOf(entry)];
    if (!roadsBefore.length) continue;
    const position = search(entry, 48, false);
    if (!position) throw new Error(`No clear corridor position for landmark ${entry.info.id}`);
    move(entry, position, roadsBefore);
  }
  for (const entry of entries.filter(e => !e.info.landmark)) {
    const roadsBefore = before[entries.indexOf(entry)];
    const displacedCrown = entries.some(other => other.info.landmark && (other.dx || other.dz) && footprintOverlap(entry, 0, 0, other));
    if (!roadsBefore.length && !displacedCrown) continue;
    const position = search(entry, 18, true);
    if (position) move(entry, position, roadsBefore);
    else {
      entry.active = false; entry.group.removeFromParent();
      skipped.push({id: entry.info.id, type: entry.info.type, origin: entry.info.origin.slice(), roadsBefore});
    }
  }
  const remaining = entries.filter(e => e.active).flatMap(entry => collisions(entry, entry.dx, entry.dz, true).map(road => ({building: entry.info.id, road})));
  if (remaining.length) throw new Error(`Road clearance failed: ${JSON.stringify(remaining)}`);
  return {
    probe: 'actual building triangles against swept road and vehicle envelopes',
    sideMargin, vehicleHeight, undersideMargin, initialRoadBuildingPairs: before.reduce((sum, hits) => sum + hits.length, 0),
    initialAffectedBuildings: before.filter(hits => hits.length).length, finalRoadBuildingPairs: remaining.length,
    originalBuildings: entries.length, retainedBuildings: entries.filter(e => e.active).length,
    retainedLandmarks: entries.filter(e => e.active && e.info.landmark).length,
    moved, skipped, triangleTests
  };
}
