import * as THREE from './assets/vendor/three.core.min.js';
import {createMetropolis} from './city-architecture.mjs?v=65';
import {buildCloudPixels} from './city-sky.mjs?v=65';

function buildCity(distant, buffers) {
  // Buckets only need to know whether a material has the shared concrete map.
  const city = createMetropolis(THREE, {distant, texture: new THREE.Texture()});
  const meshes = city.children.filter(child => child.isMesh).map(mesh => {
    const {geometry, material} = mesh;
    const attributes = {};
    for (const key of ['position', 'normal', 'uv']) {
      const attribute = geometry.getAttribute(key);
      attributes[key] = {array: attribute.array, itemSize: attribute.itemSize};
      buffers.push(attribute.array.buffer);
    }
    const {center, radius} = geometry.boundingSphere;
    return {
      attributes, center: center.toArray(), radius,
      material: {
        name: material.name, color: material.color.toArray(),
        mapped: Boolean(material.map), fill: material.userData.citySurfaceFill,
        basic: material.isMeshBasicMaterial, flatShading: material.flatShading,
        toneMapped: material.toneMapped
      }
    };
  });
  return {name: city.name, metadata: city.userData, meshes};
}

const buffers = [];
const street = buildCity(false, buffers);
const distant = new URL(self.location.href).searchParams.has('street-only') ? null : buildCity(true, buffers);
const clouds = buildCloudPixels();
buffers.push(clouds.pixels.buffer);
self.postMessage({street, distant, clouds}, buffers);
