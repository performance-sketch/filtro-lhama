// Filtro Lhama — máscara de lhama presa à malha do rosto (MediaPipe Face Landmarker + three.js)
// Os olhos da pessoa aparecem pelos buracos da máscara; o resto do rosto vira lhama.
import * as THREE from 'three';
import { FaceLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';

const $ = id => document.getElementById(id);
const param = k => new URLSearchParams(location.search).get(k);
const aviso = t => { $('aviso').hidden = !t; $('aviso').textContent = t || ''; };

// ---------- malha canônica do rosto (468 pontos, UV e triângulos do MediaPipe) ----------
const MODELO = await (await fetch('face_model.json')).json();
const N = 468;

// pesos de deformação calculados uma vez a partir do rosto canônico (cm)
const pesoFocinho = new Float32Array(N), pesoBorda = new Float32Array(N), pesoTesta = new Float32Array(N);
const lisa = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
for (let i = 0; i < N; i++) {
  const [x, y] = MODELO.pos[i];
  const d = Math.hypot(x / 3.4, (y + 2.4) / 3.3);           // elipse que cobre nariz e boca
  pesoFocinho[i] = Math.pow(Math.max(0, 1 - d * d), 1.3);
  pesoBorda[i] = lisa(0.62, 1.0, Math.hypot(x / 7.7, y / 9.0)); // contorno do rosto
  pesoTesta[i] = lisa(4.0, 8.3, y);                           // topo da testa
}

// ---------- textura da lhama pintada no espaço UV ----------
const S = 1024;
const uvPx = i => [MODELO.uv[i][0] * S, (1 - MODELO.uv[i][1]) * S];
const OLHO_E = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const OLHO_D = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const PALP_E = [246, 161, 160, 159, 158, 157], PALP_D = [466, 388, 387, 386, 385, 384];
const SOBR_E = [70, 63, 105, 66, 107], SOBR_D = [300, 293, 334, 296, 336];
const BOCA = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

function rnd(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function pintaLhama(est) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), r = rnd(7);
  const centro = uvPx(6);
  const nz = uvPx(4), lb = uvPx(14), fx = (nz[0] + lb[0]) / 2, fy = (nz[1] + lb[1]) / 2 + 4;
  const testa = uvPx(151), topo = uvPx(10), nt = uvPx(1), n2 = uvPx(2), l0 = uvPx(0);
  const m1 = uvPx(78), m2 = uvPx(308), mc = uvPx(13);
  const mancha = (x, y, rx, ry, cor, a0, a1) => {
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    const gg = g.createRadialGradient(0, 0, 0, 0, 0, rx); gg.addColorStop(0, `rgba(${cor},${a0})`); gg.addColorStop(0.62, `rgba(${cor},${a0})`); gg.addColorStop(1, `rgba(${cor},${a1})`);
    g.fillStyle = gg; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore();
  };
  // fios de pelo
  const fios = (n, x0, y0, rx, ry, cores, comp, larg, queda = 0) => {
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const x = x0 + Math.cos(a) * rx * d, y = y0 + Math.sin(a) * ry * d;
      const ang = queda ? Math.PI / 2 + (r() - 0.5) * queda : Math.atan2(y - centro[1] + 120, x - centro[0]) * 0.35 + Math.PI / 2 + (r() - 0.5) * 0.7;
      const L = comp * (0.6 + r() * 0.8), curva = (r() - 0.5) * L * 0.5;
      g.strokeStyle = cores[(r() * cores.length) | 0]; g.lineWidth = larg * (0.6 + r() * 0.8);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(ang) * L * 0.5 + curva, y + Math.sin(ang) * L * 0.5, x + Math.cos(ang) * L, y + Math.sin(ang) * L); g.stroke();
    }
  };
  g.lineCap = 'round';
  if (est === 'natural') {
    // visual de referência: alpaca de rosto branco, laterais marrom-avermelhadas, topete branco desgrenhado
    g.fillStyle = '#9a6a48'; g.fillRect(0, 0, S, S);
    // faixa branca no meio do rosto (testa ao focinho), com borda suave
    mancha(centro[0], (centro[1] + fy) / 2, S * 0.3, S * 0.46, '243,238,230', 1, 0);
    fios(9000, S / 2, S / 2, S * 0.75, S * 0.75, ['rgba(120,78,50,.35)', 'rgba(170,120,82,.35)', 'rgba(90,58,38,.3)'], 16, 2.2);
    fios(9000, centro[0], (centro[1] + fy) / 2, S * 0.24, S * 0.4, ['rgba(255,255,255,.55)', 'rgba(228,220,206,.45)', 'rgba(250,246,240,.5)'], 15, 2);
    // focinho bem branco
    mancha(fx, fy, 205, 195, '250,247,242', 1, 0);
    fios(2500, fx, fy, 150, 140, ['rgba(255,255,255,.6)', 'rgba(225,218,208,.4)'], 9, 1.6);
    // franja branca desgrenhada caindo na testa
    fios(2200, testa[0], (testa[1] + topo[1]) / 2, S * 0.27, Math.abs(testa[1] - topo[1]) * 0.75, ['rgba(255,255,255,.7)', 'rgba(236,228,214,.6)', 'rgba(210,198,180,.5)'], 46, 3, 0.9);
    fios(300, testa[0], topo[1] + 30, S * 0.25, 60, ['rgba(140,88,58,.55)', 'rgba(110,66,42,.5)'], 40, 3, 0.9);
    // nariz escuro: almofada + narinas, fenda até o lábio
    mancha(nt[0], nt[1] + 6, 78, 46, '58,50,47', 0.95, 0);
    g.fillStyle = '#141010';
    for (const [i, ang] of [[98, -0.6], [327, 0.6]]) {
      const p = uvPx(i); g.save(); g.translate(p[0], p[1] - 6); g.rotate(ang);
      g.beginPath(); g.ellipse(0, 0, 34, 13, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }
    g.strokeStyle = '#3a3330'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(n2[0], n2[1] - 6); g.lineTo(l0[0], l0[1] + 8); g.stroke();
    // dentro da boca escuro (aparece quando a pessoa abre a boca)
    g.fillStyle = '#3d2b27'; g.beginPath(); BOCA.map(uvPx).forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
    g.strokeStyle = '#4a403c';
    // boca: linha no encontro dos lábios
    g.lineWidth = 6; g.beginPath(); g.moveTo(m1[0] - 6, m1[1] - 4); g.quadraticCurveTo(mc[0], mc[1] + 10, m2[0] + 6, m2[1] - 4); g.stroke();
  } else {
    // estilo FOFA (referência 2): rosto branco liso, juba creme fofa em volta, nariz rosado, boca em Y
    g.fillStyle = '#e8dcc9'; g.fillRect(0, 0, S, S);
    fios(11000, S / 2, S / 2, S * 0.75, S * 0.75, ['rgba(255,250,240,.55)', 'rgba(214,198,174,.45)', 'rgba(186,166,140,.35)'], 20, 2.6);
    mancha(centro[0], (centro[1] + fy) / 2 + 10, S * 0.31, S * 0.43, '250,247,243', 1, 0);
    fios(1500, centro[0], (centro[1] + fy) / 2, S * 0.2, S * 0.3, ['rgba(255,255,255,.35)', 'rgba(235,228,218,.25)'], 8, 1.2);
    // franja fofa creme na testa
    fios(1600, testa[0], (testa[1] + topo[1]) / 2 - 10, S * 0.26, Math.abs(testa[1] - topo[1]) * 0.6, ['rgba(255,252,246,.7)', 'rgba(232,220,202,.6)', 'rgba(210,194,170,.45)'], 34, 3, 0.9);
    // focinho grande e redondo, com sombra embaixo e os dois "gomos" do lábio
    mancha(fx, fy + 46, 220, 150, '196,180,164', 0.35, 0);
    mancha(fx, fy, 205, 175, '255,254,252', 1, 0);
    g.save(); g.filter = 'blur(5px)'; g.strokeStyle = 'rgba(165,145,132,.45)'; g.lineWidth = 9;
    for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(l0[0], l0[1] + 10); g.quadraticCurveTo(l0[0] + sx * 95, l0[1] - 10, l0[0] + sx * 120, mc[1] + 25); g.stroke(); }
    g.restore();
    // nariz rosado (triângulo arredondado) e narinas
    g.save(); g.translate(nt[0], nt[1] + 4);
    const gn = g.createLinearGradient(0, -34, 0, 34); gn.addColorStop(0, '#e2a4a0'); gn.addColorStop(1, '#b8716d'); g.fillStyle = gn;
    g.beginPath(); g.moveTo(-62, -22); g.quadraticCurveTo(0, -46, 62, -22); g.quadraticCurveTo(70, -8, 40, 14); g.quadraticCurveTo(0, 50, -40, 14); g.quadraticCurveTo(-70, -8, -62, -22); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-14, -22, 18, 7, -0.2, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = '#7d4542';
    for (const [i, ang] of [[98, -0.5], [327, 0.5]]) { const q = uvPx(i); g.save(); g.translate(q[0] + (q[0] < nt[0] ? 14 : -14), q[1] - 2); g.rotate(ang); g.beginPath(); g.ellipse(0, 0, 18, 8, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
    // boca em Y: fenda do nariz até a boca + sorriso
    g.fillStyle = '#3d2b27'; g.beginPath(); BOCA.map(uvPx).forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
    g.strokeStyle = '#6b4a45'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(nt[0], nt[1] + 44); g.lineTo(l0[0], mc[1] + 4); g.stroke();
    g.beginPath(); g.moveTo(m1[0] - 26, m1[1] - 14); g.quadraticCurveTo(mc[0], mc[1] + 26, m2[0] + 26, m2[1] - 14); g.stroke();
  }
  let gr;
  // olhos: mancha escura, delineado e cílios; depois o buraco por onde aparece o olho da pessoa
  const poli = (idx, esc) => {
    const pts = idx.map(uvPx), cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    g.beginPath(); pts.forEach(([x, y], k) => { const X = cx + (x - cx) * esc, Y = cy + (y - cy) * esc; k ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.closePath();
    return [cx, cy];
  };
  for (const [olho, palp, sobr] of [[OLHO_E, PALP_E, SOBR_E], [OLHO_D, PALP_D, SOBR_D]]) {
    const [cx, cy] = poli(olho, 1.0);
    const anel = est === 'natural' ? .45 : .2; gr = g.createRadialGradient(cx, cy, 30, cx, cy, 110); gr.addColorStop(0, `rgba(70,50,40,${anel})`); gr.addColorStop(1, 'rgba(70,50,40,0)');
    g.fillStyle = gr; g.fillRect(cx - 130, cy - 130, 260, 260);
    // cílios no alto da pálpebra
    const fofa = est !== 'natural'; g.strokeStyle = '#2a1c15'; g.lineWidth = fofa ? 5 : 3;
    for (const i of palp) { const [x, y] = uvPx(i), dx = x - cx, dy = y - cy, L = Math.hypot(dx, dy) || 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx / L * (fofa ? 24 : 16), y + dy / L * (fofa ? 24 : 16) - (fofa ? 10 : 6)); g.stroke(); }
    // sobrancelha de pelo
    g.strokeStyle = '#2a1c15'; g.lineWidth = 7; poli(olho, 1.1); g.stroke();
    g.save(); g.globalCompositeOperation = 'destination-out'; poli(olho, 1.06); g.fill(); g.restore();
  }
  // borda suave: só fica o que está dentro do contorno do rosto
  const m = document.createElement('canvas'); m.width = m.height = S; const mg = m.getContext('2d');
  mg.filter = 'blur(10px)'; mg.fillStyle = '#000'; mg.beginPath();
  const pc = uvPx(6); OVAL.map(uvPx).forEach(([x, y], k) => { const X = pc[0] + (x - pc[0]) * 0.97, Y = pc[1] + (y - pc[1]) * 0.97; k ? mg.lineTo(X, Y) : mg.moveTo(X, Y); }); mg.closePath(); mg.fill();
  g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.globalCompositeOperation = 'source-over';
  return c;
}

// ---------- cena ----------
const canvas = $('cena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
let W = 1280, H = 720;
const camera = new THREE.OrthographicCamera(0, W, 0, -H, 0.1, 20000);
camera.position.z = 5000;
scene.add(new THREE.AmbientLight(0xffffff, 1.25));
const luz = new THREE.DirectionalLight(0xffffff, 1.6); luz.position.set(0.3, 0.7, 1); scene.add(luz);

// fundo = câmera ou foto
const fundoMat = new THREE.MeshBasicMaterial({ toneMapped: false });
const fundo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fundoMat);
fundo.position.z = -8000; scene.add(fundo);

// máscara
const geo = new THREE.BufferGeometry();
const pos = new Float32Array(N * 3);
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(MODELO.uv.flat()), 2));
// fecha a boca (a malha do MediaPipe tem um buraco entre os lábios): leque pelo contorno interno
const idx = MODELO.idx.slice(); for (let k = 1; k < BOCA.length - 1; k++) idx.push(BOCA[0], BOCA[k], BOCA[k + 1]);
geo.setIndex(idx);
let estilo = param('estilo') === 'natural' ? 'natural' : 'fofa';
const texLhama = new THREE.CanvasTexture(pintaLhama(estilo)); texLhama.colorSpace = THREE.SRGBColorSpace; texLhama.anisotropy = 4;
const mascara = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texLhama, transparent: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.02 }));
mascara.frustumCulled = false; scene.add(mascara);

