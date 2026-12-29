// Mapeo RA de Geonotas: dibujar líneas de control sobre la imagen de la cámara, calzada con el relieve.
// Se carga con import() solo al tocar 📷 RA (three.js pesa ~800 KB; el resto de la app no lo necesita).
// El motor es una COPIA del de GeoLente (app.js, 2026-11): sensores, suavizado 1€, relieve Terrarium con
// decodificador PNG propio, perfil de crestas y rayo hacia el DEM. Copia, no vínculo (mismo criterio que
// el trazador de planos): si se mejora allá, se trae a mano.
// Marco local: x = este, y = arriba, z = -norte (m, relativo al origen). La cámara mira hacia -z al norte.
import * as THREE from './three/three.module.min.js';
import { LineSegments2 } from './three/lines/LineSegments2.js';
import { LineSegmentsGeometry } from './three/lines/LineSegmentsGeometry.js';
import { LineMaterial } from './three/lines/LineMaterial.js';
import { Line2 } from './three/lines/Line2.js';
import { LineGeometry } from './three/lines/LineGeometry.js';

const R_TIERRA = 6371000, REFRACCION = 0.13, FOV_DEF = 68, OJO = 1.7;
const ALCANCE = 12000;   // relieve fino (z12, ~30 m): donde se dibuja
const LEJOS = 40000;     // relieve grueso (z10): solo para el perfil del horizonte
const DEM_CACHE = 'geonotas-dem';   // la misma caché de teselas que la Vista 3D: lo bajado sirve sin señal
const TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const D2R = Math.PI / 180, R2D = 180 / Math.PI;

const leer = k => { try { return localStorage.getItem('geonotas:ra-' + k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem('geonotas:ra-' + k, v); } catch { } };
const envolver = a => ((a % 360) + 540) % 360 - 180;
const fmtDist = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(m < 10000 ? 2 : 1).replace('.', ',') + ' km';
const h = (t, a = {}, ...c) => {
  const e = document.createElement(t);
  for (const k in a) { if (k === 'class') e.className = a[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), a[k]); else if (a[k] != null && a[k] !== false) e.setAttribute(k, a[k]); }
  c.flat().forEach(x => e.append(x && x.nodeType ? x : document.createTextNode(x ?? '')));
  return e;
};

// ------------------------------------------------------------------ estado (un solo RA abierto a la vez)
let R = null;

// ------------------------------------------------------------------ proyección local
const escalas = lat => { const f = lat * D2R; return { mLat: 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), mLon: 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) }; };
function setOrigen(lat, lon) { R.O = { lat, lon, ...escalas(lat) }; }
const aEN = (lon, lat) => [(lon - R.O.lon) * R.O.mLon, (lat - R.O.lat) * R.O.mLat];
const aLL = (e, n) => [R.O.lon + e / R.O.mLon, R.O.lat + n / R.O.mLat];

// ------------------------------------------------------------------ relieve (teselas Terrarium)
const lon2tx = (lon, z) => (lon + 180) / 360 * 2 ** z;
const lat2ty = (lat, z) => { const r = lat * D2R; return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z; };
// Decodificador PNG mínimo (8 bits, RGB o RGBA). No se usa canvas.getImageData porque Brave (y otros
// navegadores con protección anti-huella) le suman ruido a los píxeles: en Terrarium ±1 en el rojo son ±256 m.
async function decodificarPNG(buf) {
  const dv = new DataView(buf), idat = [];
  let p = 8, w = 0, hh = 0, bd = 0, ct = 0;
  while (p + 8 <= buf.byteLength) {
    const len = dv.getUint32(p), tipo = String.fromCharCode(dv.getUint8(p + 4), dv.getUint8(p + 5), dv.getUint8(p + 6), dv.getUint8(p + 7));
    if (tipo === 'IHDR') { w = dv.getUint32(p + 8); hh = dv.getUint32(p + 12); bd = dv.getUint8(p + 16); ct = dv.getUint8(p + 17); }
    else if (tipo === 'IDAT') idat.push(new Uint8Array(buf, p + 8, len));
    else if (tipo === 'IEND') break;
    p += 12 + len;
  }
  if (bd !== 8 || (ct !== 2 && ct !== 6)) throw new Error('PNG no soportado');
  const raw = new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  const bpp = ct === 6 ? 4 : 3, st = w * bpp, out = new Uint8Array(hh * st);
  for (let y = 0; y < hh; y++) {
    const f = raw[y * (st + 1)], src = y * (st + 1) + 1, o = y * st;
    for (let x = 0; x < st; x++) {
      const a = x >= bpp ? out[o + x - bpp] : 0, b = y ? out[o - st + x] : 0, c = x >= bpp && y ? out[o - st + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v & 255;
    }
  }
  return { w, h: hh, bpp, px: out };
}
async function teselaPNG(z, x, y, signal) {
  const url = TERRARIUM.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  let cache = null;
  try { cache = await caches.open(DEM_CACHE); const hit = await cache.match(url); if (hit) return decodificarPNG(await hit.arrayBuffer()); } catch { }
  const r = await fetch(url, { mode: 'cors', signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  if (cache) { try { await cache.put(url, r.clone()); } catch { } }
  return decodificarPNG(await r.arrayBuffer());
}
// Desde «Mapas offline»: deja guardado todo lo que la RA va a pedir parado en cualquier punto del área
// (relieve z12 hasta ALCANCE, z10 hasta LEJOS, y los nombres de cumbres). Importar este módulo ya deja
// three.js en la caché del SW. Lo que ya estaba no se baja de nuevo.
export async function precargar([oeste, sur, este, norte], { signal, avance } = {}) {
  const { mLat, mLon } = escalas((sur + norte) / 2), lista = [];
  for (const [z, Rad] of [[12, ALCANCE * 1.05], [10, LEJOS * 1.02]]) {
    const x0 = Math.floor(lon2tx(oeste - Rad / mLon, z)), x1 = Math.floor(lon2tx(este + Rad / mLon, z));
    const y0 = Math.floor(lat2ty(norte + Rad / mLat, z)), y1 = Math.floor(lat2ty(sur - Rad / mLat, z));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) lista.push(TERRARIUM.replace('{z}', z).replace('{x}', x).replace('{y}', y));
  }
  const cache = await caches.open(DEM_CACHE), total = lista.length;
  let hechas = 0, fallidas = 0;
  const obrero = async () => {
    while (lista.length) {
      if (signal && signal.aborted) throw new DOMException('Cancelado', 'AbortError');
      const url = lista.pop();
      try {
        if (!(await cache.match(url))) {
          const r = await fetch(url, { mode: 'cors', signal });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          await cache.put(url, r);
        }
      } catch (e) { if (signal && signal.aborted) throw e; fallidas++; }
      hechas++; if (avance) avance(hechas, total);
    }
  };
  await Promise.all(Array.from({ length: 6 }, obrero));
  try { await fetch(CUMBRES_URL); } catch { }
  return { total, fallidas };
}
async function mosaico(z, Rad, avance) {
  const [lonW, latS] = aLL(-Rad, -Rad), [lonE, latN] = aLL(Rad, Rad);
  const x0 = Math.floor(lon2tx(lonW, z)), x1 = Math.floor(lon2tx(lonE, z));
  const y0 = Math.floor(lat2ty(latN, z)), y1 = Math.floor(lat2ty(latS, z));
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, W = nx * 256;
  const data = new Float32Array(nx * ny * 65536).fill(NaN);
  const pxm = 40075016.7 * Math.cos(R.O.lat * D2R) / 2 ** z / 256, signal = R.corte.signal;   // antes de esperar: R puede cerrarse
  let fallidas = 0;
  const trabajos = [];
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) trabajos.push([tx, ty]);
  await Promise.all(trabajos.map(async ([tx, ty]) => {
    try {
      let png;
      try { png = await teselaPNG(z, tx, ty, signal); } catch (e) { if (signal.aborted) throw e; png = await teselaPNG(z, tx, ty, signal); }   // un segundo intento
      const px = png.px, bpp = png.bpp;
      const ox = (tx - x0) * 256, oy = (ty - y0) * 256;
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
        const k = (j * 256 + i) * bpp;
        data[(oy + j) * W + ox + i] = px[k] * 256 + px[k + 1] + px[k + 2] / 256 - 32768;
      }
    } catch { fallidas++; }
    avance?.();
  }));
  return { z, x0, y0, nx, ny, data, fallidas, pxm, n: trabajos.length };
}
function contarTeselas(z, Rad) {
  const [a, b] = aLL(-Rad, -Rad), [c, d] = aLL(Rad, Rad);
  return (Math.floor(lon2tx(c, z)) - Math.floor(lon2tx(a, z)) + 1) * (Math.floor(lat2ty(b, z)) - Math.floor(lat2ty(d, z)) + 1);
}
function muestrear(M, lon, lat) {
  if (!M) return NaN;
  const W = M.nx * 256, H = M.ny * 256;
  const fx = lon2tx(lon, M.z) * 256 - M.x0 * 256 - 0.5, fy = lat2ty(lat, M.z) * 256 - M.y0 * 256 - 0.5;
  if (fx < 0 || fy < 0 || fx > W - 1.001 || fy > H - 1.001) return NaN;
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, d = M.data;
  const a = d[j * W + i], b = d[j * W + i + 1], c = d[(j + 1) * W + i], e = d[(j + 1) * W + i + 1];
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v;
}
// cota real (sin curvatura): primero el mosaico fino, fuera de él el grueso; null si no hay dato
function cota(lon, lat) {
  let v = muestrear(R.DEM, lon, lat);
  if (!Number.isFinite(v)) v = muestrear(R.DEM2, lon, lat);
  return Number.isFinite(v) ? v : null;
}
// altura en el marco local, con curvatura terrestre y refracción (lo que de verdad ve la cámara)
const curva = (e, n) => (1 - REFRACCION) * (e * e + n * n) / (2 * R_TIERRA);
// hReal: NaN donde no hay relieve cargado (una tesela que no bajó). Lo que decide dónde cae un vértice o
// qué se dibuja usa esta: con cota 0 el hueco parecía un llano y la visual seguía hasta el cerro de atrás.
function hReal(e, n) { const [lon, lat] = aLL(e, n), z = cota(lon, lat); return z == null ? NaN : z - curva(e, n); }
function hLocal(e, n) { const v = hReal(e, n); return Number.isNaN(v) ? -curva(e, n) : v; }

