/* ============================================================
   The homepage 3D scene: a dark Hudson, your business adrift on it, one
   swing of the sword, and open blue ocean. Three.js + GSAP ScrollTrigger.

   Models come from Blender (scripts/blender/build-scene.py); the pictures on
   them from scripts/blender/faces.html. Built to js/swft-scene.js with
   `npm run build:motion`, and only loaded when the scene is needed.

   Motion blur works like a film camera with a 180 degree shutter: a moving
   frame is the average of several moments across half of one 24 fps frame.
   ============================================================ */
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import * as S from "./shaders.js";
import atlas from "./faces.json";

const SHUTTER = 0.5 / 24;          // seconds the shutter is open
const CUT_AT = 0.76;               // scroll progress where the swing fires
const V = (x, y, z) => new T.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a, b, t) => a + (b - a) * t;

// Where each thing drifts at first, and its place once it is lined up:
// x, y, z, turn (degrees, around the up axis), size.  "m" is the phone layout.
const PIECES = {
  laptop:   { loose: [1.6, 0.25, -1.6, [-52, 34, 16]], set: [0.1, 0.25, 0, -4, 1.12], m: [0, 1.95, 0, -4, 1] },
  phone:    { loose: [3.9, 0.1, 0.6, [-74, -20, 28]], set: [2.62, 1.3, 0.75, -16, 1.06], m: [1.12, 1.12, 1.1, -12, 0.95] },
  print1:   { loose: [-0.9, 0.05, -3.4, [-80, 10, -30]], set: [-1.15, 3.35, -0.35, 7, 0.95], m: [-1.2, 4.72, 0, 8, 0.78] },
  print2:   { loose: [2.4, 0.05, 1.7, [-84, -30, 42]], set: [0.28, 3.5, -0.45, 0, 0.95], m: [0, 4.82, -0.1, 0, 0.78] },
  print3:   { loose: [5.2, 0.05, -2.6, [-78, 40, -14]], set: [1.72, 3.35, -0.35, -8, 0.95], m: [1.2, 4.72, 0, -8, 0.78] },
  card:     { loose: [0.4, 0.05, 1.1, [-82, 8, -24]], set: [-2.55, 2.42, 0.1, 15, 0.92], m: [-0.92, 1.72, 1.15, 12, 0.72] },
  calendar: { loose: [4.7, 0.2, -0.9, [-60, -34, 20]], set: [-2.55, 0.98, 0.35, 17, 0.95], m: null },
  camera:   { loose: [-0.3, 0.12, -0.4, [-24, 40, -26]], set: [-1.45, 0.42, 1.7, 26, 0.72], m: [-0.98, 0.62, 1.6, 24, 0.72] }
};
const ORDER = ["laptop", "calendar", "print1", "phone", "print2", "card", "print3", "camera"];

