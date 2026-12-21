// Shared three.js helpers for the time tagger pages: load a time tagger model, find its SMA
// connectors, and mount drag-to-rotate product viewers. Finished models (Blender exports with
// their own materials and printed labels) are shown as they are; a raw CAD export without
// textures gets the product finish (black anodised enclosure, gold SMA connectors, white logo).
import * as THREE from './vendor/three/three.module.js';
import { GLTFLoader } from './vendor/three/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/three/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from './vendor/three/environments/RoomEnvironment.js';

export { THREE };

const BASE = new URL('../', import.meta.url); // site/assets/
const LOGO_URL = new URL('images/time-taggers/nexatom-logo-white.png', BASE).href;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) {
    return false;
  }
}

export function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function isConnector(obj) {
  for (let o = obj; o; o = o.parent) {
    if (/SMA|PLUGIN/i.test(o.name || '')) return true;
  }
  return false;
}

const anodised = new THREE.MeshStandardMaterial({ color: 0x1c2125, metalness: 0.55, roughness: 0.42 });
const anodisedEdge = new THREE.MeshStandardMaterial({ color: 0x111417, metalness: 0.5, roughness: 0.5 });
const gold = new THREE.MeshStandardMaterial({ color: 0xd8b25e, metalness: 1.0, roughness: 0.28 });

function styleModel(root, finished) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (isConnector(o)) {
      if (!finished) o.material = gold;
      o.userData.connector = true;
      return;
    }
    if (finished) return;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    const c = src && src.color ? src.color : new THREE.Color(0.5, 0.5, 0.5);
    const max = Math.max(c.r, c.g, c.b), min = Math.min(c.r, c.g, c.b);
    if (max - min < 0.08) {
      // Neutral CAD greys are the aluminium enclosure, caps and screws.
      o.material = max < 0.12 ? anodisedEdge : anodised;
    }
  });
}

let logoImagePromise = null;
function logoImage() {
  if (!logoImagePromise) {
    logoImagePromise = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = LOGO_URL;
    });
  }
  return logoImagePromise;
}

async function addLogo(root, top, opts) {
  const img = await logoImage();
  if (!img) return;
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  // The logo reads along the long (Z) axis of the enclosure, as on the real panel.
  const width = top.sizeZ * (opts.logoWidth || 0.34);
  const height = width * (img.height / img.width);
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.92 })
  );
  plane.rotation.order = 'YXZ';
  plane.rotation.x = -Math.PI / 2;
  plane.rotation.y = opts.logoFlip ? -Math.PI / 2 : Math.PI / 2;
  const along = opts.logoOffset || 0; // fraction of the long side, + towards +Z
  plane.position.set(top.centerX, top.y + 0.0003, top.centerZ + along * top.sizeZ);
  plane.renderOrder = 2;
  root.add(plane);
}

const cache = new Map();

/**
 * Load a model and return { object, size, connectors } where object is centred on the origin
 * (top face up, +Y), size is its bounding box size and connectors are the SMA tip positions
 * in the object's local space, sorted front-to-back then left-to-right.
 */
export function loadTagger(url, opts = {}) {
  const key = url + JSON.stringify(opts);
  if (!cache.has(key)) {
    cache.set(key, new Promise((resolve, reject) => {
      // The web models are packed with gltfpack (meshopt compression), so the loader needs its decoder.
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(url, async (gltf) => {
        const inner = gltf.scene;
        // A model with its own textures already carries its finish and printed labels.
        const finished = (gltf.parser.json.textures || []).length > 0;
        styleModel(inner, finished);
        inner.updateMatrixWorld(true);

        const body = new THREE.Box3();
        const conn = [];
        inner.traverse((o) => {
          if (!o.isMesh) return;
          const b = new THREE.Box3().setFromObject(o);
          if (o.userData.connector) conn.push(b);
          else body.union(b);
        });
        const centre = body.getCenter(new THREE.Vector3());
        inner.position.sub(centre);
        const object = new THREE.Group();
        object.add(inner);

        const top = {
          y: body.max.y - centre.y,
          centerX: 0,
          centerZ: 0,
          sizeX: body.max.x - body.min.x,
          sizeZ: body.max.z - body.min.z,
        };
        if (!finished) await addLogo(object, top, opts);

        // One point per connector: the top centre of its box (merging boxes of multi-mesh parts).
        const pts = [];
        conn.forEach((b) => {
          const c = b.getCenter(new THREE.Vector3());
          const p = new THREE.Vector3(c.x - centre.x, b.max.y - centre.y, c.z - centre.z);
          const near = pts.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.004);
          if (near) near.y = Math.max(near.y, p.y);
          else pts.push(p);
        });
        pts.sort((a, b) => (Math.abs(a.z - b.z) > 0.004 ? a.z - b.z : a.x - b.x));

        resolve({ object, size: body.getSize(new THREE.Vector3()), connectors: pts });
      }, undefined, reject);
    }));
  }
  return cache.get(key).then((m) => ({
    object: m.object.clone(true),
    size: m.size.clone(),
    connectors: m.connectors.map((p) => p.clone()),
  }));
}

export function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function makeScene(renderer) {
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(0.6, 1.4, 0.8);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  return scene;
}

/**
 * Product viewer: <div class="tt-viewer" data-model="..."> with a fallback <img>.
 * Loads when scrolled near, idles with a slow sway and rotates on drag.
 */
export function mountViewer(el) {
  if (!webglAvailable()) return;
  const url = new URL(el.dataset.model, document.baseURI).href;
  const opts = el.dataset.logo ? JSON.parse(el.dataset.logo) : {};
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  el.prepend(canvas);
  const renderer = makeRenderer(canvas);
  const scene = makeScene(renderer);
  const camera = new THREE.PerspectiveCamera(28, 4 / 3, 0.01, 10);
  const pivot = new THREE.Group();
  scene.add(pivot);

  let visible = false, ready = false, dragging = false, lastX = 0, userYaw = 0, t0 = performance.now();
  const still = reducedMotion();

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // One render loop at most: a quick hide-and-show must not start a second one.
  let looping = false;
  function start() {
    if (looping || !visible || !ready) return;
    looping = true;
    requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!visible) { looping = false; return; }
    const sway = still ? 0 : Math.sin((now - t0) / 2400) * 0.35;
    pivot.rotation.y = Math.PI / 2 - 0.45 + sway + userYaw;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  loadTagger(url, opts).then(({ object, size }) => {
    pivot.add(object);
    const span = Math.max(size.x, size.z);
    camera.position.set(0, span * 1.55, span * 1.95);
    camera.lookAt(0, -size.y * 0.15, 0);
    pivot.rotation.x = 0;
    resize();
    ready = true;
    el.classList.add('is-live');
    start();
  }).catch(() => canvas.remove());

  new IntersectionObserver((entries) => {
    const was = visible;
    visible = entries[0].isIntersecting;
    if (visible && !was) start();
  }, { rootMargin: '120px' }).observe(el);

  window.addEventListener('resize', () => { if (ready) resize(); });

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    userYaw += (e.clientX - lastX) * 0.01;
    lastX = e.clientX;
  });
  const stop = () => { dragging = false; };
  canvas.addEventListener('pointerup', stop);
  canvas.addEventListener('pointercancel', stop);
}

export function mountAllViewers() {
  document.querySelectorAll('.tt-viewer[data-model]').forEach((el) => {
    // Defer the download until the viewer is close to the viewport.
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        io.disconnect();
        mountViewer(el);
      }
    }, { rootMargin: '300px' });
    io.observe(el);
  });
}