// ------------------------------------------------------------------ escena
// Con la imagen fija manda el tamaño con que se tomó: si se gira el teléfono, la foto se recorta (cover) y
// el relieve se escala con el mismo factor; si no, se descalzaba.
function fovVertical() {
  const v = R.video, sw = R.ov.clientWidth, sh = R.ov.clientHeight;
  const { w: bw, h: bh, vw, vh } = R.fotoTam || { w: sw, h: sh, vw: v.videoWidth || 1080, vh: v.videoHeight || 1920 };
  const esc = Math.max(bw / vw, bh / vh), dw = vw * esc, dh = vh * esc;
  const f = (Math.max(dw, dh) / 2) / Math.tan(R.fovLargo * D2R / 2) * Math.max(sw / bw, sh / bh);
  return 2 * Math.atan((sh / 2) / f) * R2D;
}
function ajustarTamano() {
  if (!R?.renderer) return;
  const w = R.ov.clientWidth, hh = R.ov.clientHeight;
  R.renderer.setSize(w, hh, false);
  R.camera.userData = { w, h: hh };
  R.camera.aspect = w / hh; R.camera.fov = fovVertical(); R.camera.updateProjectionMatrix();
  R.scene.traverse(o => o.material?.resolution?.set(w, hh));
}
// Malla de profundidad invisible: tapa las líneas que quedan detrás de un cerro. Sin los primeros
// 300 m: el DEM de 30 m bajo los pies taparía todo lo que se mira hacia abajo.
function construirProfundidad() {
  if (R.prof) { R.scene.remove(R.prof); R.prof.geometry.dispose(); }
  const N = 241, A = ALCANCE, paso = 2 * A / (N - 1), c = R.camera.position;
  const pos = new Float32Array(N * N * 3), idx = [], falta = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // 20 m bajo el DEM: la malla (100 m entre nodos) es más gruesa que las líneas, que siguen el DEM
    // cada 25 m; así solo las tapa un cerro de verdad, no una faceta de la malla
    const e = -A + i * paso, n = A - j * paso, k = (j * N + i) * 3;
    pos[k] = e; falta[k / 3] = Number.isNaN(hReal(e, n)) ? 1 : 0; pos[k + 1] = hLocal(e, n) - 20; pos[k + 2] = -n;
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const e = -A + (i + 0.5) * paso, n = A - (j + 0.5) * paso;
    if (!R.sinCamara && Math.hypot(e - c.x, n + c.z) < 300) continue;   // visible (sin cámara) va entera: es el paisaje
    const a = j * N + i; if (falta[a] || falta[a + 1] || falta[a + N] || falta[a + N + 1]) continue; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  // En la escena principal solo escribe profundidad. Sin cámara (escritorio, simulación, permiso
  // negado) el mismo relieve se pinta además sombreado en un fondo aparte: es la única imagen sobre
  // la que alinear y dibujar, y la satelital va entre ese fondo y las líneas.
  R.prof = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false }));
  R.prof.renderOrder = 0; R.prof.position.y = 0;
  R.scene.add(R.prof); R.profPos = c.clone();
  if (R.sinCamara) {
    g.computeVertexNormals();
    if (!R.base) {
      R.base = new THREE.Scene(); R.base.add(new THREE.HemisphereLight(0xdfe8f0, 0x3a332a, 1.6));
      const d = new THREE.DirectionalLight(0xffffff, 1.4); d.position.set(-1, 1.2, 0.6); R.base.add(d);
      R.baseCerca = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x9a9283 })); R.base.add(R.baseCerca);
      construirLejano();
    } else R.baseCerca.geometry = g;
  }
}
// Sin cámara también se dibuja el relieve lejano (grueso, hasta 40 km): es lo que la línea de
// crestas recorre en el horizonte. Con hueco donde ya está la malla fina.
function construirLejano() {
  const N = 161, A = LEJOS, paso = 2 * A / (N - 1), pos = new Float32Array(N * N * 3), idx = [], falta = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const e = -A + i * paso, n = A - j * paso, k = (j * N + i) * 3;
    pos[k] = e; falta[k / 3] = Number.isNaN(hReal(e, n)) ? 1 : 0; pos[k + 1] = hLocal(e, n) - 3; pos[k + 2] = -n;
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const e = -A + (i + 0.5) * paso, n = A - (j + 0.5) * paso;
    if (Math.abs(e) < ALCANCE * 0.97 && Math.abs(n) < ALCANCE * 0.97) continue;
    const a = j * N + i; if (falta[a] || falta[a + 1] || falta[a + N] || falta[a + N + 1]) continue; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  R.base.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x8f97a0 })));
}

// Perfil de crestas (como PeakVisor): es la referencia para calzar el dibujo con los cerros reales.
const MARGEN_OJO = 6;
async function calcularPerfil() {
  const r0 = R, tok = ++R.tokPerfil;
  const c = R.camera.position.clone(), L = LEJOS * 0.97, NCOL = 2400, cols = new Array(NCOL);
  const ds = []; for (let d = 200; d < L * 1.42; d += d < ALCANCE ? R.DEM.pxm * 0.9 : R.DEM2.pxm * 0.9) ds.push(d);
  const ojoY = c.y + MARGEN_OJO;
  for (let i0 = 0; i0 < NCOL; i0 += 120) {
    for (let i = i0; i < Math.min(NCOL, i0 + 120); i++) {
      const az = i / NCOL * 2 * Math.PI, se = Math.sin(az), co = Math.cos(az), pts = [];
      let maxT = -Infinity, vis = true, ult = null, cand = null, hondo = 0, hueco = false;
      // una cresta cuenta solo si lo que tapa queda al menos 25 m bajo la visual (evita lomitas y fondos de valle)
      const acepta = (cd, d) => cd && cd.d > 150 && hondo >= 25 && d > cd.d * 1.04;
      for (const d of ds) {
        const e = c.x + se * d, n = -c.z + co * d;
        if (Math.abs(e) > L || Math.abs(n) > L) break;
        const hh = hReal(e, n), t = (hh - ojoY) / d;
        if (Number.isNaN(hh)) { hueco = true; break; }   // más allá no se sabe qué hay: ni cresta ni cielo
        if (t >= maxT) {
          if (!vis && acepta(cand, d)) pts.push(cand);
          cand = null; maxT = t; vis = true; ult = { d, h: hh, e, n, t };
        } else {
          if (vis) { cand = ult; vis = false; hondo = 0; }
          hondo = Math.max(hondo, (maxT - t) * d);
        }
      }
      if (!hueco && !vis && acepta(cand, Infinity)) { cand.cielo = true; pts.push(cand); }
      cols[i] = pts;
    }
    await new Promise(r => setTimeout(r, 0));
    if (R !== r0 || tok !== R.tokPerfil) return;
  }
  for (let i = 0; i < NCOL; i++) {
    const sig = cols[(i + 1) % NCOL];
    for (const p of cols[i]) {
      let mejor = null, md = 1e9;
      for (const q of sig) {
        if (q.prev) continue;
        const rd = Math.abs(q.d - p.d) / p.d, dt = Math.abs(q.t - p.t);
        if (rd < 0.09 && dt < 0.012 && rd + dt * 8 < md) { md = rd + dt * 8; mejor = q; }
      }
      if (mejor) { p.next = mejor; mejor.prev = p; }
    }
  }
  const pos = [], col = [], posC = [], colC = [];
  for (let i = 0; i < NCOL; i++) for (const p0 of cols[i]) {
    if (p0.prev || p0.hecho) continue;
    const cadena = [p0]; p0.hecho = true;
    let q = p0.next; while (q && !q.hecho) { q.hecho = true; cadena.push(q); q = q.next; }
    if (q === p0) cadena.push(p0);
    if (cadena.length < 7) continue;
    for (let k = 0; k < cadena.length - 1; k++) {
      const a = cadena[k], b2 = cadena[k + 1], cielo = a.cielo && b2.cielo;
      const b = cielo ? 1 : Math.max(0.45, 1 - a.d / (LEJOS * 1.3));
      (cielo ? posC : pos).push(a.e, a.h + 2, -a.n, b2.e, b2.h + 2, -b2.n);
      (cielo ? colC : col).push(b, b, b, b, b, b);
    }
  }
  if (R.perfil) { R.scene.remove(R.perfil); R.perfil.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); }
  R.perfil = new THREE.Group();
  for (const [P, C, ancho] of [[pos, col, 1.6], [posC, colC, 2.6]]) {
    if (!P.length) continue;
    const g = new LineSegmentsGeometry(); g.setPositions(P); g.setColors(C);
    // borde oscuro bajo la línea blanca: se lee sobre cielo claro y sobre roca oscura
    const mb = new LineMaterial({ color: 0x0b1018, linewidth: ancho + 2.4, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false });
    const m = new LineMaterial({ vertexColors: true, linewidth: ancho, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    for (const [mat, orden] of [[mb, 5], [m, 6]]) {
      mat.resolution.set(R.ov.clientWidth, R.ov.clientHeight);
      const l = new LineSegments2(g, mat); l.renderOrder = orden; R.perfil.add(l);
    }
  }
  R.scene.add(R.perfil);
}

// Una polilínea sobre el terreno (lat/lon) → puntos 3D cada ~25 m, colgados 4 m sobre el DEM
// maxDrape: en un trazo (v206) las muestras ya vienen cada ~14 px de pantalla y son terreno VISTO; entre
// dos muestras puede haber una quebrada o un cordón oculto, y drapear ahí hundiría la línea en lo que no
// se ve. El trazo pasa 0: se une muestra con muestra, en línea recta.
// Devuelve una lista de tramos: se corta donde no hay relieve (fuera de alcance o tesela faltante).
function trazasSobreTerreno(geom, maxDrape = Infinity) {
  const tramos = [[]];
  const poner = (e, n) => { const y = hReal(e, n), t = tramos[tramos.length - 1]; if (!Number.isNaN(y)) t.push(e, y + 4, -n); else if (t.length) tramos.push([]); };
  for (let i = 0; i < geom.length; i++) {
    const [e, n] = aEN(geom[i][1], geom[i][0]);
    if (i) {
      const [e0, n0] = aEN(geom[i - 1][1], geom[i - 1][0]), d = Math.hypot(e - e0, n - n0), k = d > maxDrape ? 1 : Math.max(1, Math.ceil(d / 25));
      for (let s = 1; s < k; s++) { const ee = e0 + (e - e0) * s / k, nn = n0 + (n - n0) * s / k; poner(ee, nn); }
    }
    poner(e, n);
  }
  return tramos.filter(t => t.length >= 6);
}
function lineaThree(pos, color, ancho, orden) {
  const g = new LineGeometry(); g.setPositions(pos);
  const grp = new THREE.Group();
  const mb = new LineMaterial({ color: 0x0b1018, linewidth: ancho + 2.5, transparent: true, opacity: 0.5, depthWrite: false });
  // transparent también en el color: three dibuja primero todo lo opaco, y el borde quedaba ENCIMA de la línea
  const m = new LineMaterial({ color: new THREE.Color(color), linewidth: ancho, transparent: true, depthWrite: false });
  for (const [mat, o] of [[mb, orden], [m, orden + 1]]) {
    mat.resolution.set(R.ov.clientWidth, R.ov.clientHeight);
    const l = new Line2(g, mat); l.renderOrder = o; l.computeLineDistances(); grp.add(l);
  }
  return grp;
}
function pintarLineasProyecto() {
  if (R.grLineas) { R.scene.remove(R.grLineas); R.grLineas.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); }
  R.grLineas = new THREE.Group();
  for (const ln of R.datos.lineas) {
    if (!ln.geom || ln.geom.length < 2) continue;
    for (const pos of trazasSobreTerreno(ln.geom)) R.grLineas.add(lineaThree(pos, ln.color || '#c0392b', 3, 2));
  }
  R.scene.add(R.grLineas);
}
function pintarDibujo() {
  if (R.grDibujo) { R.scene.remove(R.grDibujo); R.grDibujo.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); R.grDibujo = null; }
  R.verts.forEach(v => {
    const [e, n] = aEN(v.lon, v.lat);
    v._p = new THREE.Vector3(e, (v.z ?? hLocal(e, n)) - (1 - REFRACCION) * (e * e + n * n) / (2 * R_TIERRA) * (v.z != null ? 1 : 0) + 3, -n);
  });
  R.trazo = R.trazoModo !== 'puntos' && R.verts.length > 1 ? trazoDenso(R.trazoModo === 'suave') : null;
  const linea = R.trazo || R.verts;
  if (linea.length > 1) {
    R.grDibujo = new THREE.Group();
    for (const pos of trazasSobreTerreno(linea.map(v => [v.lat, v.lon]), R.trazo ? 0 : Infinity)) R.grDibujo.add(lineaThree(pos, '#facc15', 4, 3));
    R.scene.add(R.grDibujo);
  }
  // marcadores de vértice (HTML, como los puntos): color = confiabilidad
  R.capaV.textContent = '';
  R.verts.forEach(v => {
    v._el = h('div', { class: 'ra-v ' + (v.pt ? 'pt' : v.calidad) });
    R.capaV.append(v._el);
  });
  pintarPie();
}

