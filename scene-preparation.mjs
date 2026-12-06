import {createMetropolis} from './city-architecture.mjs?v=65';
import {cityConcreteTexture, paintedCityMaterial} from './city-surfaces.mjs?v=65';

export function yieldToPaint() {
  return new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

function readCity(THREE, {name, metadata, meshes}, texture) {
  const city = new THREE.Group();
  city.name = name;
  city.userData = metadata;
  for (const {attributes, center, radius, material: data} of meshes) {
    const geometry = new THREE.BufferGeometry();
    for (const [key, {array, itemSize}] of Object.entries(attributes)) {
      geometry.setAttribute(key, new THREE.BufferAttribute(array, itemSize));
    }
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(...center), radius);
    const color = new THREE.Color().fromArray(data.color);
    const material = data.fill !== undefined
      ? paintedCityMaterial(THREE, color, data.mapped ? texture : null, data.fill)
      : data.basic
        ? new THREE.MeshBasicMaterial({color, toneMapped: data.toneMapped})
        : new THREE.MeshLambertMaterial({color, flatShading: data.flatShading});
    material.name = data.name;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    city.add(mesh);
  }
  return city;
}

function buildInWorker({streetOnly, signal}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const url = new URL('./city-build-worker.mjs?v=76', import.meta.url);
    if (streetOnly) url.searchParams.set('street-only', '1');
    const worker = new Worker(url, {type: 'module'});
    const stop = () => {
      worker.terminate();
      signal?.removeEventListener('abort', cancel);
    };
    const cancel = () => {
      stop();
      reject(signal.reason);
    };
    signal?.addEventListener('abort', cancel, {once: true});
    worker.onmessage = ({data}) => {
      stop();
      resolve(data);
    };
    worker.onerror = worker.onmessageerror = () => {
      stop();
      reject(new Error('City worker could not build the scene.'));
    };
  });
}

export async function prepareEnvironment(THREE, {streetOnly = false, signal} = {}) {
  if (typeof Worker !== 'undefined') {
    try {
      const {street, distant, clouds} = await buildInWorker({streetOnly, signal});
      const texture = cityConcreteTexture(THREE);
      return {
        street: readCity(THREE, street, texture),
        distant: distant ? readCity(THREE, distant, texture) : null,
        clouds
      };
    } catch {
      // The same scene remains available on browsers that block module workers.
    }
  }
  await yieldToPaint();
  if (signal?.aborted) throw signal.reason;
  const street = createMetropolis(THREE);
  if (streetOnly) return {street};
  await yieldToPaint();
  return {street, distant: createMetropolis(THREE, {distant: true})};
}
