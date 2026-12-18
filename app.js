// Filtro Lhama — arte de lhama (gerada por IA) "vestida" na malha do rosto (MediaPipe Face Landmarker + three.js).
// Os olhos da pessoa aparecem por cima; o resto da cabeça vira lhama. Modo OBS: ?obs=1 (sem botões, câmera direto, 16:9).
import * as THREE from 'three';
import { FaceLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';

const $ = id => document.getElementById(id);
const param = k => new URLSearchParams(location.search).get(k);
const OBS = !!param('obs');
const aviso = t => { if (OBS) return; $('aviso').hidden = !t; $('aviso').textContent = t || ''; };
if (OBS) document.body.classList.add('obs');

// malha canônica do rosto (468 pontos) + UVs da arte da lhama (rosto + 2 anéis em volta: orelhas, topete, pescoço)
const [MODELO, ARTE, FATORES] = await Promise.all(['face_model.json', 'assets/lhama_uv.json', 'assets/fatores.json'].map(u => fetch(u + '?v=4').then(r => r.json())));
const N = 468, OVAL = ARTE.oval, NA = OVAL.length, NV = N + NA * FATORES.length;
const OLHO_E = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const OLHO_D = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const BOCA = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];

// ---------- cena ----------
const canvas = $('cena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
let W = 1280, H = 720;
const camera = new THREE.OrthographicCamera(0, W, 0, -H, 0.1, 20000);
camera.position.z = 5000;
scene.add(new THREE.AmbientLight(0xffffff, 1.4));
const luz = new THREE.DirectionalLight(0xffffff, 1.3); luz.position.set(0.3, 0.7, 1); scene.add(luz);

const fundoMat = new THREE.MeshBasicMaterial({ toneMapped: false });
const fundo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), fundoMat);
fundo.position.z = -8000; scene.add(fundo);

// máscara: rosto + anéis
const geo = new THREE.BufferGeometry();
const pos = new Float32Array(NV * 3);
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ARTE.uv.flat()), 2));
const idx = MODELO.idx.slice();
for (let k = 1; k < BOCA.length - 1; k++) idx.push(BOCA[0], BOCA[k], BOCA[k + 1]); // fecha a boca
for (let r = 0; r < FATORES.length; r++) for (let j = 0; j < NA; j++) {
  const j2 = (j + 1) % NA;
  const a = r ? N + (r - 1) * NA + j : OVAL[j], b = r ? N + (r - 1) * NA + j2 : OVAL[j2];
  const a1 = N + r * NA + j, b1 = N + r * NA + j2;
  idx.push(a, b, b1, a, b1, a1);
}
geo.setIndex(idx);
const tex = await new THREE.TextureLoader().loadAsync('assets/lhama.png?v=4');
tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
const mascara = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, toneMapped: false, depthTest: false }));
mascara.frustumCulled = false; mascara.renderOrder = 2; scene.add(mascara);

// volume da cabeça atrás da arte (cobre cabelo e laterais quando a pessoa vira o rosto)
const cabeca = new THREE.Group(); scene.add(cabeca);
const geoCranio = new THREE.SphereGeometry(1, 96, 64);
{ const a = geoCranio.attributes.position; for (let k = 0; k < a.count; k++) { const x = a.getX(k), y = a.getY(k), z = a.getZ(k);
  const n = Math.sin(9 * x + 4 * y) * Math.sin(11 * y - 3 * z) * Math.sin(7 * z + 5 * x) + 0.5 * Math.sin(23 * x + 19 * y + 17 * z);
  const f = 1 + 0.04 * n; a.setXYZ(k, x * f, y * f, z * f); } geoCranio.computeVertexNormals(); }
const cranio = new THREE.Mesh(geoCranio, new THREE.MeshBasicMaterial({ color: 0xe6ded3, toneMapped: false }));
cranio.scale.set(0.68, 0.66, 0.64); cranio.position.set(0, 0.04, -0.5); cranio.renderOrder = 1;
cabeca.add(cranio);

