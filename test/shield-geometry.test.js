import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DirectionalLight, Group, MeshBasicMaterial, OrthographicCamera, Sprite, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { alignSunToShield, makeShadowVolume, measureShield } from '../src/shield-geometry.js';

const url = new URL('../public/assets/model-parker.glb', import.meta.url);
const bytes = await readFile(url);
const loader = new GLTFLoader();
// Keep the flight model's actual mesh data, hierarchy and names. Geometry tests
// only need material names, so the loader can skip decoding browser textures.
loader.register(parser => ({
  name: 'GeometryTestMaterial',
  loadMaterial(index) {
    return Promise.resolve(new MeshBasicMaterial({name: parser.json.materials[index].name}));
  },
}));
const {scene} = await loader.parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), ''
);
const shield = measureShield(scene);

test('the cap of the NASA model supplies the solar-facing normal and perimeter', () => {
  assert(shield.center.distanceTo(new Vector3(0, 0, -1.480278)) < 0.00001);
  assert(shield.outward.distanceTo(new Vector3(0, 0, -1)) < 0.00001);
  assert.equal(shield.outline.length, 18);
  assert(Math.abs(Math.max(...shield.outline.map(p => p.x)) - 1.12555) < 0.00001);
  assert(Math.abs(Math.max(...shield.outline.map(p => p.y)) - 1.16365) < 0.00001);
  for (const p of shield.outline) {
    assert(Math.abs(p.clone().sub(shield.center).dot(shield.outward)) < 0.00001);
  }
});

function minimumClearance(mesh) {
  const positions = mesh.geometry.getAttribute('position');
  const inward = shield.outward.clone().negate();
  const sides = shield.outline.map((a, i) => {
    const b = shield.outline[(i + 1) % shield.outline.length];
    const edge = b.clone().sub(a).normalize();
    return {a, normal: inward.clone().cross(edge)};
  });
  const p = new Vector3();
  let clearance = Infinity;
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
    for (const {a, normal} of sides) {
      clearance = Math.min(clearance, normal.dot(p) - normal.dot(a));
    }
  }
  return clearance;
}

test('the full spacecraft bus lies in the parallel-ray shadow, while solar wings extend beyond it', () => {
  const clearance = minimumClearance(scene.getObjectByName('BUS'));
  assert(Math.abs(clearance - 0.024837) < 0.00001, `Smallest clearance from the outline: ${clearance}`);
  assert(minimumClearance(scene.getObjectByName('solarWing_LeftBacking')) < -1);
});

test('the drawn shadow projects each cap corner along the incident light past the end of the boom', () => {
  const walls = makeShadowVolume(shield).children.find(child => child.isMesh);
  const positions = walls.geometry.getAttribute('position');
  const n = shield.outline.length;
  assert.equal(positions.count, n * 2);
  assert(Math.abs(shield.aftDepth - 6.6111) < 0.001);
  for (let i = 0; i < n; i++) {
    const near = new Vector3().fromBufferAttribute(positions, i);
    const far = new Vector3().fromBufferAttribute(positions, i + n);
    assert(near.distanceTo(shield.outline[i]) < 0.00001);
    const axis = far.sub(near);
    assert(axis.length() > shield.aftDepth);
    assert(axis.normalize().dot(shield.outward) < -0.999999);
  }
});

test('the solar disk, shield normal and direct sunlight stay aligned in world and screen space', () => {
  const rig = new Group();
  const disk = new Sprite();
  const sun = new DirectionalLight();
  rig.add(disk, sun, sun.target);
  const distance = 7.2;
  alignSunToShield(disk, sun, shield, distance);

  for (const rotation of [[0, 0, 0], [-0.4, 0.68, 1.13]]) {
    rig.rotation.set(...rotation);
    rig.position.set(0.5, -1, 2.5);
    rig.updateMatrixWorld(true);
    const center = rig.localToWorld(shield.center.clone());
    const outward = shield.outward.clone().transformDirection(rig.matrixWorld);
    const diskCenter = disk.getWorldPosition(new Vector3());
    const source = sun.getWorldPosition(new Vector3());
    const target = sun.target.getWorldPosition(new Vector3());
    assert(source.distanceTo(diskCenter) < 1e-10);
    assert(target.distanceTo(center) < 1e-10);
    assert(target.clone().sub(source).normalize().dot(outward) < -0.999999999);

    for (const [width, height, cameraOffset] of [
      [1440, 720, [7, 4, 14]], [390, 620, [16, 0, 0]], [750, 750, [0, 0, -20]],
    ]) {
      const aspect = width / height;
      const camera = new OrthographicCamera(-12 * aspect, 12 * aspect, 12, -12, 0.1, 80);
      camera.position.copy(center).add(new Vector3(...cameraOffset));
      camera.lookAt(center);
      camera.updateMatrixWorld(true);
      const screen = point => {
        const ndc = point.clone().project(camera);
        return new Vector2((1 + ndc.x) * width / 2, (1 - ndc.y) * height / 2);
      };
      const shieldPixel = screen(center);
      const axisStep = screen(center.clone().add(outward)).sub(shieldPixel);
      const expectedDiskPixel = shieldPixel.clone().addScaledVector(axisStep, distance);
      assert(expectedDiskPixel.distanceTo(screen(diskCenter)) < 1e-7);
    }
  }
});