// orelhas e topete 3D (em unidades da largura do rosto)
const cabeca = new THREE.Group(); scene.add(cabeca);
// textura de pelo pequena para orelhas e topete
const texPelo = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = rnd(11);
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.lineCap = 'round';
  for (let k = 0; k < 2600; k++) { const x = r() * 256, y = r() * 256, a = r() * Math.PI * 2, L = 5 + r() * 9; g.strokeStyle = r() < .5 ? 'rgba(170,140,105,.35)' : 'rgba(255,255,255,.6)'; g.lineWidth = 1 + r() * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const pelo = c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, map: texPelo });
// orelha em forma de folha (base larga, ponta fina), achatada
const folha = (w, h) => { const pts = []; for (let k = 0; k <= 24; k++) { const t = k / 24; pts.push(new THREE.Vector2(w * Math.pow(Math.sin(Math.PI * (0.15 + 0.85 * t)), 0.75) + 0.0005, h * t)); } return new THREE.LatheGeometry(pts, 32); };
const matOrelhaFora = pelo(0xeadfcd), matOrelhaDentro = new THREE.MeshStandardMaterial({ color: 0xe9a7a1, roughness: 1 });
function orelha(lado) {
  const o = new THREE.Group();
  const fora = new THREE.Mesh(folha(0.11, 0.42), matOrelhaFora); fora.scale.z = 0.5;
  const dentro = new THREE.Mesh(folha(0.062, 0.32), matOrelhaDentro); dentro.scale.z = 0.22; dentro.position.set(0, 0.04, 0.03);
  o.add(fora, dentro); o.userData.lado = lado;
  return o;
}
const orelhas = [orelha(-1), orelha(1)];
cabeca.add(...orelhas);
const topete = new THREE.Group(), rt = rnd(3);
for (let k = 0; k < 64; k++) {
  const b = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), pelo(0xffffff)); b.userData.k = k;
  const s = 0.065 + rt() * 0.06; b.scale.set(s, s * 1.25, s);
  const a = rt() * Math.PI * 2, d = Math.sqrt(rt());
  b.position.set(Math.cos(a) * 0.4 * d, 0.64 + Math.sin(a) * 0.16 * d + rt() * 0.05, -0.16 + rt() * 0.16 - d * 0.06);
  topete.add(b);
}
cabeca.add(topete);

