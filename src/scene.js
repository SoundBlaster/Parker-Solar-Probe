import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { measureShield, makeShadowVolume, alignSunToShield } from './shield-geometry.js';

const v = (x, y, z) => new THREE.Vector3(x, y, z);

// In the source GLB, the Sun is along −Z and the magnetometer boom extends along +Z.
// Exhibit distances (in model units), chosen to show the two bodies together.
const sunDistance = 7.2;
const sunRadius = 2.15;
const cameraDistance = 6.8;
const assets = import.meta.env.BASE_URL + 'assets/';
const axes = {
  bus: v(0.44, 0.55, 0.56),
  boom: v(0.03, -0.03, 4.27),
};
const instruments = {
  fields: { point: axes.boom, target: v(0, 0, 2.65), eye: v(0.3, 1, 0.35), size: 4.45 },
  sweap: { point: v(0, -1.30, -1.37), target: v(0, -0.46, -1.00), eye: v(0.30, -1, -0.83), size: 3.95 },
  // EPI-Lo is the domed cluster of particle apertures on the aft instrument deck.
  isois: { point: v(0.42, 0.64, 1.43), target: v(0.20, 0.33, 1.03), eye: v(0.45, 0.95, 0.85), size: 3.65 },
  // The distributed NASA asset groups several assemblies into a single instrument mesh.
  wispr: { target: v(0.03, 0.30, 0.10), eye: v(0.7, 1, 0.27), size: 4.20 },
};

// Neutral display reflections reveal the folds of the foil in the geometric shadow.
function reflectionEnvironment(renderer) {
  const width = 256;
  const height = 128;
  const pixels = new Float32Array(width * height * 4);
  const lights = [
    { direction: v(-1, 0.45, 0.55).normalize(), rgb: [2.0, 2.0, 2.0], power: 9 },
    { direction: v(-0.28, -0.85, 0.65).normalize(), rgb: [0.45, 0.46, 0.48], power: 8 },
    { direction: v(0.33, 0.80, 0.48).normalize(), rgb: [1.35, 1.42, 1.55], power: 6 },
    { direction: v(0.92, -0.05, -0.06).normalize(), rgb: [1.0, 1.30, 1.90], power: 12 },
    { direction: v(-0.46, 0.50, -0.74).normalize(), rgb: [1.00, 1.0, 1.12], power: 16 },
  ];
  const direction = v();
  for (let y = 0; y < height; y++) {
    const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const longitude = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      direction.set(Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude),
        Math.cos(latitude) * Math.sin(longitude));
      const index = 4 * (y * width + x);
      pixels.set([0.07, 0.078, 0.10, 1], index);
      for (const light of lights) {
        const strength = Math.max(0, direction.dot(light.direction)) ** light.power;
        for (let i = 0; i < 3; i++) pixels[index + i] += strength * light.rgb[i];
      }
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const reflections = pmrem.fromEquirectangular(texture);
  texture.dispose();
  pmrem.dispose();
  return reflections;
}