// ------------------------------------------------------------------ trazo (v206)
// Pedido: «que la línea dibujada con 4 puntos se transforme en trazo: que le sume más puntos para que
// en la proyección sobre el DEM se vea mejor; y si se puede, un suavizado no exagerado».
// Sin trazo, entre dos vértices la línea va recta EN PLANTA: en la imagen no pasa por donde el geólogo
// la vio. Con trazo, el tramo recto que se ve EN LA PANTALLA entre dos toques se muestrea cada ~14 px y
// cada muestra se lleva al terreno con la misma visual que un toque: la línea guardada sigue el relieve
// tal como se interpretó desde la vista. «Suave» cambia el tramo recto por una curva leve (mitad recta,
// mitad Catmull-Rom centrípeta, que no hace rizos). Los vértices tocados y los puntos de control no se mueven.
const SUAVE = 0.5;
function catmull(p0, p1, p2, p3, t0, t1, t2, t3, t) {
  const L = (a, b, ta, tb) => { const u = (t - ta) / (tb - ta); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  return L(L(A1, A2, t0, t2), L(A2, A3, t1, t3), t1, t2);
}
// Cada tramo se proyecta con la vista del vértice que lo cierra. Si el otro extremo no se veía en ella,
// ese tramo (y solo ese) queda recto; R.rectos los cuenta para decirlo en el panel.
function trazoDenso(suave) {
  const V = R.verts, out = [V[0]];
  R.rectos = 0;
  const nudo = (a, b) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-3;
  for (let i = 0; i < V.length - 1; i++) {
    const A = V[i], B = V[i + 1], { cam, gps } = B.vista, ver = v => v && proyectar(v._p, cam);
    const p1 = ver(A), p2 = ver(B), largo = p1 && p2 ? Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) : Infinity;
    if (largo > 4000) { R.rectos++; out.push(B); continue; }
    const p0 = ver(V[i - 1]) || [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]], p3 = ver(V[i + 2]) || [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
    const t1 = nudo(p0, p1), t2 = t1 + nudo(p1, p2), t3 = t2 + nudo(p2, p3);
    const lejos = v => Math.hypot(v._p.x - cam.position.x, v._p.z - cam.position.z), dA = lejos(A), dB = lejos(B);
    const k = Math.max(1, Math.ceil(largo / 14));   // un punto cada ~14 px
    for (let s = 1; s < k; s++) {
      const u = s / k, rx = p1[0] + (p2[0] - p1[0]) * u, ry = p1[1] + (p2[1] - p1[1]) * u;
      let q = [rx, ry];
      if (suave) { const c = catmull(p0, p1, p2, p3, 0, t1, t2, t3, t1 + (t2 - t1) * u); q = [rx + (c[0] - rx) * SUAVE, ry + (c[1] - ry) * SUAVE]; }
      const r = rayoTerreno(q[0], q[1], cam, gps);
      if (!r) continue;
      // si la visual cae en otro cerro (más cerca o más lejos que los vértices vecinos), se omite ese punto
      const esp = dA + (dB - dA) * u;
      if (Math.abs(r.dist - esp) > Math.max(300, esp * 0.5)) continue;
      out.push({ ...r, pt: null, interp: true, vista: B.vista });
    }
    out.push(B);
  }
  return out;
}
function fijarTrazo(m) {
  if (m === R.trazoModo) return;
  R.trazoModo = m; guardar('trazo', m);
  pintarDibujo();
}

// ------------------------------------------------------------------ imagen satelital sobre el relieve (v205)
// Pedido: «un dial de transparencia de una capa de imagen satelital bajo las cumbres». La imagen se
// viste sobre el mismo relieve y queda DEBAJO de crestas, líneas, puntos y nombres de cerros. Tres
// anillos: más detalle cerca. Se baja solo si el dial se sube de 0. Las teselas las entrega la app
// (ctx.satelite): zonas offline y teselas ya vistas primero, la red al final.
const SAT_NIVELES = [   // z, medio lado, paso de la malla, medio lado del hueco (m)
  { z: 14, A: 4800, paso: 40, hueco: 0 },
  { z: 13, A: ALCANCE, paso: 100, hueco: 4800 },
  { z: 10, A: LEJOS, paso: 500, hueco: ALCANCE },
];
function geometriaSat(nv, M) {
  const { A, paso, hueco } = nv, N = Math.round(2 * A / paso) + 1, c = R.camera.position;
  const pos = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), idx = [], falta = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const e = -A + i * paso, n = A - j * paso, k = j * N + i, [lon, lat] = aLL(e, n);
    pos[k * 3] = e; falta[k] = Number.isNaN(hReal(e, n)) ? 1 : 0; pos[k * 3 + 1] = hLocal(e, n); pos[k * 3 + 2] = -n;
    uv[k * 2] = (lon2tx(lon, nv.z) - M.x0) / M.nx; uv[k * 2 + 1] = 1 - (lat2ty(lat, nv.z) - M.y0) / M.ny;
  }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
    const e = -A + (i + 0.5) * paso, n = A - (j + 0.5) * paso;
    if (Math.abs(e) < hueco && Math.abs(n) < hueco) continue;
    // con cámara, nada bajo los pies: una faceta del DEM taparía la pantalla entera
    if (!R.sinCamara && Math.hypot(e - c.x, n + c.z) < 90) continue;
    const a = j * N + i; if (falta[a] || falta[a + 1] || falta[a + N] || falta[a + N + 1]) continue; idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
async function texturaSat(nv) {
  const [lonW, latS] = aLL(-nv.A, -nv.A), [lonE, latN] = aLL(nv.A, nv.A);
  const x0 = Math.floor(lon2tx(lonW, nv.z)), x1 = Math.floor(lon2tx(lonE, nv.z));
  const y0 = Math.floor(lat2ty(latN, nv.z)), y1 = Math.floor(lat2ty(latS, nv.z));
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, cv = h('canvas');
  cv.width = nx * 256; cv.height = ny * 256;
  const g = cv.getContext('2d'), cola = [];
  let ok = 0;
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) cola.push([tx, ty]);
  const total = cola.length;
  const obrero = async () => {
    while (cola.length && R) {
      const [tx, ty] = cola.shift();
      try {
        const b = await R.ctx.satelite(nv.z, tx, ty); if (!b) continue;
        const im = await createImageBitmap(b);
        g.drawImage(im, (tx - x0) * 256, (ty - y0) * 256, 256, 256); im.close(); ok++;
      } catch { }
    }
  };
  await Promise.all(Array.from({ length: 8 }, obrero));
  return { cv, x0, y0, nx, ny, ok, total };
}
async function prepararSatelite() {
  const r0 = R;
  if (!R.listo || R.satCargando || R.satScene || !(R.satOp > 0)) return;
  R.satCargando = true; pintarSatEstado();
  const escena = new THREE.Scene(), mallas = [];
  let faltan = 0, hay = 0;
  for (const nv of SAT_NIVELES) {
    const M = await texturaSat(nv);
    if (R !== r0) return;
    faltan += M.total - M.ok; hay += M.ok;
    if (!M.ok) continue;
    const tex = new THREE.CanvasTexture(M.cv); tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = R.renderer.capabilities.getMaxAnisotropy();
    // primera pasada solo profundidad, segunda el color: así la transparencia no suma los cerros de atrás
    const geo = geometriaSat(nv, M);
    const fondo = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false }));
    const color = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: R.satOp, depthWrite: false }));
    escena.add(fondo, color); mallas.push({ nv, M, fondo, color });
  }
  R.satCargando = false;
  if (!hay) { R.ctx.toast('No hay imagen satelital aquí (¿sin señal?). Baja la zona en Offline.'); pintarSatEstado(); return; }
  if (faltan) R.ctx.toast('Faltaron ' + faltan + ' teselas de imagen satelital');
  R.satScene = escena; R.satMallas = mallas; R.satPos = R.camera.position.clone();
  R.ov.append(h('div', { class: 'ra-cred sat' }, 'Imagen: © Esri'));
  opacidadSat(R.satOp);
}
// al caminar: el hueco bajo los pies sigue a la estación
function reubicarSatelite() {
  if (!R.satScene || R.camera.position.distanceTo(R.satPos) < 40) return;
  const m = R.satMallas[0];
  const geo = geometriaSat(m.nv, m.M);
  m.fondo.geometry.dispose(); m.fondo.geometry = m.color.geometry = geo;
  R.satPos = R.camera.position.clone();
}
function opacidadSat(v) {
  R.satOp = Math.max(0, Math.min(1, v));
  for (const m of R.satMallas || []) m.color.material.opacity = R.satOp;
  const cred = R.ov.querySelector('.ra-cred.sat'); if (cred) cred.style.display = R.satOp > 0 ? '' : 'none';
  pintarSatEstado();
}
function pintarSatEstado() {
  if (R?.satTxt) R.satTxt.textContent = R.satCargando ? 'cargando…' : Math.round(R.satOp * 100) + ' %';
}
function dialSatelite() {
  R.satTxt = h('span', {});
  const dial = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(R.satOp * 100), 'aria-label': 'Transparencia de la imagen satelital' });
  dial.addEventListener('input', () => { opacidadSat(dial.value / 100); guardar('sat', R.satOp); prepararSatelite(); });
  pintarSatEstado();
  return h('div', { class: 'ra-sat' }, h('b', {}, '🛰 Satélite'), dial, R.satTxt);
}