// cabeça inteira: volume de pelo atrás da máscara (cobre cabelo, orelhas e laterais ao virar)
const COR_CABECA = 0x8f5f3f;
// esfera com tufos (relevo irregular) para não parecer plástico
const geoCranio = new THREE.SphereGeometry(1, 96, 64);
{ const a = geoCranio.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k), y = a.getY(k), z = a.getZ(k);
  const n = Math.sin(9 * x + 4 * y) * Math.sin(11 * y - 3 * z) * Math.sin(7 * z + 5 * x) + 0.5 * Math.sin(23 * x + 19 * y + 17 * z);
  const f = 1 + 0.045 * n; a.setXYZ(k, x * f, y * f, z * f); } geoCranio.computeVertexNormals(); }
const cranio = new THREE.Mesh(geoCranio, pelo(COR_CABECA));
cranio.scale.set(0.7, 0.82, 0.68); cranio.position.set(0, 0.1, -0.52); cranio.renderOrder = 1;
cabeca.add(cranio);
// a máscara fica sempre por cima do volume da cabeça
mascara.renderOrder = 2; mascara.material.depthTest = false;
cabeca.children.forEach(o => { if (o !== cranio) o.traverse(m => m.renderOrder = 3); });

// os dois estilos: cores e posição das orelhas
const ESTILOS = {
  fofa: { nome: 'Fofa', fora: 0xeadfcd, dentro: 0xe9a7a1, cranio: 0xe4d6c0, topete: [0xfbf8f2, 0xf1e8da, 0xffffff, 0xe8dccb], pos: [0.4, 0.6, -0.36], rot: [-0.15, 0.3, -0.3], esc: 0.95 },
  natural: { nome: 'Natural', fora: 0x7a4a32, dentro: 0x4e2f22, cranio: 0x8f5f3f, topete: [0xf4efe6, 0xece3d4, 0xfaf8f2, 0xe2d6c2], pos: [0.5, 0.4, -0.36], rot: [0.1, 0.45, -2.2], esc: 0.8 },
};
function aplicaEstilo(nome) {
  const e = ESTILOS[nome];
  matOrelhaFora.color.setHex(e.fora); matOrelhaDentro.color.setHex(e.dentro); cranio.material.color.setHex(e.cranio);
  topete.children.forEach(b => b.material.color.setHex(e.topete[b.userData.k % 4]));
  orelhas.forEach(o => { const l = o.userData.lado; o.position.set(e.pos[0] * l, e.pos[1], e.pos[2]); o.rotation.set(e.rot[0], e.rot[1] * l, e.rot[2] * l); o.scale.setScalar(e.esc); });
  const bt = document.getElementById('estilo'); if (bt) bt.textContent = '🦙 ' + e.nome;
}
aplicaEstilo(estilo);

