// What things are made of. The fine grain (leather, brushed metal, paper, cloth)
// is drawn here at start-up, so it costs nothing to download.
import * as T from "three";

const N = 256, wrap = (i) => (i + N) % N;
function random(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
function white(seed) { const r = random(seed), a = new Float32Array(N * N); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
function blur(a, rx, ry) { // box blur that wraps, so tiles meet
  const pass = (src, r, sx, sy) => { if (!r) return src; const o = new Float32Array(N * N), w = 1 / (r * 2 + 1);
    for (let j = 0; j < N; j++) { let s = 0; const at = (i) => (sx ? j * N + wrap(i) : wrap(i) * N + j); for (let i = -r; i <= r; i++) s += src[at(i)]; for (let i = 0; i < N; i++) { o[at(i)] = s * w; s += src[at(i + r + 1)] - src[at(i - r)]; } } return o; };
  return pass(pass(a, rx, 1, 0), ry, 0, 1);
}
const level = (a) => { let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return a.map((v) => (v - lo) / (hi - lo)); };
function pebbles(cells, seed) { // rounded cells with creases between them
  const r = random(seed), P = []; for (let i = 0; i < cells * cells; i++) P.push(r() * 0.86, r() * 0.86);
  const a = new Float32Array(N * N), k = cells / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const fx = x * k, fy = y * k, cx = Math.floor(fx), cy = Math.floor(fy); let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = (((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells)) * 2, dx = cx + i + P[q] - fx, dy = cy + j + P[q + 1] - fy, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    a[y * N + x] = Math.min(1, (d2 - d1) * 2.6) * (1 - d1 * 0.35);
  }
  return blur(a, 1, 1);
}
function texture(bytes, w, h, srgb) {
  const t = new T.DataTexture(bytes, w, h, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t;
}
function bumps(h, depth) {
  const o = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (h[y * N + wrap(x - 1)] - h[y * N + wrap(x + 1)]) * depth, dy = (h[wrap(y - 1) * N + x] - h[wrap(y + 1) * N + x]) * depth, l = 127 / Math.hypot(dx, dy, 1);
    o[i * 4] = 128 + dx * l; o[i * 4 + 1] = 128 + dy * l; o[i * 4 + 2] = 128 + l; o[i * 4 + 3] = 255;
  }
  return texture(o, N, N);
}
function shine(h, lo, hi) { const o = new Uint8Array(N * N * 4); h.forEach((v, i) => { o[i * 4 + 1] = 255 * (lo + (hi - lo) * v); o[i * 4 + 2] = 255; o[i * 4 + 3] = 255; }); return texture(o, N, N); }

// The blade: mirror steel, a grey ridge, and the milky wave of a hardened edge
function hamon() {
  const W = 1024, H = 64, c = new Uint8Array(W * H * 4), g = new Uint8Array(W * H * 4), r = random(8), ph = [r() * 9, r() * 9, r() * 9], grit = white(5);
  for (let x = 0; x < W; x++) {
    const u = (x / W) * 62, line = 0.36 + 0.055 * Math.sin(u + ph[0]) + 0.035 * Math.sin(u * 2.3 + ph[1]) + 0.02 * Math.sin(u * 5.1 + ph[2]);
    for (let y = 0; y < H; y++) {
      const v = y / H, i = (y * W + x) * 4, n = grit[(y * N + ((x * 3) % N)) % (N * N)], edge = Math.max(0, Math.min(1, (line - v) * 9 + (n - 0.5) * 0.9)), mist = Math.exp(-Math.pow((v - line) * 15, 2));
      const tone = 212 + edge * 30 + mist * 13 - (v > 0.93 ? 60 : 0) + (n - 0.5) * 8;
      c[i] = tone - 3; c[i + 1] = tone; c[i + 2] = Math.min(255, tone + 5); c[i + 3] = 255;
      g[i + 1] = 255 * (0.07 + edge * 0.24 + mist * 0.10 + n * 0.03 + (v > 0.93 ? 0.25 : 0)); g[i + 2] = 255; g[i + 3] = 255;
    }
  }
  const a = texture(c, W, H, true), b = texture(g, W, H); a.wrapT = b.wrapT = T.ClampToEdgeWrapping; return [a, b];
}

export function surfaces(own, ao, picture) {
  const grainH = level(blur(white(1), 1, 1)), fibre = level(blur(white(2), 5, 1).map((v, i, a) => v + a[(i * 7) % a.length] * 0.4)), cloud = level(blur(blur(blur(white(3), 9, 9), 9, 9), 7, 7));
  const hide = pebbles(26, 4), weave = new Float32Array(N * N).map((_, i) => { const x = i % N, y = (i / N) | 0; return ((((x >> 3) + (y >> 3)) & 1 ? Math.sin(((x % 8) / 8) * Math.PI) : Math.sin(((y % 8) / 8) * Math.PI)) + grainH[i] * 0.3) / 1.3; });
  const maps = { grain: bumps(grainH, 1.1), leather: bumps(hide, 2.3), paper: bumps(fibre, 1.0), weave: bumps(weave, 1.6), smudge: shine(cloud, 0.62, 1) };
  Object.values(maps).forEach(own);
  const sized = (t, k) => { const c = own(t.clone()); c.repeat.set(k, k); c.needsUpdate = true; return c; };
  const make = (o, C = T.MeshStandardMaterial) => {
    const { bump, amount = 1, tile = 1, wear, ...rest } = o;
    const m = own(new C({ aoMap: ao, aoMapIntensity: 1, ...rest })); if (ao) m.aoMap = ao;
    if (bump) { m.normalMap = sized(maps[bump], tile); m.normalScale.setScalar(amount); }
    if (wear) m.roughnessMap = sized(maps.smudge, wear);
    return m;
  };
  const metal = (hex, rough, o) => make({ color: hex, metalness: 1, roughness: rough, ...o });
  const [bladeMap, bladeRough] = hamon().map(own);
  // Glass only adds light: what is behind it stays visible, and the coating tints the reflections
  const lens = own(new T.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.02, iridescence: 0.55, iridescenceIOR: 1.38, iridescenceThicknessMinimum: 330, iridescenceThicknessMaximum: 330, ior: 1.5, envMapIntensity: 0.7, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  return {
    alu: metal(0x9b9da1, 0.4, { bump: "grain", amount: 0.16, tile: 5, wear: 0.45 }),
    polish: metal(0xb9bbc0, 0.2, { wear: 0.9 }),
    steel: metal(0xc9ccd2, 0.16),
    iron: metal(0x3a3a3e, 0.5, { bump: "leather", amount: 0.25, tile: 2 }),
    barrel: make({ color: 0x141416, metalness: 0.55, roughness: 0.46, bump: "grain", amount: 0.22, tile: 6, wear: 0.8 }),
    black: make({ color: 0x070708, roughness: 0.55 }),
    gloss: make({ color: 0x030304, roughness: 0.07, wear: 0.6 }),
    leather: make({ color: 0x17161a, roughness: 0.62, bump: "leather", amount: 0.9, tile: 1.7 }),
    paper: make({ color: 0xe4e1d8, roughness: 0.88, bump: "paper", amount: 0.35, tile: 2.2 }),
    signal: make({ color: 0xff3d14, roughness: 0.42, bump: "grain", amount: 0.06, tile: 4 }),
    blade: metal(0xffffff, 1, { map: bladeMap, roughnessMap: bladeRough }),
    wrap: make({ color: 0x0c0c0e, roughness: 0.78, bump: "weave", amount: 0.8, tile: 2.2 }),
    skin: make({ color: 0xcfc6b4, roughness: 0.5, bump: "leather", amount: 0.7, tile: 2 }),
    img_keys: make({ map: picture("keys"), roughness: 0.6 }),
    img_lensring: make({ map: picture("lensring"), roughness: 0.42 }),
    img_badge: own(new T.MeshStandardMaterial({ map: picture("badge"), transparent: true, roughness: 0.45 })),
    lens
  };
}