// ------------------------------------------------------------------ rayo desde la pantalla hacia el terreno
// golpe: primer punto del relieve sobre la visual. null = cielo; 'hueco' = pasa por donde falta relieve.
function golpe(c, dir) {
  // Los primeros 150 m solo cuentan mirando claramente hacia abajo: el DEM de 30 m bajo los pies
  // (laderas, errores de metros) tapa la visual y todo toque caería a unos metros de uno.
  const cercaVale = dir.y < -0.12, p = new THREE.Vector3();
  let d = 20, prev = 0, enterrado = false;
  while (d < LEJOS) {
    p.copy(c).addScaledVector(dir, d);
    if (Math.abs(p.x) > LEJOS || Math.abs(p.z) > LEJOS || p.y > 7000) return null;   // sobre 7000 m no hay cerros
    const hh = hReal(p.x, -p.z);
    if (Number.isNaN(hh)) return 'hueco';
    const bajo = hh > p.y;
    if (bajo && d < 150 && !cercaVale) { enterrado = true; prev = d; d += 10; continue; }
    if (bajo && enterrado) return p; // a 150 m sigue bajo el terreno: es un cerro de verdad, justo enfrente
    enterrado = false;
    if (bajo) {
      let a = prev, b = d;
      for (let k = 0; k < 14; k++) { const m = (a + b) / 2; p.copy(c).addScaledVector(dir, m); if (hLocal(p.x, -p.z) > p.y) b = m; else a = m; }
      return p.copy(c).addScaledVector(dir, b);
    }
    prev = d; d += Math.min(60, 8 + d * 0.003);   // paso corto: con uno largo la visual saltaba cordones angostos
  }
  return null;
}
// Error estimado del vértice, en metros: cuánto se corre si el calce o el dedo fallan DESCALCE grados (se
// mide lanzando la visual un poco más arriba y más abajo), más el error del GPS y el del relieve (~15 m).
// `borde`: la visual pasa rozando una cresta; con ese mismo descalce saltaría al cerro de atrás o al cielo.
const DESCALCE = 0.5, ERR_DEM = 15, ERR_BUENO = 50, ERR_MEDIO = 200;
function errorVisual(c, dir, hit, dist, gps) {
  const eje = new THREE.Vector3().crossVectors(dir, yAx).normalize(), corre = [];
  for (const g of [-DESCALCE, DESCALCE]) {
    const q = golpe(c, dir.clone().applyAxisAngle(eje, g * D2R));
    corre.push(q && q !== 'hueco' ? Math.hypot(q.x - hit.x, q.z - hit.z) : Infinity);
  }
  const lado = dist * Math.tan(DESCALCE * D2R), min = Math.min(...corre), max = Math.max(...corre);
  const borde = max === Infinity || max > 5 * Math.max(min, lado, ERR_DEM);
  const err = Math.hypot(Math.max(lado, borde ? (min === Infinity ? lado : min) : max), gps || 0, ERR_DEM);
  return { err: Math.round(err), borde, calidad: err > ERR_MEDIO ? 'malo' : err > ERR_BUENO || borde ? 'medio' : 'bueno' };
}
// cam: la cámara con que se mira; por omisión la de ahora, o la guardada con un vértice (ver tomarVista)
function rayoTerreno(x, y, cam = R.camera, gps = R.gpsAcc) {
  const { w, h: hh } = cam.userData, c = cam.position;
  cam.updateMatrixWorld();   // unproject usa matrixWorld: sin esto vale la del último cuadro dibujado
  const dir = new THREE.Vector3(x / w * 2 - 1, 1 - y / hh * 2, 0.5).unproject(cam).sub(c).normalize();
  const hit = golpe(c, dir);
  R.hueco = hit === 'hueco';
  if (!hit || R.hueco) return null;
  const e = hit.x, n = -hit.z, [lon, lat] = aLL(e, n);
  // ángulo entre la visual y la ladera
  const s = 20, gx = (hLocal(e + s, n) - hLocal(e - s, n)) / (2 * s), gy = (hLocal(e, n + s) - hLocal(e, n - s)) / (2 * s);
  const nor = new THREE.Vector3(-gx, 1, gy).normalize();
  const rasante = Math.asin(Math.min(1, Math.abs(dir.dot(nor)))) * R2D;
  const dist = Math.hypot(e - c.x, n + c.z);
  return { lat, lon, z: cota(lon, lat), dist: Math.round(dist), rasante: Math.round(rasante), ...errorVisual(c, dir, hit, dist, gps) };
}
// La vista con que se tocó un vértice: desde dónde, hacia dónde y con qué ajuste. Se guarda con él porque
// después se puede caminar, girar o realinear, y el trazo de ese tramo es el que se vio entonces.
function tomarVista() {
  const c = R.camera, u = R.vistaUlt;
  if (u && u.cam.position.equals(c.position) && u.cam.quaternion.equals(c.quaternion) && u.cam.fov === c.fov && u.cam.userData.w === c.userData.w) return u;
  const [lon, lat] = aLL(c.position.x, -c.position.z);
  return R.vistaUlt = { cam: c.clone(), lat, lon, gps: R.gpsAcc ?? null,
    ajuste: { yaw: +R.ajuste.yaw.toFixed(2), pitch: +R.ajuste.pitch.toFixed(2), fov: +R.fovLargo.toFixed(2), brujula: R.S.absoluto } };
}

// ------------------------------------------------------------------ sensores (copiado de GeoLente)
const zee = new THREE.Vector3(0, 0, 1), eul = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const yAx = new THREE.Vector3(0, 1, 0), xAx = new THREE.Vector3(1, 0, 0);
const _qa = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _qp = new THREE.Quaternion();
function quatDispositivo(alpha, beta, gamma, orient, out) {
  eul.set(beta, alpha, -gamma, 'YXZ'); out.setFromEuler(eul); out.multiply(q1); out.multiply(q0.setFromAxisAngle(zee, -orient)); return out;
}
function rumboDe(q) { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(f.x, -f.z) * R2D; }
// S.qBase: orientación de los sensores ya corregida al norte verdadero (brújula iOS + declinación),
// SIN el ajuste del usuario. El ajuste (yaw/pitch) se aplica en cada cuadro encima, así sirve también
// con la imagen fija.
function onOrientacion(ev, absoluto) {
  const S = R?.S; if (!S || ev.alpha == null) return;
  if (R.fija && !S.tiene) return;   // la brújula llegó tarde: no se mueve una imagen ya fija
  if (!absoluto && S.absoluto && ev.webkitCompassHeading == null) return;
  const angReal = screen.orientation?.angle ?? window.orientation ?? 0;
  quatDispositivo(ev.alpha * D2R, ev.beta * D2R, ev.gamma * D2R, angReal * D2R, _qa);
  let extra = 0;
  if (ev.webkitCompassHeading != null) { // iOS: alpha es relativo; se corrige con la brújula (teléfono vertical)
    const acc = ev.webkitCompassAccuracy;
    if (ev.beta > 40 && ev.beta < 140 && !(acc < 0)) {
      const off = envolver(ev.webkitCompassHeading - rumboDe(_qa));
      S.iosN = (S.iosN || 0) + 1;
      const k = S.iosOff == null ? 1 : S.iosN < 40 ? 0.25 : acc > 25 ? 0.015 : 0.05;
      S.iosOff = S.iosOff == null ? off : S.iosOff + envolver(off - S.iosOff) * k;
    }
    extra = S.iosOff ?? 0; S.precision = acc; S.ios = true; if (S.iosOff != null) S.absoluto = true;   // acostado o sin calibrar todavía no hay norte
  } else if (absoluto) S.absoluto = true;
  _qy.setFromAxisAngle(yAx, -(extra + S.decl) * D2R);
  S.qObj.copy(_qy).multiply(_qa);
  if (!S.tiene) S.qDisp.copy(S.qObj);
  S.tiene = true;
  ponerCorreccion(); avisarCorreccion();
}

// La corrección guardada solo tiene sentido sobre una brújula con norte: sin ella, `ajuste` es hacia dónde
// se mira (o un cero arbitrario) y guardarlo torcía la sesión siguiente. Claves nuevas (corr-*): las
// antiguas (yaw, pitch) pueden traer ese error y no se leen.
function guardarAjuste() {
  if (!R.S.corrPuesta) return;
  guardar('corr-yaw', envolver(R.ajuste.yaw).toFixed(2)); guardar('corr-pitch', R.ajuste.pitch.toFixed(2));
}
function ponerCorreccion() {
  const S = R.S; if (!S.absoluto || S.corrPuesta || R.fija) return;
  S.corrPuesta = true;
  R.ajuste.yaw = +(leer('corr-yaw') || 0); R.ajuste.pitch = +(leer('corr-pitch') || 0);
  S.corrAviso = Math.hypot(R.ajuste.yaw, R.ajuste.pitch) >= 0.5;
  if (R.avisaNorte) pintarPie();   // llegó el norte: se quita el aviso
}
function avisarCorreccion() {
  if (!R.listo || !R.S.corrAviso) return;
  R.S.corrAviso = false;
  R.ctx.toast('Se usa tu ajuste anterior (' + Math.round(R.ajuste.yaw) + '° de rumbo). ↺ lo deja en cero');
}

// ¿se está mostrando un rumbo que nadie midió? (sin brújula, o una que no sabe dónde está el norte)
const sinNorte = () => !!R.avisaNorte && !R.S.absoluto;

// ------------------------------------------------------------------ bucle
const _qu = new THREE.Quaternion();
function bucle(t) {
  if (!R) return;
  R.raf = requestAnimationFrame(bucle);
  const S = R.S, dt = R.tPrev ? Math.min(t - R.tPrev, 100) / 1000 : 0; R.tPrev = t;
  if (S.tiene) {
    // suavizado por tiempo y adaptativo (filtro 1€): quieto filtra el temblor, al girar sigue al video
    if (!R.fija) { const dif = S.qDisp.angleTo(S.qObj) * R2D, k = dt ? 1 - Math.exp(-2 * Math.PI * (1 + 15 * dif) * dt) : 1; S.qDisp.slerp(S.qObj, k); }
    _qy.setFromAxisAngle(yAx, -R.ajuste.yaw * D2R); _qp.setFromAxisAngle(xAx, R.ajuste.pitch * D2R);
    R.camera.quaternion.copy(_qy).multiply(_qu.copy(S.qDisp)).multiply(_qp);
  } else {
    // sin sensores (o simulación): se apunta con el dedo; el ajuste es la propia vista
    R.camera.rotation.set(R.ajuste.pitch * D2R, -R.ajuste.yaw * D2R, 0, 'YXZ');
  }
  if (!R.listo) return;
  R.renderer.clear();
  if (R.base) { R.renderer.render(R.base, R.camera); R.renderer.clearDepth(); }
  if (R.satScene && R.satOp > 0) { R.renderer.render(R.satScene, R.camera); R.renderer.clearDepth(); }
  R.renderer.render(R.scene, R.camera);
  posicionarMarcas();
  if (R.lupaPos) pintarLupa();   // en el mismo cuadro: después el lienzo 3D ya no se puede leer
  if (t - (R.tHud || 0) > 200) { R.tHud = t; const r = (rumboDe(R.camera.quaternion) + 360) % 360; R.chipRumbo.classList.toggle('aviso', sinNorte()); R.chipRumbo.textContent = sinNorte() ? '🧭 sin norte' : '🧭 ' + Math.round(r) + '° ' + ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(r / 45) % 8]; }
}
const _v = new THREE.Vector3();
function proyectar(p, cam = R.camera) {
  cam.updateMatrixWorld();
  _v.copy(p).project(cam);
  if (_v.z > 1 || _v.z < -1) return null;
  return [(_v.x + 1) / 2 * cam.userData.w, (1 - _v.y) / 2 * cam.userData.h];
}
function posicionarMarcas() {
  if (R.cumOn && R.cumbres) {
    elegirCumbres(performance.now());
    for (const k of R.cumSel || []) {
      const s = proyectar(k.pos);
      if (!s) { k.el.style.display = 'none'; continue; }
      k.el.style.display = ''; k.el.style.transform = `translate(${s[0]}px,${s[1]}px)`;
    }
  }
  for (const p of R.puntos) {
    const s = proyectar(p.pos);
    if (!s) { p.el.style.display = 'none'; p.scr = null; continue; }
    p.el.style.display = ''; p.el.style.transform = `translate(${s[0]}px,${s[1]}px)`; p.scr = s;
  }
  for (const v of R.verts) {
    if (!v._el) continue;
    const s = proyectar(v._p);
    if (!s) { v._el.style.display = 'none'; continue; }
    v._el.style.display = ''; v._el.style.transform = `translate(${s[0]}px,${s[1]}px)`;
  }
}