function buildRadiationDiagram(shield, sunCenter, model, rig) {
  const diagram = makeShadowVolume(shield);
  const incoming = shield.outward.clone().negate();
  const across = v(1, 0, 0).projectOnPlane(incoming).normalize();
  const up = v().crossVectors(incoming, across);
  const raycaster = new THREE.Raycaster();
  const worldDirection = incoming.clone().transformDirection(rig.matrixWorld);
  const lines = [], arrows = [];
  const bundles = [[-0.66, 0.16], [0.66, -0.16], [0.27, 0.70], [-0.27, -0.70],
    [1.65, 0], [-1.65, 0], [1.70, -0.90], [-1.70, 0.90]];
  for (const [x, y] of bundles) {
    // Emit at the surface of the illustrated disk, then use parallel incident light at the probe.
    const surfaceDepth = Math.sqrt(sunRadius ** 2 - x * x - y * y);
    const start = sunCenter.clone().addScaledVector(across, x).addScaledVector(up, y)
      .addScaledVector(incoming, surfaceDepth);
    raycaster.set(rig.localToWorld(start.clone()), worldDirection);
    const hit = raycaster.intersectObject(model, true)[0];
    const exhibitDepth = shield.center.clone().sub(start).dot(incoming) + shield.aftDepth * 1.04;
    const travel = hit ? Math.min(hit.distance - 0.005, exhibitDepth) : exhibitDepth;
    const end = start.clone().addScaledVector(incoming, travel);
    lines.push(start, end);
    for (let d = 0.75; d < travel - 0.18; d += 1.6) {
      const head = start.clone().addScaledVector(incoming, d);
      const base = head.clone().addScaledVector(incoming, -0.12);
      arrows.push(base.clone().addScaledVector(across, -0.055), head, head, base.addScaledVector(across, 0.055));
    }
  }
  function strokes(points, color, opacity) {
    return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({color, transparent: true, opacity, depthWrite: false, toneMapped: false}));
  }
  // A dashed construction line identifies the radius from the visible centre of the Sun.
  const normal = new THREE.Line(new THREE.BufferGeometry().setFromPoints([sunCenter, shield.center]),
    new THREE.LineDashedMaterial({color: 0xf7f5ea, dashSize: 0.10, gapSize: 0.07,
      transparent: true, opacity: 0.80, depthWrite: false, toneMapped: false}));
  normal.computeLineDistances();
  normal.renderOrder = 2;
  const center = new THREE.Points(new THREE.BufferGeometry().setFromPoints([sunCenter]),
    new THREE.PointsMaterial({color: 0xfff8df, size: 3.5, sizeAttenuation: false, depthWrite: false, toneMapped: false}));
  center.renderOrder = 2;
  diagram.add(normal, center);
  const rays = strokes(lines, 0xff9c48, 0.68);
  rays.name = 'Incident solar rays';
  diagram.add(rays, strokes(arrows, 0xffcb8c, 0.95));
  return diagram;
}

