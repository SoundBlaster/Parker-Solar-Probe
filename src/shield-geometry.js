import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, Group, LineBasicMaterial,
  LineLoop, LineSegments, Mesh, MeshBasicMaterial, Vector3,
} from 'three';

// The white face is the sunward (−Z) cap of the PSP primitive in the NASA GLB.
// Its exported vertices vary by less than 0.000001 along Z.
const faceTolerance = 0.00001;

export function measureShield(model) {
  model.updateWorldMatrix(true, true);
  const inverseRoot = model.matrixWorld.clone().invert();
  const inModelSpace = mesh => inverseRoot.clone().multiply(mesh.matrixWorld);
  let shieldMesh;
  model.getObjectByName('Instruments')?.traverse(node => {
    if (node.isMesh && node.material.name === 'PSP') shieldMesh = node;
  });
  if (!shieldMesh) throw new Error('Missing Parker Solar Probe shield geometry');

  const meshToModel = inModelSpace(shieldMesh);
  const geometry = shieldMesh.geometry;
  const positions = geometry.getAttribute('position');
  const vertex = i => new Vector3().fromBufferAttribute(positions, i).applyMatrix4(meshToModel);
  const points = Array.from({length: positions.count}, (_, i) => vertex(i));
  let faceZ = Infinity;
  for (const point of points) faceZ = Math.min(faceZ, point.z);

  const center = new Vector3();
  const outward = new Vector3();
  const boundary = new Map();
  let twiceArea = 0;
  // A shared triangle edge occurs twice; the edges left over form the perimeter.
  function toggleEdge(i, j) {
    const key = Math.min(i, j) * points.length + Math.max(i, j);
    if (boundary.has(key)) boundary.delete(key);
    else boundary.set(key, [i, j]);
  }
  const indices = geometry.index;
  for (let offset = 0; offset < indices.count; offset += 3) {
    const i = indices.getX(offset), j = indices.getX(offset + 1), k = indices.getX(offset + 2);
    const a = points[i], b = points[j], c = points[k];
    if (Math.max(a.z, b.z, c.z) > faceZ + faceTolerance) continue;
    const areaVector = b.clone().sub(a).cross(c.clone().sub(a));
    const weight = areaVector.length();
    outward.add(areaVector);
    center.addScaledVector(a, weight).addScaledVector(b, weight).addScaledVector(c, weight);
    twiceArea += weight;
    toggleEdge(i, j);
    toggleEdge(j, k);
    toggleEdge(k, i);
  }
  if (!twiceArea || boundary.size < 3) throw new Error('Missing Parker Solar Probe shield face');
  center.divideScalar(3 * twiceArea);
  outward.normalize();
  const perimeter = new Set();
  for (const [i, j] of boundary.values()) { perimeter.add(points[i]); perimeter.add(points[j]); }
  const angle = point => Math.atan2(point.y - center.y, point.x - center.x);
  const outline = [...perimeter].sort((a, b) => angle(a) - angle(b));

  let aftDepth = 0;
  const point = new Vector3();
  model.traverse(node => {
    if (!node.isMesh) return;
    const transform = inModelSpace(node);
    const vertices = node.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i).applyMatrix4(transform).sub(center);
      aftDepth = Math.max(aftDepth, -point.dot(outward));
    }
  });
  return {center, outward, outline, aftDepth};
}

// The disk, directional light and its target share the spacecraft's coordinate frame.
export function alignSunToShield(disk, sunlight, {center, outward}, distance) {
  disk.position.copy(center).addScaledVector(outward, distance);
  sunlight.position.copy(disk.position);
  sunlight.target.position.copy(center);
}

export function makeShadowVolume({outward, outline, aftDepth}) {
  const shadow = new Group();
  shadow.name = 'Shield shadow';
  // The rear outline marks the end of the illustration, beyond the magnetometer boom.
  const depth = aftDepth * 1.04;
  const back = outline.map(point => point.clone().addScaledVector(outward, -depth));
  const count = outline.length;
  const vertices = [...outline, ...back].flatMap(point => point.toArray());
  const triangles = [];
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    triangles.push(i, j, count + j, i, count + j, count + i);
  }
  const walls = new BufferGeometry();
  walls.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  walls.setIndex(triangles);
  shadow.add(new Mesh(walls, new MeshBasicMaterial({
    color: 0x76c1cd, opacity: 0.045, transparent: true, depthWrite: false, side: DoubleSide,
    toneMapped: false,
  })));
  const trace = new LineBasicMaterial({
    color: 0x8bd8db, opacity: 0.24, transparent: true, depthWrite: false, toneMapped: false,
  });
  for (const ring of [outline, back]) {
    shadow.add(new LineLoop(new BufferGeometry().setFromPoints(ring), trace));
  }
  const rails = [];
  for (let side = 0; side < 4; side++) {
    const i = Math.floor(side * count / 4);
    rails.push(outline[i], back[i]);
  }
  shadow.add(new LineSegments(new BufferGeometry().setFromPoints(rails), trace));
  return shadow;
}