// ------------------------------------------------------------------ interfaz
const CSS = `
.ra-ov{position:fixed;inset:0;z-index:4050;background:#0b1016;overflow:hidden;color:#eef4ee;font:13px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;touch-action:none;-webkit-user-select:none;user-select:none}
.ra-ov video,.ra-ov .ra-foto{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ra-ov .ra-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.ra-capa{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.ra-pt{position:absolute;left:0;top:0;will-change:transform}
.ra-pt i{position:absolute;left:-8px;top:-8px;width:16px;height:16px;border-radius:50%;background:#16a34a;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.6)}
.ra-pt.oculto{opacity:.45}.ra-pt.oculto i{background:none;border-style:dashed}
.ra-pt span{position:absolute;left:12px;top:-9px;white-space:nowrap;font-size:12px;font-weight:600;text-shadow:0 1px 3px #000,0 0 2px #000}
.ra-cum{position:absolute;left:0;top:0;will-change:transform;white-space:nowrap;text-align:center}
.ra-cum span{position:absolute;left:0;bottom:4px;transform:translateX(-50%);font-size:12px;font-weight:700;line-height:1.15;color:#ffe9a8;text-shadow:0 1px 3px #000,0 0 2px #000,0 0 4px #000}
.ra-cum small{display:block;font-size:10.5px;font-weight:500;color:#e6edf3}
.ra-cum i{position:absolute;left:-5px;top:-1px;width:0;height:0;border:5px solid transparent;border-bottom:9px solid #f5c542;border-top:0;filter:drop-shadow(0 1px 2px #000)}
.ra-cred{position:absolute;left:8px;top:calc(96px + env(safe-area-inset-top));font-size:9.5px;color:#cfd8df;opacity:.75;text-shadow:0 1px 2px #000;pointer-events:none}
.ra-cred.sat{top:calc(110px + env(safe-area-inset-top))}
.ra-sat{display:flex;align-items:center;gap:10px;font-size:12.5px;color:#cfd8df}
.ra-sat b{white-space:nowrap;color:#fff;font-weight:600}
.ra-sat input{flex:1;min-width:0;height:32px;margin:0;accent-color:#4cc38a;cursor:pointer}
.ra-sat span{min-width:62px;text-align:right;white-space:nowrap}
.ra-chip.btn{cursor:pointer;font:inherit;color:inherit}.ra-chip.btn.off{opacity:.55;text-decoration:line-through}
.ra-v{position:absolute;left:-6px;top:-6px;width:12px;height:12px;border-radius:50%;border:2px solid #111;background:#fff;will-change:transform}
.ra-v.medio{background:#f59e0b}.ra-v.malo{background:#ef4444}
.ra-v.pt{left:-8px;top:-8px;width:16px;height:16px;background:#16a34a;border-color:#fff}
.ra-ov.ra-sincam{background:linear-gradient(#5d7da0,#b9c9d6 55%,#b9c9d6)}
.ra-top{z-index:4;position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:6px;padding:calc(8px + env(safe-area-inset-top)) 10px 14px;background:linear-gradient(rgba(0,0,0,.6),transparent)}
.ra-top b{font-size:15px;margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ra-chip{background:rgba(16,21,26,.78);border:1px solid #33404c;border-radius:99px;padding:5px 10px;font-size:12px;white-space:nowrap}
.ra-chip.aviso{border-color:#e8a33d;color:#ffd58a}
.ra-btn{min-height:44px;min-width:44px;border-radius:10px;border:1px solid #c9d2c9;background:#eef3ee;color:#13201a;font:600 13px system-ui,sans-serif;padding:8px 14px;cursor:pointer}
.ra-btn.sec{background:rgba(28,36,44,.92);color:#eef4ee;border-color:#3a4856}
.ra-btn.pri{background:#2f7d55;color:#fff;border-color:#2f7d55}
.ra-btn[disabled]{opacity:.4;pointer-events:none}
.ra-fija{position:absolute;top:calc(64px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:#e8a33d;color:#1b1206;font-weight:700;border-radius:99px;padding:5px 12px;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.ra-pie{position:absolute;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom));background:rgba(16,21,26,.93);border:1px solid #33404c;border-radius:14px;padding:10px;display:flex;flex-direction:column;gap:8px;box-shadow:0 8px 24px rgba(0,0,0,.5)}
@media(min-width:760px){.ra-pie{left:50%;right:auto;transform:translateX(-50%);width:540px}}
.ra-seg{display:flex;background:#0f151b;border-radius:10px;padding:3px;gap:3px}
.ra-seg button{flex:1;min-height:40px;border:0;border-radius:8px;background:none;color:#9fb0c0;font:600 13px system-ui,sans-serif;cursor:pointer}
.ra-seg button.on{background:#eef3ee;color:#13201a}
.ra-seg-trazo button{min-height:34px;font-size:12.5px}.ra-seg-trazo button.on{background:#facc15;color:#1b1206}
.ra-txt{color:#9fb0c0;font-size:12.5px}
.ra-txt b{color:#fff}
.ra-fila{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.ra-fila .crece{flex:1 1 auto}
.ra-tam{display:flex;align-items:center;gap:4px;background:#0f151b;border-radius:10px;padding:2px}
.ra-tam span{min-width:64px;text-align:center;font-size:12px;color:#cfd8df}
.ra-lupa{position:absolute;left:0;top:0;width:130px;height:130px;border-radius:50%;border:2px solid #fff;box-shadow:0 4px 16px rgba(0,0,0,.6);pointer-events:none;z-index:2}
.ra-carga{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(11,16,22,.9);text-align:center;padding:24px;font-size:14px;line-height:1.5}
@media(max-width:480px){.ra-pie .ra-fila .ra-btn{flex:1 1 auto;padding:6px 8px}.ra-largo{display:none}}
`;

function construirUI() {
  if (!document.getElementById('ra-css')) document.head.append(h('style', { id: 'ra-css' }, CSS));
  R.video = h('video', { playsinline: '', muted: '', autoplay: '' }); R.video.muted = true;
  R.foto = h('canvas', { class: 'ra-foto' }); R.foto.style.display = 'none';
  R.canvas = h('canvas', { class: 'ra-gl' });
  R.capaP = h('div', { class: 'ra-capa' }); R.capaV = h('div', { class: 'ra-capa' }); R.capaC = h('div', { class: 'ra-capa' });
  R.cumOn = leer('cumbres') !== '0';
  R.trazoModo = ['puntos', 'trazo', 'suave'].includes(leer('trazo')) ? leer('trazo') : 'puntos';
  R.chipCum = h('button', { class: 'ra-chip btn' + (R.cumOn ? '' : ' off'), title: 'Nombres de cerros para guiar el ajuste', onclick: alternarCumbres }, '▲ Cerros');
  R.chipGps = h('span', { class: 'ra-chip' }, '📡 …');
  R.chipRumbo = h('span', { class: 'ra-chip' }, '🧭 …');
  R.avisoFija = h('div', { class: 'ra-fija' }, '📌 Imagen fija'); R.avisoFija.style.display = 'none';
  R.pie = h('div', { class: 'ra-pie' });
  R.lupa = h('canvas', { class: 'ra-lupa', width: 260, height: 260 }); R.lupa.style.display = 'none';
  R.carga = h('div', { class: 'ra-carga' }, h('div', {}, 'Abriendo la cámara…'));
  R.ov = h('div', { class: 'ra-ov', role: 'dialog', 'aria-label': 'Mapeo con realidad aumentada' },
    R.video, R.foto, R.canvas, R.capaC, R.capaP, R.capaV,
    h('div', { class: 'ra-top' }, h('b', {}, '📷 Mapeo RA'), R.chipCum, R.chipGps, R.chipRumbo,
      h('button', { class: 'ra-btn sec', 'aria-label': 'Cerrar', onclick: () => cerrar() }, '✕')),
    R.avisoFija, R.pie, R.lupa, R.carga);
  document.body.append(R.ov);
  instalarGestos();
}
function msgCarga(t) { if (!R?.carga) return; if (t == null) { R.carga.remove(); R.carga = null; return; } R.carga.firstChild.textContent = t; }