/** Mount the flight-configuration NASA model. Anchor outputs are relative to this element in CSS pixels. */
export function createProbeViewer(container, { onReady, onError, onInteract, onAnchor } = {}) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    queueMicrotask(() => onError?.(error));
    return { setMode() {}, zoom() {}, reset() {}, setAutoRotate() {}, selectInstrument() {}, dispose() {} };
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.74;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', touchAction: 'none' });
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Трёхмерная модель Parker Solar Probe. Вращение стрелками, масштаб клавишами плюс и минус, исходный вид клавишей Home.');
  container.append(canvas);

  const scene = new THREE.Scene();
  const reflections = reflectionEnvironment(renderer);
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const rig = new THREE.Group();
  // Pose the probe so the shield and the boom remain legible in a three-quarter view.
  const zAxis = v(0.92, -0.24, -0.30).normalize();
  const xAxis = v(0.28, -0.13, 0.95);
  xAxis.addScaledVector(zAxis, -xAxis.dot(zAxis)).normalize();
  const yAxis = v().crossVectors(zAxis, xAxis);
  rig.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  scene.add(rig);
  const worldPoint = (point) => point.clone().applyQuaternion(rig.quaternion);

  // Sun position, direct light, rays and shadow all share the measured shield frame.
  const sunlight = new THREE.DirectionalLight(0xffead2, 2.7);
  sunlight.name = 'Direct sunlight';
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunlight.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 0.1, far: 19 });
  sunlight.shadow.camera.updateProjectionMatrix();
  sunlight.shadow.normalBias = 0.003;
  rig.add(sunlight, sunlight.target);

  // The measured EUV limb is 430 pixels in radius in this 1100-pixel image.
  const sunMaterial = new THREE.SpriteMaterial({transparent: true, depthWrite: false, toneMapped: false});
  const solarDisk = new THREE.Sprite(sunMaterial);
  solarDisk.name = 'Solar disk';
  solarDisk.center.set(550.5 / 1100, 1 - 549.1 / 1100);
  solarDisk.scale.setScalar(sunRadius * 1100 / 430);
  solarDisk.visible = false;
  rig.add(solarDisk);
  const diagram = new THREE.Group();
  diagram.visible = false;
  rig.add(diagram);
  const camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.05, 80);
  camera.position.set(0, 0, cameraDistance);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.115;
  controls.rotateSpeed = 0.67;
  controls.zoomSpeed = 0.86;
  controls.autoRotateSpeed = 0.65;
  controls.minZoom = 0.5;
  controls.maxZoom = 7;

  let width = 1;
  let height = 1;
  let frame = 0;
  let disposed = false;
  let inView = true;
  let mode = 'overview';
  let selected = null;
  let model;
  let shield;
  const viewOffset = new THREE.Vector2();
  let transition;
  let modelBounds;
  let radiationBounds;
  let previousTime = 0;
  let dirty = true;
  const temp = v();
  const normalEye = v(0, 0, 1);

  function invalidate() {
    dirty = true;
    if (!frame && !disposed && inView && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function relative(point) {
    temp.copy(point).applyQuaternion(rig.quaternion).project(camera);
    return {
      x: (temp.x + 1) * width / 2,
      y: (1 - temp.y) * height / 2,
      visible: Math.abs(temp.x) <= 1 && Math.abs(temp.y) <= 1 && Math.abs(temp.z) <= 1,
    };
  }
  function publishAnchors() {
    if (!model || !onAnchor) return;
    const anchors = {shield: relative(shield.center)};
    for (const [key, point] of Object.entries(axes)) anchors[key] = relative(point);
    if (mode === 'instruments' && instruments[selected]?.point) {
      anchors.instrument = relative(instruments[selected].point);
    }
    onAnchor(anchors);
  }
  function draw(time) {
    frame = 0;
    if (disposed || !inView || document.hidden) return;
    const dt = Math.min((time - previousTime) / 1000 || 0, 0.05);
    previousTime = time;
    if (transition) {
      const step = transition;
      const t = Math.min((time - step.start) / 550, 1);
      const ease = t * t * (3 - 2 * t);
      controls.target.lerpVectors(step.fromTarget, step.target, ease);
      temp.lerpVectors(step.fromEye, step.eye, ease).normalize();
      camera.position.copy(controls.target).addScaledVector(temp, cameraDistance);
      camera.zoom = THREE.MathUtils.lerp(step.fromZoom, step.zoom, ease);
      viewOffset.lerpVectors(step.fromOffset, step.offset, ease);
      updateProjection();
      if (t >= 1) transition = null;
      dirty = true;
    }
    const moved = controls.update(dt);
    if (dirty || moved) {
      renderer.render(scene, camera);
      publishAnchors();
      dirty = false;
    }
    if (transition || moved || controls.autoRotate) invalidate();
  }
  const changed = () => invalidate();
  controls.addEventListener('change', changed);
  function interact() {
    transition = null;
    controls.autoRotate = false;
    onInteract?.();
    invalidate();
  }
  controls.addEventListener('start', interact);

  // The GLB's two empty light nodes sit forty units outside the vehicle.
  // Measure mesh vertices only, so the antennas and probe fill the canvas.
  function getVisibleBounds() {
    const bounds = new THREE.Box3();
    model.updateWorldMatrix(true, true);
    model.traverse((node) => {
      if (!node.isMesh) return;
      const vertices = node.geometry.attributes.position;
      for (let i = 0; i < vertices.count; i++) {
        temp.fromBufferAttribute(vertices, i).applyMatrix4(node.matrixWorld);
        bounds.expandByPoint(temp);
      }
    });
    return bounds;
  }
  function overviewPose(includeDiagram) {
    const bounds = modelBounds.clone();
    if (includeDiagram) bounds.union(radiationBounds);
    const sun = worldPoint(solarDisk.position);
    // Keep the solar centre visible on narrow screens. In radiation mode frame the entire disk.
    const margin = sunRadius * (includeDiagram ? 1.14 : 0.36);
    bounds.expandByPoint(v(sun.x - margin, sun.y - margin, sun.z));
    bounds.expandByPoint(v(sun.x + margin, sun.y + margin, sun.z));
    const size = bounds.getSize(v());
    const center = bounds.getCenter(v());
    const aspect = width / height;
    const span = Math.max(size.y / 0.90, size.x / (aspect * 0.94));
    const target = worldPoint(v(0, 0, 0.12));
    // Shift the optical centre to frame both bodies while keeping the probe as the orbit pivot.
    const offset = new THREE.Vector2((center.x - target.x) / (span * aspect), (target.y - center.y) / span);
    return { target, offset, eye: normalEye, zoom: 8 / span };
  }
  function pose() {
    if (!modelBounds) return null;
    if (mode === 'overview' || mode === 'radiation') return overviewPose(mode === 'radiation');
    const view = mode === 'shield'
      ? { target: v(0, 0, -1.18), eye: v(-0.36, 0.52, -1), size: 3.85 }
      : instruments[selected] || { target: v(0, 0, 0.38), eye: v(0.5, 1, 0.4), size: 4.65 };
    return {
      target: worldPoint(view.target), offset: new THREE.Vector2(), eye: worldPoint(view.eye).normalize(),
      zoom: 8 / (view.size * Math.max(1, height / width)),
    };
  }
  function moveToPose(animate = true) {
    const view = pose();
    if (!view) return;
    transition = null;
    if (animate && !reducedMotion.matches) {
      transition = {
        ...view, start: performance.now(), fromOffset: viewOffset.clone(), fromTarget: controls.target.clone(),
        fromEye: camera.position.clone().sub(controls.target).normalize(), fromZoom: camera.zoom,
      };
    } else {
      controls.target.copy(view.target);
      camera.position.copy(view.target).addScaledVector(view.eye, cameraDistance);
      camera.zoom = view.zoom;
      viewOffset.copy(view.offset);
      updateProjection();
      controls.update();
    }
    invalidate();
  }
  function updateProjection() {
    camera.setViewOffset(width, height, viewOffset.x * width, viewOffset.y * height, width, height);
  }
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const currentZoom = camera.zoom;
    const oldFit = pose()?.zoom;
    width = w;
    height = h;
    camera.left = -4 * width / height;
    camera.right = -camera.left;
    if (oldFit) {
      const fit = pose();
      camera.zoom = currentZoom * fit.zoom / oldFit;
      viewOffset.copy(fit.offset);
    }
    updateProjection();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) invalidate();
  });
  visibility.observe(container);
  document.addEventListener('visibilitychange', invalidate);
  const contextLost = (event) => {
    event.preventDefault();
    onError?.(new Error('WebGL context lost'));
  };
  canvas.addEventListener('webglcontextlost', contextLost);
  resize();

  function zoom(factor) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    transition = null;
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom);
    camera.updateProjectionMatrix();
    invalidate();
  }
  function keydown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(event.key)) return;
    event.preventDefault();
    interact();
    if (event.key === 'Home') return moveToPose();
    if (['+', '=', '-'].includes(event.key)) return zoom(event.key === '-' ? 1 / 1.2 : 1.2);
    const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    if (event.key === 'ArrowLeft') spherical.theta -= 0.14;
    if (event.key === 'ArrowRight') spherical.theta += 0.14;
    if (event.key === 'ArrowUp') spherical.phi -= 0.14;
    if (event.key === 'ArrowDown') spherical.phi += 0.14;
    spherical.makeSafe();
    camera.position.setFromSpherical(spherical).add(controls.target);
    controls.update();
    invalidate();
  }
  canvas.addEventListener('keydown', keydown);

  Promise.all([
    new GLTFLoader().loadAsync(assets + 'model-parker.glb'),
    new THREE.TextureLoader().loadAsync(assets + 'sun-sprite.webp'),
  ]).then(([gltf, solarTexture]) => {
    if (disposed) { solarTexture.dispose(); return; }
    solarTexture.colorSpace = THREE.SRGBColorSpace;
    sunMaterial.map = solarTexture;
    solarDisk.visible = true;
    model = gltf.scene;
    model.traverse((node) => {
      if (node.isMesh) node.castShadow = node.receiveShadow = true;
    });
    shield = measureShield(model);
    alignSunToShield(solarDisk, sunlight, shield, sunDistance);
    rig.add(model);
    modelBounds = getVisibleBounds();
    diagram.add(buildRadiationDiagram(shield, solarDisk.position, model, rig));
    radiationBounds = new THREE.Box3().setFromObject(diagram, true);
    moveToPose(false);
    renderer.render(scene, camera);
    publishAnchors();
    onReady?.();
  }).catch(error => { if (!disposed) onError?.(error); });

  return {
    setMode(nextMode) {
      if (!['overview', 'shield', 'instruments', 'radiation'].includes(nextMode)) return;
      mode = nextMode;
      diagram.visible = mode === 'radiation';
      selected = null;
      moveToPose();
    },
    selectInstrument(id) {
      if (!(id in instruments)) return;
      mode = 'instruments';
      diagram.visible = false;
      selected = id;
      moveToPose();
    },
    setAutoRotate(enabled) { controls.autoRotate = Boolean(enabled); invalidate(); },
    reset() { moveToPose(); },
    zoom,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      document.removeEventListener('visibilitychange', invalidate);
      canvas.removeEventListener('webglcontextlost', contextLost);
      canvas.removeEventListener('keydown', keydown);
      controls.dispose();
      scene.traverse((node) => {
        node.geometry?.dispose();
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (!material) continue;
          for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
          material.dispose();
        }
      });
      reflections.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
