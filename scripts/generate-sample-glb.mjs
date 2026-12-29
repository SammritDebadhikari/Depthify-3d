/**
 * Generates a real, self-contained binary glTF (.glb) sculptural sample model
 * at `public/models/sample-artifact.glb` with zero external dependencies beyond `three`.
 *
 * Run with: npm run generate:sample
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_PATH = resolve(__dirname, '../public/models/sample-artifact.glb');

/**
 * Minimal GLB binary serializer for BufferGeometry meshes with PBR materials.
 * Works directly in Node.js without needing FileReader or browser DOM globals.
 */
function exportGroupToGlb(meshes) {
  const bufferChunks = [];
  const bufferViews = [];
  const accessors = [];
  const gltfMeshes = [];
  const nodes = [];
  const materials = [];
  let byteOffset = 0;

  const pad4 = (n) => (4 - (n % 4)) % 4;

  const pushChunk = (typedArray, target) => {
    const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const padding = pad4(raw.length);
    const chunk = padding ? Buffer.concat([raw, Buffer.alloc(padding)]) : raw;
    const viewIndex = bufferViews.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: raw.length,
      ...(target ? { target } : {}),
    });
    bufferChunks.push(chunk);
    byteOffset += chunk.length;
    return viewIndex;
  };

  for (const item of meshes) {
    const geometry = item.geometry.index ? item.geometry : item.geometry.clone();
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();

    const posAttr = geometry.getAttribute('position');
    const normAttr = geometry.getAttribute('normal');
    const idxAttr = geometry.getIndex();

    const posArray = new Float32Array(posAttr.array);
    const normArray = new Float32Array(normAttr.array);

    const posView = pushChunk(posArray, 34962); // ARRAY_BUFFER
    const normView = pushChunk(normArray, 34962);

    const bb = geometry.boundingBox;
    const posAccessor = accessors.length;
    accessors.push({
      bufferView: posView,
      componentType: 5126, // FLOAT
      count: posAttr.count,
      type: 'VEC3',
      min: [bb.min.x, bb.min.y, bb.min.z],
      max: [bb.max.x, bb.max.y, bb.max.z],
    });

    const normAccessor = accessors.length;
    accessors.push({
      bufferView: normView,
      componentType: 5126,
      count: normAttr.count,
      type: 'VEC3',
    });

    const primitive = {
      attributes: {
        POSITION: posAccessor,
        NORMAL: normAccessor,
      },
      material: materials.length,
    };

    if (idxAttr) {
      const idxArray =
        posAttr.count > 65535
          ? new Uint32Array(idxAttr.array)
          : new Uint16Array(idxAttr.array);
      const idxView = pushChunk(idxArray, 34963); // ELEMENT_ARRAY_BUFFER
      const idxAccessor = accessors.length;
      accessors.push({
        bufferView: idxView,
        componentType: posAttr.count > 65535 ? 5125 : 5123,
        count: idxAttr.count,
        type: 'SCALAR',
      });
      primitive.indices = idxAccessor;
    }

    materials.push({
      name: item.materialName,
      pbrMetallicRoughness: {
        baseColorFactor: item.baseColor,
        metallicFactor: item.metallic,
        roughnessFactor: item.roughness,
      },
      ...(item.emissive ? { emissiveFactor: item.emissive } : {}),
    });

    const meshIndex = gltfMeshes.length;
    gltfMeshes.push({ name: item.name, primitives: [primitive] });

    const node = { name: item.name, mesh: meshIndex };
    if (item.translation) node.translation = item.translation;
    if (item.rotation) node.rotation = item.rotation;
    nodes.push(node);
  }

  const binBuffer = Buffer.concat(bufferChunks);
  const gltf = {
    asset: {
      version: '2.0',
      generator: 'Depthify 3D Sample Generator',
    },
    scene: 0,
    scenes: [{ name: 'DepthifySample', nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes: gltfMeshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binBuffer.length }],
  };

  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = pad4(jsonRaw.length);
  const jsonChunk = jsonPad
    ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)])
    : jsonRaw;

  const totalLength = 12 + 8 + jsonChunk.length + 8 + binBuffer.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4); // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binBuffer.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binBuffer]);
}

// Build a sculptural studio torus-knot centerpiece mounted over a sleek pedestal disc
const knotGeo = new THREE.TorusKnotGeometry(0.62, 0.2, 160, 28, 2, 3);
const coreGeo = new THREE.IcosahedronGeometry(0.32, 2);
const baseOuterGeo = new THREE.CylinderGeometry(0.95, 1.02, 0.14, 64);
const baseRingGeo = new THREE.TorusGeometry(0.92, 0.025, 16, 80);

const qRing = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));

const glb = exportGroupToGlb([
  {
    name: 'SculptureKnot',
    materialName: 'BrushedTitanium',
    geometry: knotGeo,
    baseColor: [0.76, 0.84, 0.94, 1.0],
    metallic: 0.78,
    roughness: 0.24,
    translation: [0, 0.18, 0],
  },
  {
    name: 'InnerCore',
    materialName: 'CyanGlassCore',
    geometry: coreGeo,
    baseColor: [0.16, 0.76, 0.88, 1.0],
    metallic: 0.25,
    roughness: 0.18,
    emissive: [0.04, 0.22, 0.28],
    translation: [0, 0.18, 0],
  },
  {
    name: 'StudioPlinth',
    materialName: 'AnodizedObsidian',
    geometry: baseOuterGeo,
    baseColor: [0.14, 0.15, 0.19, 1.0],
    metallic: 0.45,
    roughness: 0.42,
    translation: [0, -0.92, 0],
  },
  {
    name: 'AccentRing',
    materialName: 'IndigoTrim',
    geometry: baseRingGeo,
    baseColor: [0.42, 0.46, 0.95, 1.0],
    metallic: 0.72,
    roughness: 0.22,
    emissive: [0.08, 0.1, 0.26],
    translation: [0, -0.84, 0],
    rotation: [qRing.x, qRing.y, qRing.z, qRing.w],
  },
]);

mkdirSync(dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, glb);
console.log(`Generated ${OUT_PATH} (${(glb.length / 1024).toFixed(1)} KB)`);