function pintarPie() {
  if (!R?.pie) return;
  const p = R.pie; p.textContent = '';
  const seg = h('div', { class: 'ra-seg', role: 'tablist' },
    h('button', { class: R.modo === 'alinear' ? 'on' : '', role: 'tab', onclick: () => fijarModo('alinear') }, '1 · Alinear'),
    h('button', { class: R.modo === 'dibujar' ? 'on' : '', role: 'tab', onclick: () => fijarModo('dibujar') }, '2 · Dibujar'));
  p.append(seg, dialSatelite());
  if (R.faltan) p.append(h('div', { class: 'ra-txt', style: 'color:#ffd58a' }, '⚠️ Relieve incompleto (teselas faltantes: ' + R.faltan + '): en esas zonas no se puede dibujar. Reabre la RA con señal.'));
  if (sinNorte()) p.append(h('div', { class: 'ra-txt', style: 'color:#ffd58a' }, R.S.ios
    ? '⚠️ La brújula aún no da el norte: sostén el teléfono vertical y muévelo en forma de 8.'
    : '⚠️ Este teléfono no indica el norte: gira el relieve con el dedo hasta que calce con los cerros.'));
  if (R.modo === 'alinear') {
    const x = Math.tan(FOV_DEF * D2R / 2) / Math.tan(R.fovLargo * D2R / 2);
    p.append(h('div', { class: 'ra-txt' }, 'Arrastra hasta que la ', h('b', {}, 'línea blanca'), ' calce con las crestas; − + ajusta la altura.'));
    p.append(h('div', { class: 'ra-fila' },
      h('div', { class: 'ra-tam' },
        h('button', { class: 'ra-btn sec', 'aria-label': 'Relieve más bajo', onclick: () => escalar(1 / 1.04) }, '−'),
        h('span', { title: 'Tamaño del relieve' }, '×' + x.toFixed(2).replace('.', ',')),
        h('button', { class: 'ra-btn sec', 'aria-label': 'Relieve más alto', onclick: () => escalar(1.04) }, '+')),
      h('button', { class: 'ra-btn sec', title: 'Volver al ajuste inicial', 'aria-label': 'Restablecer ajuste', onclick: restablecer }, '↺'),
      h('span', { class: 'crece' }),
      R.fija ? h('button', { class: 'ra-btn sec', onclick: soltar }, '▶ En vivo')
             : h('button', { class: 'ra-btn pri', onclick: fijar }, '📌 Fijar')));
  } else {
    const n = R.verts.length, ult = R.verts[n - 1];
    let largo = 0; for (let i = 1; i < n; i++) { const [a, b] = aEN(R.verts[i - 1].lon, R.verts[i - 1].lat), [c, d] = aEN(R.verts[i].lon, R.verts[i].lat); largo += Math.hypot(c - a, d - b); }
    const dudosos = R.verts.filter(v => !v.pt && v.calidad !== 'bueno').length;
    p.append(h('div', { class: 'ra-txt' }, n
      ? [h('b', {}, n + ' vértice' + (n > 1 ? 's' : '')), n > 1 ? ' · ' + fmtDist(largo) + ' en planta' : '',
         ult && !ult.pt ? ' · último a ' + fmtDist(ult.dist) + ', error ±' + fmtDist(ult.err) : ult?.pt ? ' · en ' + ult.nombre : '',
         dudosos ? ' · ' + dudosos + ' poco confiable' + (dudosos > 1 ? 's' : '') : '',
         R.trazo ? ' · trazo de ' + R.trazo.length + ' puntos' + (R.rectos ? ' (' + R.rectos + ' tramo' + (R.rectos > 1 ? 's rectos' : ' recto') + ': sus extremos no se ven juntos)' : '') : '',
         n < 3 ? '. Arrastra un vértice para moverlo.' : '']
      : 'Toca el cerro donde va cada vértice; si mantienes el dedo aparece una lupa. Toca un punto verde lleno para pasar exactamente por él.'));
    const bt = (m, t, ti) => h('button', { class: R.trazoModo === m ? 'on' : '', title: ti, onclick: () => fijarTrazo(m) }, t);
    p.append(h('div', { class: 'ra-seg ra-seg-trazo', role: 'group', 'aria-label': 'Forma de la línea' },
      bt('puntos', '· Puntos', 'Solo los vértices tocados (recta en planta entre ellos)'),
      bt('trazo', '⋯ Trazo', 'Agrega puntos entre los vértices, proyectados sobre el relieve tal como se ve la línea en la imagen'),
      bt('suave', '〰 Suave', 'Trazo con un suavizado leve que sigue pasando por los vértices tocados')));
    p.append(h('div', { class: 'ra-fila' },
      h('button', { class: 'ra-btn sec', 'aria-label': 'Deshacer', disabled: !n, onclick: deshacer }, '↶', h('span', { class: 'ra-largo' }, ' Deshacer')),
      h('button', { class: 'ra-btn sec', disabled: !n, onclick: descartar }, 'Descartar'),
      h('span', { class: 'crece' }),
      h('button', { class: 'ra-btn pri', disabled: n < 2, onclick: terminar }, '✓ Terminar')));
  }
}
function fijarModo(m) {
  if (m === R.modo) return;
  R.modo = m;
  if (m === 'dibujar' && !R.fija) fijar(); // con el teléfono en la mano el dedo tiembla: se dibuja sobre la imagen fija
  pintarPie();
}
function escalar(f) {
  const x = Math.max(0.5, Math.min(4, Math.tan(FOV_DEF * D2R / 2) / Math.tan(R.fovLargo * D2R / 2) * f));
  R.fovLargo = 2 * Math.atan(Math.tan(FOV_DEF * D2R / 2) / x) * R2D;
  guardar('fov', R.fovLargo.toFixed(2)); ajustarTamano(); pintarPie();
}
function restablecer() {
  R.fovLargo = FOV_DEF; R.ajuste.yaw = R.S.tiene ? 0 : R.ajuste.yaw; R.ajuste.pitch = 0;
  guardar('fov', FOV_DEF); guardarAjuste();
  ajustarTamano(); pintarPie();
}
// La imagen fija se copia a un canvas: video.pause() deja negro en algunos teléfonos
function fijar() {
  if (R.fija) return;
  const v = R.video, c = R.foto, w = R.ov.clientWidth, hh = R.ov.clientHeight;
  if (v.videoWidth) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(w * dpr); c.height = Math.round(hh * dpr);
    const esc = Math.max(c.width / v.videoWidth, c.height / v.videoHeight), dw = v.videoWidth * esc, dh = v.videoHeight * esc;
    c.getContext('2d').drawImage(v, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    c.style.display = ''; v.pause();
    R.fotoTam = { w, h: hh, vw: v.videoWidth, vh: v.videoHeight };
  }
  R.fija = true; R.avisoFija.style.display = '';
  pintarPie();
}
function soltar() {
  if (!R.fija) return;
  R.fija = false; R.fotoTam = null; ajustarTamano(); R.foto.style.display = 'none'; R.avisoFija.style.display = 'none';
  if (R.video.srcObject) R.video.play().catch(() => { });
  R.S.qDisp.copy(R.S.qObj);
  if (R.modo === 'dibujar' && !R.verts.length) R.modo = 'alinear';
  pintarPie();
}

function crearVertice(x, y) {
  // ¿tocó un punto de control? (28 px de tolerancia, el dedo no es un puntero)
  // Uno tapado por un cerro no se engancha: el vértice va al terreno que se ve.
  let mejor = null, md = 28, tapado = null;
  for (const p of R.puntos) if (p.scr) {
    const d = Math.hypot(p.scr[0] - x, p.scr[1] - y);
    if (d < 28 && p.oculto) tapado = p; else if (d < md) { md = d; mejor = p; }
  }
  const vista = tomarVista();
  if (mejor) {
    const c = R.camera.position, [e, n] = aEN(mejor.lon, mejor.lat);
    return { lat: mejor.lat, lon: mejor.lon, z: mejor.cota ?? cota(mejor.lon, mejor.lat), pt: mejor.id, nombre: mejor.nombre, dist: Math.round(Math.hypot(e - c.x, n + c.z)), rasante: null, err: null, borde: false, calidad: 'bueno', vista };
  }
  const v = rayoTerreno(x, y);
  if (!v) { R.ctx.toast(R.hueco ? 'Falta relieve en esa dirección: no se puede ubicar el vértice' : 'Ahí no hay terreno: toca sobre un cerro'); return null; }
  if (tapado) R.ctx.toast('El punto ' + (tapado.nombre || '') + ' está detrás de un cerro: el vértice quedó en el terreno que se ve');
  else if (v.calidad === 'malo') R.ctx.toast('Vértice poco confiable: error estimado ±' + fmtDist(v.err));
  else if (v.borde) R.ctx.toast('Justo en el borde de un cerro: revisa que el relieve esté bien calzado');
  return { ...v, vista };
}
function agregarVertice(x, y) {
  const v = crearVertice(x, y), ult = R.verts[R.verts.length - 1];
  if (!v || (v.pt && ult?.pt === v.pt)) return;
  R.verts.push(v); pintarDibujo();
}
function moverVertice(i, x, y) { const v = crearVertice(x, y); if (v && R.verts[i]) { R.verts[i] = v; pintarDibujo(); } }

// Lupa: el dedo tapa lo que se quiere tocar, y en un teléfono 10 px son cerca de 1°. Al mantener el dedo
// se ve ampliado el lugar exacto; el vértice queda donde se suelta.
const LUPA = 130, AUM = 3;
function mostrarLupa(x, y) {
  R.lupaPos = [x, y]; R.lupa.style.display = '';
  const w = R.ov.clientWidth, arriba = y - LUPA - 45;
  R.lupa.style.transform = `translate(${Math.max(4, Math.min(w - LUPA - 4, x - LUPA / 2))}px,${arriba > 60 ? arriba : y + 60}px)`;
}
function quitarLupa() { R.lupaPos = null; R.lupa.style.display = 'none'; }
function pintarLupa() {
  const [x, y] = R.lupaPos, g = R.lupa.getContext('2d'), w = R.ov.clientWidth, hh = R.ov.clientHeight, k = R.lupa.width / LUPA;
  g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#8aa0b4'; g.fillRect(0, 0, LUPA, LUPA);
  g.translate(LUPA / 2 - x * AUM, LUPA / 2 - y * AUM); g.scale(AUM, AUM);
  const f = R.fija ? R.foto : R.video, fw = R.fija ? (R.fotoTam ? f.width : 0) : f.videoWidth, fh = R.fija ? f.height : f.videoHeight;
  if (fw) { const e = Math.max(w / fw, hh / fh); g.drawImage(f, (w - fw * e) / 2, (hh - fh * e) / 2, fw * e, fh * e); }
  g.drawImage(R.canvas, 0, 0, w, hh);
  g.setTransform(k, 0, 0, k, 0, 0);
  for (const [c, a] of [['#0b1018', 3], ['#facc15', 1.2]]) {
    g.strokeStyle = c; g.lineWidth = a; g.beginPath();
    const m = LUPA / 2; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(m + dx * 5, m + dy * 5); g.lineTo(m + dx * 24, m + dy * 24); }
    g.stroke();
  }
}
function deshacer() { R.verts.pop(); pintarDibujo(); }
function descartar() { if (R.verts.length > 1 && !confirm('¿Descartar la línea que estás dibujando?')) return; R.verts = []; pintarDibujo(); }
async function terminar() {
  if (R.verts.length < 2) return;
  const vs = R.trazo || R.verts, vistas = [...new Set(vs.map(v => v.vista))], ult = vistas[vistas.length - 1];
  const est = u => ({ lat: u.lat, lon: u.lon, gps: u.gps });
  const ok = await R.ctx.terminar({
    verts: vs.map(v => ({ lat: v.lat, lon: v.lon, z: v.z, pt: v.pt || null, dist: v.dist, rasante: v.rasante, calidad: v.calidad, err: v.err ?? null, borde: !!v.borde, vista: vistas.indexOf(v.vista), interp: !!v.interp })),
    vistas: vistas.map(u => ({ estacion: est(u), ajuste: u.ajuste })),   // desde dónde se vio cada vértice (verts[i].vista)
    trazo: R.trazo ? R.trazoModo : 'puntos',
    estacion: est(ult), ajuste: ult.ajuste,
  });
  if (!R) return;
  if (ok) { R.verts = []; R.datos = await R.ctx.datos(); prepararPuntos(); pintarLineasProyecto(); pintarDibujo(); }
}