// olhos da pessoa: recortes do vídeo desenhados por cima de tudo, para os olhos sempre aparecerem
function remendoOlho(contorno) {
  const g = new THREE.BufferGeometry(), n = contorno.length + 1;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const ix = []; for (let k = 1; k <= contorno.length; k++) ix.push(0, k, k % contorno.length + 1); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true, side: THREE.DoubleSide }));
  m.renderOrder = 10; m.frustumCulled = false; m.userData.contorno = contorno; scene.add(m); return m;
}
const remendos = [remendoOlho(OLHO_E), remendoOlho(OLHO_D)];
function atualizaOlhos(Q) {
  for (const m of remendos) {
    const c = m.userData.contorno, P_ = m.geometry.attributes.position.array, U = m.geometry.attributes.uv.array;
    let cx = 0, cy = 0; c.forEach(i => { cx += Q[i].x; cy += Q[i].y; }); cx /= c.length; cy /= c.length;
    const pts = [[cx, cy], ...c.map(i => [cx + (Q[i].x - cx) * 1.06, cy + (Q[i].y - cy) * 1.06])];
    pts.forEach(([x, y], k) => { P_[k * 3] = x; P_[k * 3 + 1] = y; P_[k * 3 + 2] = 0; U[k * 2] = x / W; U[k * 2 + 1] = 1 + y / H; });
    m.geometry.attributes.position.needsUpdate = m.geometry.attributes.uv.needsUpdate = true;
    m.material.map = fundoMat.map; m.material.needsUpdate = !m.material.map || m.material.map !== m.userData.ultimoMapa; m.userData.ultimoMapa = m.material.map;
    m.visible = true;
  }
}