export async function mount(root, { gsap, ScrollTrigger, before }) {
  const stage = root.querySelector(".cut__stage");
  const day = root.querySelector(".cut__layer--day");
  const beats = [...root.querySelectorAll(".cut__beat")];
  const meter = root.querySelector(".cut__meter div");
  const coarse = matchMedia("(pointer: coarse)").matches || innerWidth < 860;

  const canvas = document.createElement("canvas");
  canvas.className = "cut__gl"; canvas.setAttribute("aria-hidden", "true");
  const gl = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false });
  gl.outputColorSpace = T.LinearSRGBColorSpace; // the last pass does its own tone and gamma
  gl.toneMapping = T.NoToneMapping; gl.autoClear = false;
  const trash = [];
  const own = (x) => { trash.push(x); return x; };

  /* ---------- Load ---------- */
  const [gltf, tex] = await Promise.all([
    new GLTFLoader().loadAsync("/models/swft-scene.glb?v=20261227"),
    new T.TextureLoader().loadAsync("/images/scene/faces.webp?v=20261227")
  ]);
  tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; own(tex);
  const [aw, ah] = atlas.size;
  function picture(id) {
    const [x, y, w, h] = atlas.faces[id], t = tex.clone();
    t.repeat.set(w / aw, -h / ah); t.offset.set(x / aw, 1 - y / ah); // glTF counts V from the top t.needsUpdate = true;
    return own(t);
  }

  /* ---------- World ---------- */
  const U = { uDay: { value: 0 }, uTime: { value: 0 }, uChop: { value: 1 }, uWake: { value: -1 }, uRefl: { value: 1 }, tMirror: { value: null }, uMirror: { value: new T.Matrix4() }, uPx: { value: 1000 } };
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(36, 1, 0.1, 400), mirrorCam = new T.PerspectiveCamera();
  const shader = (v, f, o = {}) => own(new T.ShaderMaterial({ uniforms: U, vertexShader: v, fragmentShader: f, ...o }));

  const dome = new T.Mesh(own(new T.SphereGeometry(200, 48, 24)), shader(S.domeVert, S.domeFrag, { side: T.BackSide, depthWrite: false }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);

  // Water: rings that get wider with distance, so detail sits near the camera
  const seg = coarse ? 120 : 200, rings = coarse ? 90 : 150, pos = [], idx = [];
  for (let r = 0; r <= rings; r++) { const d = 0.4 + 0.02 * r + 170 * Math.pow(r / rings, 3.2);
    for (let s = 0; s <= seg; s++) { const a = (s / seg) * Math.PI * 1.1 - Math.PI * 1.05; pos.push(Math.cos(a) * d, 0, Math.sin(a) * d); } }
  for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const wg = own(new T.BufferGeometry()); wg.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); wg.setIndex(idx);
  const water = new T.Mesh(wg, shader(S.waterVert, S.waterFrag, { side: T.DoubleSide })); water.frustumCulled = false; scene.add(water);

  const N = 260, seeds = new Float32Array(N * 4).map(() => Math.random());
  const sg = own(new T.BufferGeometry()); sg.setAttribute("position", new T.BufferAttribute(new Float32Array(N * 3), 3)); sg.setAttribute("aSeed", new T.BufferAttribute(seeds, 4));
  const spray = new T.Points(sg, shader(S.sprayVert, S.sprayFrag, { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
  spray.frustumCulled = false; spray.visible = false; scene.add(spray);

  // Light for the objects comes from the same two skies
  const pm = new T.PMREMGenerator(gl), envScene = new T.Scene(); envScene.add(dome.clone());
  const envs = [0, 1].map((d) => { U.uDay.value = d; return own(pm.fromScene(envScene, 0.02, 0.1, 500)); });
  const studio = own(pm.fromScene(new RoomEnvironment(), 0.01));
  pm.dispose(); U.uDay.value = 0;
  const key = new T.DirectionalLight(0xffffff, 1), fill = new T.DirectionalLight(0xffffff, 1);
  scene.add(key, fill);

  const mats = {}, faces = [];
  const pieces = {}; let sword, city;
  gltf.scene.updateMatrixWorld(true);
  for (const o of [...gltf.scene.children]) {
    o.traverse((m) => {
      if (!m.isMesh) return;
      own(m.geometry); const src = m.material;
      if (src.name.startsWith("face_")) {
        const id = src.name.slice(5), pair = [picture(id + "-old"), picture(id + "-new")];
        const lit = id === "laptop" || id === "phone";
        m.material = own(new T.MeshStandardMaterial({ roughness: lit ? 0.22 : 0.75, map: pair[0], emissiveMap: pair[0], emissive: 0xffffff }));
        faces.push({ m: m.material, pair, glow: lit ? [id === "phone" ? 0.5 : 0.16, 0.42] : [0.05, 0.10], base: lit ? [0.2, 0.8] : [0.62, 0.72] });
      } else m.material = mats[src.name] || (mats[src.name] = own(src.clone()));
    });
    if (o.name === "skyline") { city = o; o.traverse((m) => { if (m.isMesh) m.material = shader(S.cityVert, S.cityFrag); }); }
    else if (o.name === "sword") sword = o;
    else if (PIECES[o.name]) pieces[o.name] = o;
  }
  city.position.set(3, 0, -74); city.scale.setScalar(1.02); scene.add(city);
  const fleet = new T.Group(); scene.add(fleet);
  const list = ORDER.map((name, i) => {
    const g = new T.Group(); g.add(pieces[name]); fleet.add(g);
    const p = PIECES[name], r = p.loose[3].map(T.MathUtils.degToRad);
    return { name, g, p, i, start: 0.13 + i * 0.058, q0: new T.Quaternion().setFromEuler(new T.Euler(r[0], r[1], r[2], "YXZ")) };
  });

  /* ---------- The swing: its own little world, right in front of the lens ---------- */
  const bladeScene = new T.Scene(), bladeCam = new T.PerspectiveCamera(40, 1, 0.1, 100);
  bladeCam.position.z = 11; bladeScene.environment = studio.texture; bladeScene.environmentIntensity = 0.85; // a studio with softboxes, so the steel has edges to catch
  const bl = new T.DirectionalLight(0xbfd8ff, 1.6); bl.position.set(-3, 5, 6); bladeScene.add(bl);
  const swing = new T.Group(); swing.add(sword); bladeScene.add(swing);

  /* ---------- Targets and full-screen passes ---------- */
  const rt = (o) => own(new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o }));
  const shot = rt({ depthBuffer: true, samples: coarse ? 2 : 4 }), sum = rt(), nightRT = rt(), bladeShot = rt({ depthBuffer: true, samples: 4 }), bladeRT = rt(), mirror = rt({ depthBuffer: true });
  U.tMirror.value = mirror.texture;
  const quad = new T.Mesh(own(new T.PlaneGeometry(2, 2))); quad.frustumCulled = false;
  const quadScene = new T.Scene(); quadScene.add(quad); const quadCam = new T.Camera();
  const add = own(new T.ShaderMaterial({ uniforms: { t: { value: null }, w: { value: 1 } }, vertexShader: S.quadVert, fragmentShader: "varying vec2 vUv; uniform sampler2D t; uniform float w; void main(){ gl_FragColor=texture2D(t,vUv)*w; }",
    transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor }));
  const F = { tMain: { value: null }, tNight: { value: nightRT.texture }, tBlade: { value: bladeRT.texture }, uRes: { value: new T.Vector2(1, 1) }, uOpen: { value: 0 }, uOpen0: { value: 0 }, uBlade: { value: 0 }, uSplit: { value: 0 }, uTime: { value: 0 }, uShade: { value: 1 } };
  const final = own(new T.ShaderMaterial({ uniforms: F, defines: { TAPS: coarse ? 6 : 12 }, vertexShader: S.quadVert, fragmentShader: S.finalFrag, depthTest: false, depthWrite: false }));
  function pass(material, target) { quad.material = material; gl.setRenderTarget(target); gl.render(quadScene, quadCam); }
  function accumulate(src, target, n, first) { if (first) { gl.setRenderTarget(target); gl.setClearColor(0, 0); gl.clear(); } add.uniforms.t.value = src.texture; add.uniforms.w.value = 1 / n; pass(add, target); }

  /* ---------- State ---------- */
  let W = 1, H = 1, narrow = false, quality = 1, fit = { x: 0, y: 0, s: 1 };
  const st = { p: 0 };                    // scroll progress, eased by ScrollTrigger's scrub
  const cut = { open: 0, blade: 0 };      // the swing's own clock
  let isCut = false, tl = null, cutTime = -99, seen = false, dead = false, last = 0, prevP = 0, slowFor = 0, fastFor = 0;
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const qa = new T.Quaternion(), qb = new T.Quaternion(), eu = new T.Euler(), va = V(0, 0, 0), look = V(0, 0, 0);

  function layout() {
    const r = stage.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    narrow = innerWidth <= 860;
    const cap = coarse ? 0.95e6 : 2.1e6, ratio = Math.min(devicePixelRatio || 1, coarse ? 2 : 1.75, Math.sqrt(cap / (W * H))) * quality;
    gl.setPixelRatio(ratio); gl.setSize(W, H, false);
    const w = Math.round(W * ratio), h = Math.round(H * ratio);
    for (const t of [shot, sum, nightRT, bladeRT, bladeShot]) t.setSize(w, h);
    mirror.setSize(Math.round(w * 0.5), Math.round(h * 0.5));
    F.uRes.value.set(w, h); U.uPx.value = h; F.uShade.value = narrow ? 0 : 1;
    cam.aspect = bladeCam.aspect = W / H; cam.fov = narrow ? 44 : 36; cam.updateProjectionMatrix(); bladeCam.updateProjectionMatrix();
    // Fit the line-up beside the words (or under them on a phone)
    const dist = 10.2, vh = 2 * dist * Math.tan(T.MathUtils.degToRad(cam.fov / 2)), vw = vh * cam.aspect;
    if (narrow) { const s = Math.min((vw * 0.94) / 4.2, (vh * 0.5) / 5.6); fit = { x: 0, s }; }
    else { const s = Math.min((vw * 0.57) / 6.9, (vh * 0.70) / 4.3); fit = { x: vw * 0.5 - (6.9 * s) / 2 - vw * 0.06, s }; }
    sizeWater();
  }
  function sizeWater() { water.position.set(0, 0, 0); }

  // Everything on screen is a pure function of scroll, time and night/day,
  // so the shutter can ask for any moment it likes.
  function pose(p, t, d) {
    U.uDay.value = d; U.uTime.value = t;
    const calmed = ease(clamp((p - 0.08) / 0.58)), chop = d ? 0.62 : mix(1.35, 0.14, calmed);
    U.uChop.value = chop; U.uWake.value = d ? t - cutTime : -1; spray.visible = d === 1 && t - cutTime < 1.7;
    city.visible = !d;
    // Camera: low over the river, then up and square to the work; forward after the cut
    const a = ease(clamp(p / 0.62)), after = d ? clamp((p - CUT_AT) / (1 - CUT_AT)) : 0;
    const settle = d ? 1 - Math.exp(-(t - cutTime) * 2.2) : 0;
    cam.position.set(mix(-2.6, 0, a) + mouse.sx * 0.35, mix(0.85, narrow ? 3.0 : 2.35, a) + mouse.sy * 0.18, mix(8.2, 10.2, a) - after * 0.9 - (d ? (1 - settle) * -1.5 : 0));
    look.set(mix(1.6, 0, a) + mouse.sx * 0.1, mix(1.5, narrow ? 3.25 : 1.95, a), 0);
    cam.up.set(Math.sin(mix(0.07, 0, a)), 1, 0); cam.lookAt(look); cam.updateMatrixWorld();
    water.position.set(cam.position.x, 0, cam.position.z);

    for (const o of list) {
      const to = narrow ? o.p.m : o.p.set; o.g.visible = !!to; if (!to) continue;
      const k = ease(clamp((p - o.start) / 0.2)), L = o.p.loose;
      const lx = narrow ? (L[0] - 2.1) * 0.62 : L[0] * 1.02, lz = narrow ? L[2] * 0.9 - 0.4 : L[2];
      const [h, gx, gz] = S.waveAt(lx, lz, t, chop);
      const drift = Math.sin(t * 0.35 + o.i * 1.9) * 0.16;
      const arc = Math.sin(k * Math.PI) * 0.7;
      const bob = Math.sin(t * 0.9 + o.i * 1.3) * 0.035;
      va.set(mix(lx + drift, fit.x + to[0] * fit.s, k), mix(L[1] + h, (narrow ? 0.05 : 0.1) + to[1] * fit.s + bob, k) + arc, mix(lz + drift * 0.6, to[2] * fit.s, k));
      o.g.position.copy(va); o.g.scale.setScalar(mix(narrow ? 0.62 : 0.86, to[4] * fit.s, k));
      qa.setFromEuler(eu.set(gz * 1.2, 0, -gx * 1.2)).multiply(o.q0);
      qb.setFromEuler(eu.set(Math.sin(t * 0.8 + o.i) * 0.012 - mouse.sy * 0.03, T.MathUtils.degToRad(to[3]) + mouse.sx * 0.07, Math.sin(t * 0.7 + o.i * 2.1) * 0.012));
      o.g.quaternion.copy(qa).slerp(qb, k);
    }
  }
  function dress(d) { // night and day pictures, colors and light
    scene.environment = envs[d].texture; scene.environmentIntensity = d ? 0.62 : 2.6;
    key.position.set(...(d ? [4.5, 6, 5] : [-5, 6, 4])); key.color.set(d ? 0xfff1d8 : 0xa9c4ff); key.intensity = d ? 1.75 : 1.0;
    fill.position.set(...(d ? [-6, 3, 6] : [5, 2, -6])); fill.color.set(d ? 0x9fd0ff : 0xffb27a); fill.intensity = d ? 0.7 : 0.9;
    for (const f of faces) { f.m.map = f.m.emissiveMap = f.pair[d]; f.m.color.setScalar(f.base[d]); f.m.emissiveIntensity = f.glow[d]; }
    mats.paper.color.setScalar(d ? 0.86 : 0.42); mats.signal.color.setRGB(1, d ? 0.1 : 0.075, 0.035).multiplyScalar(d ? 1 : 0.5);
  }

  function renderMirror() {
    mirrorCam.copy(cam); mirrorCam.position.y *= -1; mirrorCam.up.set(-cam.up.x, cam.up.y, 0);
    mirrorCam.lookAt(look.x, -look.y, look.z); mirrorCam.updateMatrixWorld(); mirrorCam.projectionMatrix.copy(cam.projectionMatrix);
    U.uMirror.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    const sv = spray.visible; water.visible = dome.visible = spray.visible = false;
    gl.setRenderTarget(mirror); gl.setClearColor(0, 0); gl.clear(); gl.render(scene, mirrorCam);
    water.visible = dome.visible = true; spray.visible = sv;
  }
  function world(p, t, d, n, dp, target) { // one frame, averaged over the open shutter
    dress(d);
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) - 0.5 : 0;
      pose(clamp(p + dp * k), t + SHUTTER * k, d);
      if (i === 0) renderMirror();
      gl.setRenderTarget(shot); gl.clear(); gl.render(scene, cam);
      accumulate(shot, target, n, i === 0);
    }
  }
  function swingAt(b) { // along the same line the night is cut on
    const vh = 2 * 11 * Math.tan(T.MathUtils.degToRad(20)), vw = vh * bladeCam.aspect;
    const ang = Math.atan2(0.36 * vh, vw), L = Math.hypot(vw, 0.36 * vh), s = clamp(L / 13, 0.42, 1);
    // The tip draws the line; the hand leads low, then the blade whips through
    const tip = mix(-L * 0.62, L * 0.66, b), turn = ang + mix(2.35, 0.55, ease(b)), len = 9.2 * s;
    swing.scale.setScalar(s); swing.rotation.set(0, 0, turn); swing.rotateX(mix(-0.35, 0.5, b));
    swing.position.set(Math.cos(ang) * tip - Math.cos(turn) * len, Math.sin(ang) * tip - Math.sin(turn) * len, 0.4);
  }

  /* ---------- The cut ---------- */
  function setCut(open, instant) {
    if (open === isCut) return;
    isCut = open; if (tl) tl.kill();
    root.classList.toggle("is-cut", open);
    if (instant) { cut.open = open ? 1 : 0; cut.blade = 0; cutTime = -99; tl = null; return; }
    dress(0); world(open ? st.p : CUT_AT - 0.03, now(), 0, 1, 0, nightRT);
    tl = gsap.timeline({ onComplete() { tl = null; cut.blade = 0; } });
    if (open) {
      cutTime = now() + 0.2; cut.open = 0;
      tl.fromTo(cut, { blade: 0.001 }, { blade: 1, duration: 0.42, ease: "power2.in" }, 0)
        .to(cut, { open: 1, duration: 0.72, ease: "power4.inOut" }, 0.2);
    } else { cutTime = -99; cut.blade = 0; tl.to(cut, { open: 0, duration: 0.45, ease: "power3.inOut" }); }
  }
  const now = () => performance.now() / 1000;

  function words(p) {
    const beat = p < 0.15 ? 0 : p < 0.66 ? 1 : 2;
    beats.forEach((b, i) => b.classList.toggle("is-on", i === beat));
    root.classList.toggle("is-ready", p >= 0.66);
    meter.style.setProperty("--p", clamp(p / CUT_AT).toFixed(4));
  }

  let lastBlade = 0, lastOpen = 0;
  function draw() {
    const t = now(), dt = clamp(t - last, 0.004, 0.1); last = t;
    mouse.sx += (mouse.x - mouse.sx) * 0.06; mouse.sy += (mouse.y - mouse.sy) * 0.06;
    const p = st.p, speed = (p - prevP) / dt; prevP = p; // scroll progress per second
    if (!isCut && p >= CUT_AT) setCut(true); else if (isCut && p < CUT_AT - 0.03) setCut(false);
    words(p);
    const splitting = !!tl;
    const dp = clamp(speed * SHUTTER, -0.03, 0.03);
    const n = splitting ? 1 : Math.min(coarse ? 3 : quality < 0.8 ? 4 : 7, 1 + Math.floor(Math.abs(dp) * 1100));
    const d = isCut || splitting ? 1 : 0;
    world(p, t, d, n, n > 1 ? dp : 0, sum);
    // Values change so fast during the swing that the shutter covers a real distance
    F.uOpen.value = cut.open; F.uOpen0.value = mix(cut.open, lastOpen, clamp(SHUTTER / dt)); lastOpen = cut.open;
    F.uSplit.value = splitting ? 1 : 0; F.uBlade.value = splitting && cut.blade > 0 && cut.blade < 1 ? 1 : 0;
    if (F.uBlade.value) {
      const m = coarse ? 8 : 16, back = mix(cut.blade, lastBlade, clamp(SHUTTER / dt));
      for (let i = 0; i < m; i++) { swingAt(mix(back, cut.blade, i / (m - 1))); gl.setRenderTarget(bladeShot); gl.setClearColor(0, 0); gl.clear(); gl.render(bladeScene, bladeCam); accumulate(bladeShot, bladeRT, m, i === 0); }
    }
    lastBlade = cut.blade; F.uTime.value = t; F.tMain.value = sum.texture;
    pass(final, null);
    // Keep it smooth: drop resolution on slow devices, before anyone notices
    if (!splitting && dt > 0.03) { if (++slowFor > 24 && quality > 0.45) { quality *= 0.8; slowFor = 0; layout(); } } else slowFor = Math.max(0, slowFor - 0.5);
  }
  const tick = () => { if (seen && !dead && !document.hidden) draw(); };

  /* ---------- Wire up ---------- */
  layout();
  gl.compile(scene, cam); swingAt(0.5); gl.compile(bladeScene, bladeCam);
  if (before) before(); // the 2D version steps aside
  stage.insertBefore(canvas, stage.firstChild);
  root.classList.add("is-live", "is-3d");
  const trigger = ScrollTrigger.create({ trigger: root, start: "top top", end: "bottom bottom", animation: gsap.fromTo(st, { p: 0 }, { p: 1, ease: "none" }), scrub: 0.7 });
  const io = new IntersectionObserver((es) => {
    seen = es[es.length - 1].isIntersecting;
    if (!seen) { trigger.refresh(); st.p = trigger.progress; prevP = st.p; setCut(st.p >= CUT_AT, true); words(st.p); }
    last = now();
  }, { rootMargin: "10% 0px" });
  io.observe(root);
  gsap.ticker.add(tick);
  const onSize = () => layout();
  const ro = new ResizeObserver(onSize); ro.observe(stage);
  const onMove = (e) => { mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = 1 - (e.clientY / innerHeight) * 2; };
  if (!coarse) addEventListener("pointermove", onMove, { passive: true });
  // Tabbing to the button in the finished half brings that half into view
  const onFocus = () => { if (!isCut) { const r = root.getBoundingClientRect(); scrollTo(0, scrollY + r.bottom - stage.offsetHeight - 2); } };
  day.addEventListener("focusin", onFocus);
  st.p = prevP = trigger.progress; if (st.p >= CUT_AT) setCut(true, true); words(st.p); draw();

  return {
    canvas, redraw: draw,
    hold(sec) { if (tl) tl.pause(sec); }, // for looking at one moment of the cut
    state: () => ({ p: st.p, isCut, quality, busy: !!tl, calls: gl.info.render.calls }),
    destroy() {
      if (dead) return; dead = true;
      gsap.ticker.remove(tick); if (tl) tl.kill(); trigger.kill(); io.disconnect(); ro.disconnect();
      removeEventListener("pointermove", onMove); day.removeEventListener("focusin", onFocus);
      trash.forEach((x) => x.dispose && x.dispose()); gl.dispose(); gl.forceContextLoss(); canvas.remove();
      root.classList.remove("is-live", "is-3d", "is-cut", "is-ready");
    }
  };
}