function instalarGestos() {
  const ov = R.ov, dedos = new Set(); let arr = null, pinza = null;
  const soltarDedo = () => { if (arr) clearTimeout(arr.reloj); arr = null; if (R) quitarLupa(); };
  const local = e => { const r = ov.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const enControl = e => e.target.closest('.ra-top, .ra-pie, .ra-carga');
  ov.addEventListener('pointerdown', e => {
    if (enControl(e) || pinza) return;
    if (e.isPrimary) dedos.clear();   // gesto nuevo: por si el sistema se tragó algún «soltar»
    dedos.add(e.pointerId);
    if (dedos.size > 1) { soltarDedo(); return; }   // con dos dedos no se dibuja
    arr = { x: e.clientX, y: e.clientY, t: performance.now(), yaw: R.ajuste.yaw, pitch: R.ajuste.pitch, mov: false, corr: R.S.corrPuesta };
    try { ov.setPointerCapture(e.pointerId); } catch { }
    if (R.modo === 'dibujar' && R.listo) {
      const [x, y] = local(e); let md = 22;
      R.verts.forEach((v, i) => { const s = proyectar(v._p), d = s ? Math.hypot(s[0] - x, s[1] - y) : 99; if (d < md) { md = d; arr.v = i; } });
      arr.pos = [x, y]; const a = arr;
      arr.reloj = setTimeout(() => { if (arr === a && R) mostrarLupa(...a.pos); }, 180);
    }
  });
  ov.addEventListener('pointermove', e => {
    if (!arr || pinza) return;
    if (arr.corr !== R.S.corrPuesta) arr = { ...arr, x: e.clientX, y: e.clientY, yaw: R.ajuste.yaw, pitch: R.ajuste.pitch, corr: R.S.corrPuesta };   // la brújula llegó a mitad del arrastre
    const dx = e.clientX - arr.x, dy = e.clientY - arr.y;
    if (!arr.mov && Math.hypot(dx, dy) < 8) return;
    arr.mov = true;
    if (R.modo === 'dibujar') { arr.pos = local(e); if (R.lupaPos || arr.v != null) mostrarLupa(...arr.pos); }
    if (R.modo !== 'alinear') return;
    const gpp = R.camera.fov / R.ov.clientHeight; // grados por píxel
    R.ajuste.yaw = arr.yaw - dx * gpp; R.ajuste.pitch = Math.max(-45, Math.min(45, arr.pitch + dy * gpp));   // el relieve sigue al dedo, con o sin brújula
  });
  const fin = e => {
    dedos.delete(e.pointerId);
    if (!arr) return;
    const a = arr, lupa = !!R.lupaPos;
    soltarDedo();
    if (R.modo === 'alinear' && a.mov) guardarAjuste();
    if (R.modo !== 'dibujar' || !R.listo || (a.mov && !lupa)) return;   // un roce rápido no dibuja
    if (a.mov && document.elementFromPoint(e.clientX, e.clientY)?.closest('.ra-pie, .ra-top')) return;   // soltar sobre los botones = arrepentirse
    const [x, y] = local(e);
    if (a.mov && a.v != null) moverVertice(a.v, x, y); else agregarVertice(x, y);
  };
  ov.addEventListener('pointerup', fin);
  ov.addEventListener('pointercancel', e => { dedos.delete(e.pointerId); soltarDedo(); });
  // pellizco = tamaño del relieve (solo alineando)
  ov.addEventListener('touchstart', e => { if (e.touches.length === 2 && R.modo === 'alinear') { arr = null; pinza = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), f: R.fovLargo }; } }, { passive: true });
  ov.addEventListener('touchmove', e => {
    if (!pinza || e.touches.length !== 2) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    R.fovLargo = Math.max(18, Math.min(110, pinza.f * pinza.d / d)); ajustarTamano();
  }, { passive: true });
  ov.addEventListener('touchend', e => { if (pinza && e.touches.length < 2) { pinza = null; guardar('fov', R.fovLargo.toFixed(2)); pintarPie(); } });
  R.onResize = () => ajustarTamano(); addEventListener('resize', R.onResize);
}

// ------------------------------------------------------------------ nombres de cerros (v203)
// Pedido: «en el modo RA no aparecen los nombres de los cerros para guiarse en el ajuste». Se muestran
// las cumbres más destacadas que se ven desde la estación (mayor ángulo de elevación, separadas ≥100 px,
// que no tapa el relieve), con nombre y altura: sirven de referencia para calzar el perfil con el paisaje.
// Datos: data/cumbres.json de GeoLente (© colaboradores de OpenStreetMap, ODbL + GeoNames, CC BY 4.0).
const CUMBRES_URL = new URL('./cumbres.json', import.meta.url);
function alternarCumbres() {
  R.cumOn = !R.cumOn; guardar('cumbres', R.cumOn ? '1' : '0');
  R.chipCum.classList.toggle('off', !R.cumOn);
  if (!R.cumOn) { R.capaC.textContent = ''; R.cumSel = []; } else R.tCum = 0;
}
async function prepararCumbres() {
  const r0 = R;
  try { R.cumbresDatos = R.cumbresDatos || (await (await fetch(CUMBRES_URL)).json()).c; } catch { return; }
  if (R !== r0 || !R.cumbresDatos) return;
  const lista = [], puestas = [];
  for (const [lon, lat, ele, nombre, volcan, radio] of R.cumbresDatos) {
    let [e, n] = aEN(lon, lat);
    if (Math.abs(e) > LEJOS * 0.95 || Math.abs(n) > LEJOS * 0.95) continue;
    if (cota(lon, lat) == null) continue;   // sin relieve cargado ahí
    // las coordenadas pueden estar corridas: la cumbre se lleva al punto más alto del relieve cercano
    const rr = radio || 300, paso = Math.max(25, rr / 14);
    let hm = hLocal(e, n), em = e, nm = n;
    for (let dy = -rr; dy <= rr; dy += paso) for (let dx = -rr; dx <= rr; dx += paso) {
      if (dx * dx + dy * dy > rr * rr) continue;
      const hh = hLocal(e + dx, n + dy); if (hh > hm) { hm = hh; em = e + dx; nm = n + dy; }
    }
    if (Math.hypot(em, nm) < 400 || puestas.some(([a, b]) => Math.hypot(a - em, b - nm) < 150)) continue;
    puestas.push([em, nm]);
    const [lo2, la2] = aLL(em, nm);
    lista.push({ nombre, ele: ele ?? Math.round(cota(lo2, la2) ?? 0), pos: new THREE.Vector3(em, hm + 6, -nm), el: null });
  }
  if (R !== r0) return;
  R.cumbres = lista; R.cumSel = []; R.tCum = 0;
  R.capaC.append(h('div', { class: 'ra-cred' }, 'Cerros: © OpenStreetMap, GeoNames'));
}
// ¿se ve p desde la cámara? Marcha sobre el relieve; los últimos 100 m no cuentan (la cumbre es el relieve).
function visibleDesde(c, p) {
  const dx = p.x - c.x, dy = p.y - c.y, dz = p.z - c.z, d = Math.hypot(dx, dy, dz);
  for (let t = 60; t < d - 100; t += 40 + t * 0.01) {
    const q = t / d;
    if (hLocal(c.x + dx * q, -(c.z + dz * q)) > c.y + dy * q + 4) return false;
  }
  return true;
}
function elegirCumbres(t) {
  if (!R.cumOn || !R.cumbres || t - (R.tCum || 0) < 300) return;
  R.tCum = t;
  const c0 = R.camera.position, W = R.ov.clientWidth, H = R.ov.clientHeight, cand = [];
  for (const k of R.cumbres) {
    const s = proyectar(k.pos);
    if (!s || s[0] < 10 || s[0] > W - 10 || s[1] < 80 || s[1] > H - 170) continue;
    const d = Math.hypot(k.pos.x - c0.x, k.pos.z - c0.z);
    if (d < 400) continue;
    k.d = d; cand.push({ k, x: s[0], t: (k.pos.y - c0.y) / d });
  }
  cand.sort((a, b) => b.t - a.t);
  const sel = [];
  for (const v of cand) {
    if (sel.length >= 10) break;
    if (sel.some(o => Math.abs(o.x - v.x) < 100)) continue;
    if (!visibleDesde(c0, v.k.pos)) continue;
    sel.push(v);
  }
  const nuevas = new Set(sel.map(v => v.k));
  for (const k of R.cumSel || []) if (!nuevas.has(k) && k.el) { k.el.remove(); k.el = null; }
  for (const v of sel) if (!v.k.el) {
    v.k.el = h('div', { class: 'ra-cum' }, h('i'), h('span', {}, v.k.nombre, h('small', {}, Math.round(v.k.ele).toLocaleString('es-CL') + ' m · ' + fmtDist(v.k.d))));
    R.capaC.append(v.k.el);
  } else v.k.el.querySelector('small').textContent = Math.round(v.k.ele).toLocaleString('es-CL') + ' m · ' + fmtDist(v.k.d);
  R.cumSel = sel.map(v => v.k);
}
function prepararPuntos() {
  R.capaP.textContent = '';
  R.puntos = (R.datos.puntos || []).map(p => {
    const [e, n] = aEN(p.lon, p.lat);
    if (Math.hypot(e, n) > ALCANCE) return null;
    const z = p.cota ?? cota(p.lon, p.lat);
    if (z == null) return null;   // sin cota ni relieve no se sabe a qué altura va
    const pos = new THREE.Vector3(e, z - (1 - REFRACCION) * (e * e + n * n) / (2 * R_TIERRA) + 2, -n);
    const el = h('div', { class: 'ra-pt' }, h('i'), h('span', {}, p.nombre || ''));
    R.capaP.append(el);
    return { ...p, pos, el, scr: null };
  }).filter(Boolean);
  marcarOcultos();
}
// Qué puntos tapa el relieve. Depende solo de dónde está la estación, no de hacia dónde se mira: se
// recalcula al moverse. Con holgura (10 m, sin los primeros 150 m ni los últimos 100): ante la duda
// sobre el DEM de 30 m, el punto se considera visible.
function marcarOcultos() {
  const c = R.camera.position;
  for (const p of R.puntos) {
    const [e, n] = aEN(p.lon, p.lat), y = Math.max(p.pos.y, hLocal(e, n) + 2), dx = p.pos.x - c.x, dy = y - c.y, dz = p.pos.z - c.z, d = Math.hypot(dx, dz);
    p.oculto = false;
    for (let t = 150; t < d - 100; t += 25) { const q = t / d; if (hLocal(c.x + dx * q, -(c.z + dz * q)) > c.y + dy * q + 10) { p.oculto = true; break; } }
    p.el.classList.toggle('oculto', p.oculto);
  }
}

// ------------------------------------------------------------------ abrir / cerrar
function obtenerPosicion(precisa, espera) {
  return new Promise((ok, mal) => {
    if (!navigator.geolocation) return mal(new Error('Sin geolocalización'));
    navigator.geolocation.getCurrentPosition(p => ok(p.coords), mal, { enableHighAccuracy: precisa, timeout: espera, maximumAge: precisa ? 10000 : 60000 });
  });
}
function anotarPrecision(a) { R.gpsAcc = a; R.chipGps.textContent = '📡 ±' + Math.round(a) + ' m'; R.chipGps.classList.toggle('aviso', a > 30); }
async function iniciarCamara() {
  const r0 = R;
  const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
  if (R !== r0) { st.getTracks().forEach(t => t.stop()); return; }   // se cerró mientras se pedía permiso
  r0.video.srcObject = st;   // enseguida: si se cierra desde aquí, cerrar() la apaga
  const tr = st.getVideoTracks()[0];
  // algunos teléfonos abren con zoom digital: sin zoom el campo visual se parece más al supuesto
  try { const cap = tr.getCapabilities?.(); if (cap?.zoom && cap.zoom.min <= 1 && cap.zoom.max >= 1 && tr.getSettings().zoom !== 1) await tr.applyConstraints({ advanced: [{ zoom: 1 }] }); } catch { }
  if (R !== r0) return;
  await r0.video.play();
  r0.video.addEventListener('loadedmetadata', ajustarTamano); r0.video.addEventListener('resize', ajustarTamano);
}

