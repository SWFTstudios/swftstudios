// Reads models/swft-scene.bin (written by scripts/blender/build-scene.py):
// gzip around a small header and, for every mesh, columns of 16-bit differences.
import { BufferGeometry, BufferAttribute, Mesh, Group } from "three";

export async function loadModel(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("model " + res.status);
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const hl = new DataView(buf).getUint32(0, true), bytes = new Uint8Array(buf);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + hl)));
  let at = 4 + hl;
  const column = (n) => { const o = new Uint16Array(n); for (let i = 0; i < n; i++) o[i] = bytes[at + i] | (bytes[at + n + i] << 8); at += n * 2; return o; };
  const running = (n) => { const c = column(n), o = new Int32Array(n); let v = 0; for (let i = 0; i < n; i++) { const d = c[i]; v += d & 1 ? -((d + 1) >> 1) : d >> 1; o[i] = v; } return o; };
  const groups = {};
  for (const h of head) {
    const n = h.v, geo = new BufferGeometry();
    const p = [running(n), running(n), running(n)], o = [running(n), running(n)];
    const ao = h.ao && [running(n), running(n)], uv = h.uv ? [running(n), running(n)] : null, side = uv ? null : running(n);
    const pos = new Float32Array(n * 3), nor = new Int16Array(n * 4), uv0 = new Float32Array(n * 2), uv1 = h.ao ? new Uint16Array(n * 2) : null, k = h.s / 16383;
    for (let i = 0; i < n; i++) {
      const x = (pos[i * 3] = h.lo[0] + p[0][i] * k), y = (pos[i * 3 + 1] = h.lo[1] + p[1][i] * k), z = (pos[i * 3 + 2] = h.lo[2] + p[2][i] * k);
      let a = (o[0][i] / 4095) * 2 - 1, b = (o[1][i] / 4095) * 2 - 1; const c = 1 - Math.abs(a) - Math.abs(b);
      if (c < 0) { const t = a; a = (1 - Math.abs(b)) * (a >= 0 ? 1 : -1); b = (1 - Math.abs(t)) * (b >= 0 ? 1 : -1); }
      const l = 32767 / Math.hypot(a, b, c); nor[i * 4] = a * l; nor[i * 4 + 1] = b * l; nor[i * 4 + 2] = c * l;
      // Pictures carry their own coordinates; everything else gets its grain from the side it faces
      if (uv) { uv0[i * 2] = uv[0][i] / 8191; uv0[i * 2 + 1] = uv[1][i] / 8191; } else { const s = side[i]; uv0[i * 2] = s === 0 ? z : x; uv0[i * 2 + 1] = s === 1 ? z : y; }
      if (uv1) { uv1[i * 2] = ao[0][i] * 16; uv1[i * 2 + 1] = ao[1][i] * 16; }
    }
    const c = column(h.i), idx = n > 65535 ? new Uint32Array(h.i) : new Uint16Array(h.i);
    for (let i = 0, hi = 0; i < h.i; i++) { idx[i] = hi - c[i]; if (!c[i]) hi++; }
    geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("normal", new BufferAttribute(nor, 4, true)); geo.setAttribute("uv", new BufferAttribute(uv0, 2));
    if (uv1) geo.setAttribute("uv1", new BufferAttribute(uv1, 2, true));
    geo.setIndex(new BufferAttribute(idx, 1));
    const m = new Mesh(geo); m.name = h.m;
    (groups[h.g] || (groups[h.g] = Object.assign(new Group(), { name: h.g }))).add(m);
  }
  return groups;
}