// ---------- encaixe no rosto a cada quadro ----------
const v3 = () => new THREE.Vector3();
const P = Array.from({ length: N }, v3), suave = Array.from({ length: N }, v3);
let temSuave = false;
const dir = v3(), cima = v3(), frente = v3(), ctr = v3(), tmp = v3(), centroFoc = v3();
const base = new THREE.Matrix4();

function encaixa(lm) {
  for (let i = 0; i < N; i++) { const p = lm[i]; P[i].set(p.x * W, -p.y * H, -p.z * W); }
  if (!temSuave) { P.forEach((p, i) => suave[i].copy(p)); temSuave = true; }
  else P.forEach((p, i) => suave[i].lerp(p, 0.65));
  const Q = suave;
  dir.subVectors(Q[454], Q[234]); const larg = dir.length(); dir.normalize();
  cima.subVectors(Q[10], Q[152]).normalize();
  frente.crossVectors(dir, cima).normalize(); cima.crossVectors(frente, dir).normalize();
  ctr.copy(Q[168]);
  centroFoc.addVectors(Q[4], Q[14]).multiplyScalar(0.5);
  for (let i = 0; i < N; i++) {
    const p = tmp.copy(Q[i]);
    // contorno para fora (cobre mandíbula e laterais) e testa para cima
    const rel = v3().subVectors(p, ctr); rel.addScaledVector(frente, -rel.dot(frente));
    p.addScaledVector(rel, 0.28 * pesoBorda[i]);
    p.addScaledVector(cima, larg * 0.24 * pesoTesta[i]);
    // focinho maior e mais para frente
    const f = pesoFocinho[i];
    if (f > 0) { const rf = v3().subVectors(Q[i], centroFoc); rf.addScaledVector(frente, -rf.dot(frente)); p.addScaledVector(rf, 0.22 * f); p.addScaledVector(frente, larg * 0.3 * f); p.addScaledVector(cima, -larg * 0.03 * f); }
    pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
  }
  geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  base.makeBasis(dir, cima, frente); base.setPosition(ctr);
  cabeca.matrixAutoUpdate = false; cabeca.matrix.copy(base).multiply(new THREE.Matrix4().makeScale(larg, larg, larg));
  atualizaOlhos(Q);
  mascara.visible = cabeca.visible = true;
}