// ctx: { toast, declinacion(lat,lon), datos() → {puntos:[{id,lat,lon,nombre,cota}], lineas:[{geom,color}]},
//        terminar(res) → Promise<boolean> (true = guardada), permisoOri: Promise|null, sim: {lat,lon,rumbo}|null, alCerrar() }
// la pantalla no se apaga mientras se mapea; al volver de otra app se recupera eso y la cámara
async function despierta() {
  const r0 = R;
  try { const l = await navigator.wakeLock?.request('screen'); if (R === r0) r0.vela = l; else l?.release(); } catch { }
}
async function alVolver() {
  if (document.visibilityState !== 'visible' || !R) return;
  despierta();
  const st = R.video.srcObject; if (!st) return;
  try {
    if (st.getVideoTracks()[0]?.readyState === 'ended') { await iniciarCamara(); if (R?.fija) R.video.pause(); }
    else if (!R.fija) await R.video.play();
  } catch (e) { console.warn('RA cámara:', e); R?.ctx.toast('La cámara se detuvo: cierra y vuelve a abrir la RA'); }
}
const SIN_AVANCE = 25000;   // ms sin que llegue ninguna tesela de relieve: se deja de esperar la red
export async function abrir(ctx) {
  if (R) return;
  const p = iniciar(ctx), r0 = R;   // iniciar() crea R antes de su primer await
  try { await p; } catch (e) {
    console.warn('RA:', e);
    if (R !== r0) return;           // ya la cerraron (o hay otra abierta)
    R.verts = []; cerrar();
    ctx.toast(/antiguo/.test(e?.message) ? 'La RA necesita un navegador más nuevo (en iPhone, iOS 16.4 o posterior)' : /WebGL/i.test(e?.message || '') ? 'La RA necesita gráficos 3D (WebGL) y este navegador no los entrega' : 'No se pudo abrir la RA. Inténtalo de nuevo');
  }
}
async function iniciar(ctx) {
  const r0 = R = { ctx, corte: new AbortController(), satOp: +(leer('sat') || 0), modo: 'alinear', fija: false, verts: [], puntos: [], listo: false, tokPerfil: 0,
    fovLargo: +(leer('fov') || FOV_DEF), ajuste: { yaw: 0, pitch: 0 },   // la corrección guardada entra con la brújula (ponerCorreccion)
    S: { qDisp: new THREE.Quaternion(), qObj: new THREE.Quaternion(), tiene: false, absoluto: false, iosOff: null, precision: null, decl: 0 } };
  construirUI();
  pintarPie();
  const sim = ctx.sim;
  // 1) sensores: el permiso de iPhone ya se pidió dentro del toque (ctx.permisoOri)
  if (!sim) {
    try { if (ctx.permisoOri) await ctx.permisoOri; } catch { }
    if (R !== r0) return;
    R.onOriAbs = e => onOrientacion(e, true); R.onOri = e => onOrientacion(e, !!e.absolute);
    if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', R.onOriAbs);
    addEventListener('deviceorientation', R.onOri);
  }
  if (typeof DecompressionStream === 'undefined') throw new Error('navegador antiguo');   // sin él no se lee el relieve
  // 2) cámara: no es fatal (sin cámara se dibuja sobre fondo oscuro y se apunta con el dedo)
  let sinCamara = !!sim;
  if (!sim) {
    try {
      if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('https');
      await iniciarCamara();
    } catch (e) { console.warn('RA cámara:', e); sinCamara = true; }
  }
  if (R !== r0) return;
  // 3) posición
  let c = null;
  if (sim) c = { latitude: sim.lat, longitude: sim.lon, accuracy: 5 };
  else {
    msgCarga('Buscando tu ubicación…');
    try { c = await obtenerPosicion(true, 15000); }
    catch { if (R !== r0) return; try { msgCarga('El GPS tarda: probando una ubicación aproximada…'); c = await obtenerPosicion(false, 12000); } catch { } }
  }
  if (R !== r0) return;
  if (!c) { ctx.toast('Sin ubicación: la RA necesita el GPS'); cerrar(); return; }
  anotarPrecision(c.accuracy);
  setOrigen(c.latitude, c.longitude);
  try { R.S.decl = ctx.declinacion(c.latitude, c.longitude) || 0; } catch { R.S.decl = 0; }
  // 4) relieve
  const total = contarTeselas(12, ALCANCE * 1.05) + contarTeselas(10, LEJOS * 1.02);
  let hechas = 0, plazo = 0;
  const esperar = () => { clearTimeout(plazo); plazo = setTimeout(() => r0.corte.abort(), SIN_AVANCE); };
  const avance = () => { if (R !== r0) return; esperar(); msgCarga('Cargando el relieve… ' + Math.round(++hechas / total * 100) + ' %'); };
  esperar();
  msgCarga('Cargando el relieve…');
  const [cerca, lejos] = await Promise.all([mosaico(12, ALCANCE * 1.05, avance), mosaico(10, LEJOS * 1.02, avance)]);
  clearTimeout(plazo);
  if (R !== r0) return;
  R.DEM = cerca; R.DEM2 = lejos;
  if (cerca.fallidas === cerca.n) { ctx.toast('No se pudo bajar el relieve (¿sin señal?). Ábrelo una vez con conexión en esta zona.'); cerrar(); return; }
  if (cota(c.longitude, c.latitude) == null) { ctx.toast('No se pudo bajar el relieve de donde estás: inténtalo con mejor señal'); cerrar(); return; }
  R.faltan = cerca.fallidas + lejos.fallidas;   // queda escrito en el panel mientras dure la RA (pintarPie)
  // 5) escena
  R.sinCamara = sinCamara;
  if (sinCamara) R.ov.classList.add('ra-sincam');
  R.renderer = new THREE.WebGLRenderer({ canvas: R.canvas, antialias: true, alpha: true });
  R.renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); R.renderer.setClearColor(0x000000, 0); R.renderer.autoClear = false;
  R.scene = new THREE.Scene();
  R.camera = new THREE.PerspectiveCamera(60, 1, 5, LEJOS * 1.5); R.camera.rotation.order = 'YXZ';
  R.camera.position.set(0, hLocal(0, 0) + OJO, 0);
  if (sim) R.ajuste = { yaw: sim.rumbo || 0, pitch: 0 };
  ajustarTamano();
  construirProfundidad();
  R.datos = await ctx.datos();
  if (R !== r0) return;
  prepararPuntos(); pintarLineasProyecto();
  prepararCumbres();   // sin await: los nombres aparecen cuando carguen, no demoran la RA
  R.listo = true; msgCarga(null); pintarPie(); avisarCorreccion();
  R.raf = requestAnimationFrame(bucle);
  despierta(); R.onVis = alVolver; document.addEventListener('visibilitychange', R.onVis);
  calcularPerfil();
  prepararSatelite();
  if (sinCamara && !sim) ctx.toast('Sin cámara: se dibuja sobre fondo oscuro. La cámara necesita https y permiso.');
  // 6) GPS en vivo: la estación sigue al geólogo mientras la imagen no esté fija
  if (!sim && navigator.geolocation) R.gpsWatch = navigator.geolocation.watchPosition(p => {
    if (R !== r0 || !R.listo || R.fija) return; // la imagen fija corresponde al lugar donde se tomó
    // La precisión que se muestra y se guarda es la de la posición EN USO, no la de la última lectura.
    // Se cambia de posición si la lectura es bastante mejor, o si uno caminó más de lo que ella puede errar.
    const [e, n] = aEN(p.coords.longitude, p.coords.latitude), a = p.coords.accuracy;
    if (Math.hypot(e, n) > ALCANCE * 0.6 && a < ALCANCE * 0.3) { if (!R.avisoLejos) ctx.toast('Te alejaste del relieve cargado: cierra y vuelve a abrir la RA'); R.avisoLejos = true; return; }
    const d = Math.hypot(e - R.camera.position.x, n + R.camera.position.z), mejor = a < 0.7 * R.gpsAcc;
    if (!mejor && !(d > Math.max(25, a))) return;
    if (d > 3 && Number.isNaN(hReal(e, n))) return;
    anotarPrecision(a);
    if (d > 3) {
      R.camera.position.set(e, hLocal(e, n) + OJO, -n);
      if (R.camera.position.distanceTo(R.profPos) > 150) construirProfundidad();
      marcarOcultos();
      reubicarSatelite();
      calcularPerfil();
    }
  }, () => { }, { enableHighAccuracy: true, maximumAge: 5000 });
  setTimeout(() => {
    if (R !== r0 || sim) return;
    R.avisaNorte = true;
    if (!R.S.absoluto) { pintarPie(); ctx.toast(R.S.tiene ? 'La brújula no indica el norte' : 'El navegador no entrega la brújula: apunta arrastrando con el dedo'); }
  }, 3500);
}

export function cerrar() {
  if (!R) return;
  if (R.verts.length > 1 && !confirm('Hay una línea sin terminar. ¿Salir igual?')) return;
  const r = R; R = null;
  r.corte.abort();
  if (r.onVis) document.removeEventListener('visibilitychange', r.onVis);
  r.vela?.release().catch(() => { });
  cancelAnimationFrame(r.raf);
  if (r.gpsWatch != null) navigator.geolocation.clearWatch(r.gpsWatch);
  if (r.onOriAbs) removeEventListener('deviceorientationabsolute', r.onOriAbs);
  if (r.onOri) removeEventListener('deviceorientation', r.onOri);
  if (r.onResize) removeEventListener('resize', r.onResize);
  r.video.srcObject?.getTracks().forEach(t => t.stop());
  try { r.satScene?.traverse(x => { x.geometry?.dispose(); x.material?.map?.dispose(); x.material?.dispose(); }); } catch { }
  try { r.base?.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); } catch { }
  try { r.scene?.traverse(x => { x.geometry?.dispose(); x.material?.dispose(); }); r.renderer?.dispose(); } catch { }
  r.ov.remove();
  r.ctx.alCerrar?.();
}
export const abierto = () => !!R;
// solo para pruebas (smoke / consola): estado interno y el rayo, sin tocar la interfaz
export const _prueba = () => R && { satOp: R.satOp, satMallas: R.satMallas?.length || 0, verts: R.verts, modo: R.modo, fija: R.fija, ajuste: R.ajuste, perfil: R.perfil?.children.length || 0, puntos: R.puntos, listo: R.listo, trazo: R.trazo, rectos: R.rectos, gps: R.gpsAcc, camara: R.camera, sinNorte: sinNorte(), lupa: !!R.lupaPos, foto: R.fotoTam,
  mirar: p => proyectar(p),
  rayo: (x, y) => rayoTerreno(x, y), tocar: (x, y) => agregarVertice(x, y) };