// olhos da pessoa: recortes do vídeo desenhados por cima de tudo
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
    const pts = [[cx, cy], ...c.map(i => [cx + (Q[i].x - cx) * 1.04, cy + (Q[i].y - cy) * 1.04])];
    pts.forEach(([x, y], k) => { P_[k * 3] = x; P_[k * 3 + 1] = y; P_[k * 3 + 2] = 0; U[k * 2] = x / W; U[k * 2 + 1] = 1 + y / H; });
    m.geometry.attributes.position.needsUpdate = m.geometry.attributes.uv.needsUpdate = true;
    if (m.material.map !== fundoMat.map) { m.material.map = fundoMat.map; m.material.needsUpdate = true; }
  }
}
// boca da lhama: quando a pessoa abre a boca, aparece o interior (escuro, com língua) no contorno interno dos lábios
const texBoca = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  let gr = g.createRadialGradient(128, 110, 10, 128, 128, 150); gr.addColorStop(0, '#5a1f24'); gr.addColorStop(1, '#240b0e');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  gr = g.createRadialGradient(128, 250, 10, 128, 240, 120); gr.addColorStop(0, '#e38c95'); gr.addColorStop(0.7, '#c76874'); gr.addColorStop(1, 'rgba(199,104,116,0)');
  g.fillStyle = gr; g.beginPath(); g.ellipse(128, 240, 110, 80, 0, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const bocaGeo = new THREE.BufferGeometry();
bocaGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BOCA.length + 1) * 3), 3));
bocaGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((BOCA.length + 1) * 2), 2));
{ const ix = []; for (let k = 1; k <= BOCA.length; k++) ix.push(0, k, k % BOCA.length + 1); bocaGeo.setIndex(ix); }
const boca = new THREE.Mesh(bocaGeo, new THREE.MeshBasicMaterial({ map: texBoca, toneMapped: false, depthTest: false, transparent: true, side: THREE.DoubleSide }));
boca.renderOrder = 5; boca.frustumCulled = false; scene.add(boca);
function atualizaBoca(Q) {
  const P_ = bocaGeo.attributes.position.array, U = bocaGeo.attributes.uv.array;
  let cx = 0, cy = 0; BOCA.forEach(i => { cx += Q[i].x; cy += Q[i].y; }); cx /= BOCA.length; cy /= BOCA.length;
  const pts = [[cx, cy], ...BOCA.map(i => [cx + (Q[i].x - cx) * 1.08, cy + (Q[i].y - cy) * 1.15])];
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  pts.forEach(([x, y], k) => { P_[k * 3] = x; P_[k * 3 + 1] = y; P_[k * 3 + 2] = 0; U[k * 2] = (x - x0) / (x1 - x0 || 1); U[k * 2 + 1] = (y - y0) / (y1 - y0 || 1); });
  bocaGeo.attributes.position.needsUpdate = bocaGeo.attributes.uv.needsUpdate = true;
}
const mostra = v => { mascara.visible = cabeca.visible = boca.visible = v; remendos.forEach(m => m.visible = v); };
mostra(false);

// ---------- encaixe a cada quadro ----------
const v3 = () => new THREE.Vector3();
const P = Array.from({ length: N }, v3), suave = Array.from({ length: N }, v3);
let temSuave = false;
const dir = v3(), cima = v3(), frente = v3(), ctr = v3(), base = new THREE.Matrix4(), escala = new THREE.Matrix4();

function encaixa(lm) {
  for (let i = 0; i < N; i++) { const p = lm[i]; P[i].set(p.x * W, -p.y * H, -p.z * W); }
  if (!temSuave) { P.forEach((p, i) => suave[i].copy(p)); temSuave = true; }
  else P.forEach((p, i) => suave[i].lerp(p, 0.65));
  const Q = suave;
  dir.subVectors(Q[454], Q[234]); const larg = dir.length(); dir.normalize();
  cima.subVectors(Q[10], Q[152]).normalize();
  frente.crossVectors(dir, cima).normalize(); cima.crossVectors(frente, dir).normalize();
  ctr.copy(Q[168]);
  for (let i = 0; i < N; i++) { pos[i * 3] = Q[i].x; pos[i * 3 + 1] = Q[i].y; pos[i * 3 + 2] = Q[i].z; }
  for (let r = 0; r < FATORES.length; r++) for (let j = 0; j < NA; j++) {
    const q = Q[OVAL[j]], f = FATORES[r][j], o = (N + r * NA + j) * 3;
    pos[o] = ctr.x + (q.x - ctr.x) * f; pos[o + 1] = ctr.y + (q.y - ctr.y) * f; pos[o + 2] = q.z - larg * 0.05 * (r + 1);
  }
  geo.attributes.position.needsUpdate = true;
  base.makeBasis(dir, cima, frente); base.setPosition(ctr);
  cabeca.matrixAutoUpdate = false; cabeca.matrix.copy(base).multiply(escala.makeScale(larg, larg, larg));
  atualizaOlhos(Q);
  atualizaBoca(Q);
  mostra(true);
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
  canvas.classList.toggle('espelho', !OBS && video && usarFrontal);
  if (!OBS) { $('inicio').hidden = true; $('barra').hidden = false; }
}

async function abreCamera() {
  aviso('Abrindo a câmera…');
  try {
    if (stream) stream.getTracks().forEach(t => t.stop());
    const ideal = OBS ? { width: { ideal: 1920 }, height: { ideal: 1080 } } : { width: { ideal: 1280 }, height: { ideal: 1280 } };
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: usarFrontal ? 'user' : 'environment', ...ideal }, audio: false });
    const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
    usaFonte(v, true);
    aviso('Carregando o filtro…'); await prontoDetector; aviso('');
  } catch (e) {
    console.error(e); aviso('');
    if (OBS) { $('obsErro').hidden = false; return; }
    alerta('Não foi possível abrir a câmera. Confira a permissão do navegador ou use uma foto.');
  }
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
    else if (performance.now() - ultimoRosto < 700) { /* perdeu o rosto por instantes: mantém a lhama no lugar */ }
    else { mostra(false); temSuave = false; aviso(fonteEhVideo ? 'Mostre o rosto para a câmera 🦙' : 'Não achei um rosto nessa foto'); }
  }
  renderer.render(scene, camera);
}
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
$('voltar').onclick = () => { $('previa').hidden = true; };
$('compartilhar').onclick = async () => {
  try { await navigator.share({ files: [new File([blobFoto], 'lhama.jpg', { type: 'image/jpeg' })], title: 'Virei lhama 🦙' }); } catch { }
};

if (param('foto')) abreFoto(param('foto'));      // teste: ?foto=URL
else if (OBS) { $('inicio').hidden = true; abreCamera(); }