// ---------- fonte (câmera ou foto) e detecção ----------
let ultimoRosto = 0, detector, fonte = null, fonteEhVideo = false, usarFrontal = true, stream = null, ultimoTs = 0;
async function criaDetector() {
  const arquivos = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
  const op = d => ({ baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', delegate: d }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.3, minFacePresenceConfidence: 0.3, minTrackingConfidence: 0.3 });
  try { if (param('cpu')) throw 0; detector = await FaceLandmarker.createFromOptions(arquivos, op('GPU')); }
  catch { detector = await FaceLandmarker.createFromOptions(arquivos, op('CPU')); }
}
const prontoDetector = criaDetector();

function ajustaTamanho(w, h) {
  W = w; H = h; renderer.setSize(W, H, false);
  camera.left = 0; camera.right = W; camera.top = 0; camera.bottom = -H; camera.updateProjectionMatrix();
  fundo.scale.set(W, H, 1); fundo.position.set(W / 2, -H / 2, -8000);
}

function usaFonte(el, video) {
  fonte = el; fonteEhVideo = video; temSuave = false;
  if (fundoMat.map) fundoMat.map.dispose();
  const t = video ? new THREE.VideoTexture(el) : new THREE.Texture(el);
  t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; fundoMat.map = t; fundoMat.needsUpdate = true;
  ajustaTamanho(video ? el.videoWidth : el.naturalWidth, video ? el.videoHeight : el.naturalHeight);
  canvas.classList.toggle('espelho', video && usarFrontal);
  $('inicio').hidden = true; $('barra').hidden = false; $('estilo').hidden = false;
}

async function abreCamera() {
  aviso('Abrindo a câmera…');
  try {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: usarFrontal ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
    const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
    usaFonte(v, true);
    aviso('Carregando o filtro…'); await prontoDetector; aviso('');
  } catch (e) { console.error(e); aviso(''); alerta('Não foi possível abrir a câmera. Confira a permissão do navegador ou use uma foto.'); }
}
function alerta(t) { $('inicio').hidden = false; $('inicio').querySelector('p').textContent = t; }

async function abreFoto(arq) {
  const img = new Image(); img.src = typeof arq === 'string' ? arq : URL.createObjectURL(arq); await img.decode();
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  usaFonte(img, false);
  aviso('Carregando o filtro…'); await prontoDetector; aviso('');
}

function quadro() {
  requestAnimationFrame(quadro);
  if (!fonte) return;
  if (detector) {
    const ts = Math.max(performance.now(), ultimoTs + 1); ultimoTs = ts;
    const res = detector.detectForVideo(fonte, ts);
    if (res.faceLandmarks && res.faceLandmarks.length) { encaixa(res.faceLandmarks[0]); aviso(''); ultimoRosto = performance.now(); }
    else if (performance.now() - ultimoRosto < 700) { /* perdeu o rosto por instantes (virada de cabeça): mantém a lhama no lugar */ }
    else { remendos.forEach(m => m.visible = false); mascara.visible = cabeca.visible = false; temSuave = false; if (fonteEhVideo) aviso('Mostre o rosto para a câmera 🦙'); else aviso('Não achei um rosto nessa foto'); }
  }
  renderer.render(scene, camera);
}
mascara.visible = cabeca.visible = false; remendos.forEach(m => m.visible = false);
requestAnimationFrame(quadro);

// ---------- foto (recorte 9:16 para Stories, igual ao que aparece na tela) ----------
let blobFoto = null;
async function tiraFoto() {
  $('flash').style.opacity = 1; setTimeout(() => $('flash').style.opacity = 0, 120);
  renderer.render(scene, camera);
  const alvo = 9 / 16; let cw = W, ch = H;
  if (W / H > alvo) cw = Math.round(H * alvo); else ch = Math.round(W / alvo);
  const out = document.createElement('canvas'); out.width = cw; out.height = ch; const g = out.getContext('2d');
  if (canvas.classList.contains('espelho')) { g.translate(cw, 0); g.scale(-1, 1); }
  g.drawImage(canvas, (W - cw) / 2, (H - ch) / 2, cw, ch, 0, 0, cw, ch);
  blobFoto = await new Promise(r => out.toBlob(r, 'image/jpeg', 0.92));
  const url = URL.createObjectURL(blobFoto); $('foto').src = url; $('baixar').href = url;
  $('compartilhar').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([blobFoto], 'lhama.jpg', { type: 'image/jpeg' })] }));
  $('previa').hidden = false;
}

$('abrir').onclick = abreCamera;
$('arquivo').onchange = e => e.target.files[0] && abreFoto(e.target.files[0]);
$('arquivo2').onchange = e => e.target.files[0] && abreFoto(e.target.files[0]);
$('trocar').onclick = () => { usarFrontal = !usarFrontal; abreCamera(); };
$('disparo').onclick = tiraFoto;
$('estilo').onclick = () => { estilo = estilo === 'fofa' ? 'natural' : 'fofa'; texLhama.image = pintaLhama(estilo); texLhama.needsUpdate = true; aplicaEstilo(estilo); };
$('voltar').onclick = () => { $('previa').hidden = true; };
$('compartilhar').onclick = async () => {
  try { await navigator.share({ files: [new File([blobFoto], 'lhama.jpg', { type: 'image/jpeg' })], title: 'Virei lhama 🦙' }); } catch { }
};

// teste: ?foto=URL abre direto com uma imagem
if (param('foto')) abreFoto(param('foto'));
