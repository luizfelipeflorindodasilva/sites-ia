// Passo Aero 01 em tempo real (WebGL2): o tênis do Blender (blender/forma.py), com a mesma luz de estúdio do render.
// Tricô, costuras, espuma e solado são calculados no shader; a rolagem gira, aproxima, troca as cores e desmonta o tênis.
(() => {
const tela = document.getElementById('cena');
const aviso = document.getElementById('carregando'), barra = document.getElementById('barra');
const gravando = /[?&]gravar/.test(location.search);
if (gravando) document.documentElement.classList.add('gravando');
const modoVideo = /[?&]video/.test(location.search);   // vídeo 4:5: tênis maior, só os títulos
if (modoVideo) document.documentElement.classList.add('video');
const mobile = () => innerWidth <= 900;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const linear = c => c.map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);

// ---------- Etapas: pose do tênis, cores do fundo e da página ----------
// yaw = giro, tilt = bico para cima, H = meia-altura do quadro (zoom), x/y = posição na tela, E = desmontagem, cor = paleta
const ETAPAS = [
  { yaw: -0.62, tilt: 0.16, roll: 0.0, H: 0.66, x: 0.22, y: 0.0, E: 0, cor: 0, fundo: '#f4e4d8', fundo2: '#eab9a3', luz: '#ff6a3c', tinta: '#1d0f0a', acento: '#d93a1f' },
  { yaw: 0.0, tilt: 0.02, roll: 0.0, H: 0.64, x: -0.21, y: 0.02, E: 0, cor: 1, fundo: '#dbe9ee', fundo2: '#9fcfd6', luz: '#22c3b0', tinta: '#0a1a2e', acento: '#0e8f80' },
  { yaw: -0.42, tilt: 0.10, roll: 0.0, H: 0.92, x: 0.16, y: 0.02, E: 1, cor: 2, fundo: '#101112', fundo2: '#23281a', luz: '#c6f73a', tinta: '#f2f5ea', acento: '#c6f73a' },
  { yaw: -1.32, tilt: 0.10, roll: 0.06, H: 0.36, x: 0.26, y: 0.02, E: 0, cor: 3, fundo: '#efe3d0', fundo2: '#d9bf98', luz: '#ff9a3a', tinta: '#2a1a0c', acento: '#8a5226' },
  { yaw: -0.45, tilt: 0.14, roll: 0.0, H: 0.60, x: 0.0, y: -0.17, E: 0, cor: -1, fundo: '#efebe6', fundo2: '#dcd3c8', luz: '#ff6a3c', tinta: '#16120f', acento: '#d93a1f' },
];
const MOB = [[0, -.20, 1.1], [0, -.20, 1.1], [0, -.14, 1.55], [0, -.20, .78], [0, -.24, 1.1]];   // x, y, H no celular
const FUNDO_COR = [   // fundo da última etapa conforme a paleta escolhida
  { fundo: '#f4e4d8', fundo2: '#eab9a3', luz: '#ff6a3c' }, { fundo: '#dbe9ee', fundo2: '#9fcfd6', luz: '#22c3b0' },
  { fundo: '#17181a', fundo2: '#2a3120', luz: '#c6f73a' }, { fundo: '#efe3d0', fundo2: '#d9bf98', luz: '#ff9a3a' }];
const ease = x => { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
function hsl([r, g, b]) {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function rgb([h, s, l]) { const k = n => (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map(n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); }
function misturaHsl(a, b, t) {
  const A = hsl(a), B = hsl(b); let dh = B[0] - A[0]; if (dh > .5) dh -= 1; if (dh < -.5) dh += 1;
  if (A[1] < .02) A[0] = B[0]; if (B[1] < .02) dh = 0;
  return rgb([(A[0] + dh * t + 1) % 1, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

// ---------- Shaders ----------
const GLSL_AGX = `
vec3 agxCurva(vec3 x) { vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 v) {
  const mat3 M = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 Mi = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  v = clamp(log2(max(M * v, 1e-10)), -12.47393, 4.026069);
  v = agxCurva((v + 12.47393) / 16.500001);
  float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = pow(max(v, 0.0), vec3(1.35)); v = l + 1.4 * (v - l);
  return clamp(Mi * v, 0.0, 1.0);
}`;
const VS_TELA = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FS_FUNDO = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 cor;
uniform vec3 uFundo, uFundo2, uLuz; uniform float uTempo, uAsp, uSimples; uniform vec2 uCentro, uMouse; uniform float uRaio;
uniform vec4 uSombra; uniform float uSombraF;   // centro xy, raios xy (em unidades da altura da tela)
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * ruido(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
void main() {
  vec2 p = vec2((vUv.x - .5) * uAsp, vUv.y - .5);
  float t = uTempo * .05, n = .5 + .25 * p.x;
  if (uSimples < .5) { vec2 q = vec2(fbm(p * 1.4 + vec2(t, -t * .7)), fbm(p * 1.4 + vec2(-t * .8, t) + 3.3)); n = fbm(p * 1.1 + q * 1.6 + uMouse * .25); }
  vec3 c = mix(uFundo, uFundo2, smoothstep(.25, .85, n) * .75);
  vec2 d = p - vec2(uCentro.x * uAsp, uCentro.y);
  float r = length(d) / max(uRaio, .05);
  float brilho = exp(-r * r * 1.6) * .6;
  c = mix(c, uLuz, clamp(brilho * .45, 0., 1.)) + uLuz * brilho * .12;
  // sombra suave do tênis no "chão"
  vec2 s = (p - vec2(uSombra.x * uAsp, uSombra.y)) / uSombra.zw;
  float sombra = exp(-dot(s, s) * 2.2) * .55 + exp(-dot(s * vec2(1.6, 2.4), s * vec2(1.6, 2.4)) * 3.) * .35;
  c *= 1. - clamp(sombra * uSombraF, 0., .8);
  c *= 1. - .2 * dot(p, p);
  c += (h(gl_FragCoord.xy + fract(uTempo) * 91.) - .5) * .02;
  cor = vec4(c, 1);
}`;
const FS_CAMADA = `#version 300 es
precision highp float;
uniform sampler2D uCena; in vec2 vUv; out vec4 cor;
${GLSL_AGX}
void main() { vec4 c = texture(uCena, vUv); cor = c.a > 1e-4 ? vec4(agx(c.rgb / c.a) * c.a, c.a) : vec4(0); }`;

const VS_TENIS = `#version 300 es
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNor; layout(location = 2) in float aAO;
layout(location = 3) in float aMasc; layout(location = 4) in vec2 aMat;
uniform mat4 uVP, uM; uniform mat3 uR; uniform float uE; uniform vec3 uExp[6];
out vec3 vP, vN, vO, vON; out float vAO, vMasc; flat out int vMat;
void main() {
  vec3 p = aPos / 30000.0; int pt = int(aMat.y + .5);
  vec3 off = uExp[pt] * uE;
  if (pt == 3) off += aNor * 0.04 * uE + vec3(0, 0, 0.05) * uE;            // os recortes descolam do cabedal
  vO = p; vON = aNor;
  vec4 w = uM * vec4(p + off, 1.0);
  vP = w.xyz; vN = uR * aNor; vAO = mix(aAO, 1.0, uE * .7); vMasc = aMasc / 2000.0; vMat = int(aMat.x + .5);
  gl_Position = uVP * w;
}`;
const FS_TENIS = `#version 300 es
precision highp float;
in vec3 vP, vN, vO, vON; in float vAO, vMasc; flat in int vMat;
uniform vec3 uCam; uniform vec3 uCor[9];
uniform vec3 uLuzP[4], uLuzC[4]; uniform float uLuzR[4];
uniform sampler2D uAmb; uniform float uDetalhe; uniform int uPassada;
out vec4 saida;
const float PI = 3.14159265;
vec3 amostra(float u, float v, float l) {
  vec2 c;
  if (l < 0.5) c = vec2(clamp(u, 0.001, 0.999), clamp(v, 0.002, 0.998) * 0.5);
  else { float k = l - 1.0; c = vec2(mod(k, 2.0) * 0.5, 0.5 + floor(k / 2.0) * 0.25) + vec2(clamp(u, 0.002, 0.998) * 0.5, clamp(v, 0.004, 0.996) * 0.25); }
  vec4 t = textureLod(uAmb, c, 0.0); return t.rgb * t.a * 32.0;
}
vec3 amb(vec3 d, float lod) {
  float u = fract(0.5 - atan(d.y, -d.x) / (2.0 * PI)), v = acos(clamp(d.z, -1.0, 1.0)) / PI;
  float l0 = floor(lod); return mix(amostra(u, v, l0), amostra(u, v, min(l0 + 1.0, 4.0)), lod - l0);
}
float lodDe(float r) { float s = r * r * 1.6;
  return s < 0.07 ? s / 0.07 : s < 0.16 ? 1.0 + (s - 0.07) / 0.09 : s < 0.32 ? 2.0 + (s - 0.16) / 0.16 : min(4.0, 3.0 + (s - 0.32) / 0.33); }
vec2 envBRDF(float r, float NdV) {
  vec4 rr = r * vec4(-1, -0.0275, -0.572, 0.022) + vec4(1, 0.0425, 1.04, -0.04);
  float a = min(rr.x * rr.x, exp2(-9.28 * NdV)) * rr.x + rr.y; return vec2(-1.04, 1.04) * a + rr.zw;
}
float ggx(float NdH, float a) { float a2 = a * a, d = NdH * NdH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
void luzes(vec3 P, vec3 N, vec3 V, float rough, out vec3 dif, out vec3 esp) {
  dif = vec3(0); esp = vec3(0);
  float a = max(rough * rough, 0.002), NdV = max(dot(N, V), 1e-3);
  for (int i = 0; i < 4; i++) {
    vec3 L = uLuzP[i] - P; float d2 = dot(L, L), d = sqrt(d2); L /= d;
    float cosL = max(dot(normalize(uLuzP[i]), L), 0.0);
    vec3 E = uLuzC[i] / (4.0 * PI * d2) * cosL;
    float NdL = max(dot(N, L), 0.0);
    dif += E * (NdL * 0.85 + 0.15 * max(dot(N, L) * 0.5 + 0.5, 0.0) * 0.5) / PI;   // um pouco de luz "envolvente" (tecido)
    float a2 = clamp(a + uLuzR[i] / (2.0 * d), 0.0, 1.0);
    vec3 H = normalize(L + V);
    float k = a * 0.5, G = NdL / (NdL * (1.0 - k) + k) * NdV / (NdV * (1.0 - k) + k);
    esp += E * NdL * ggx(max(dot(N, H), 0.0), a2) * (a * a) / (a2 * a2) * G / max(4.0 * NdL * NdV, 1e-3);
  }
}
// relevo a partir de uma altura h (em unidades do tênis) usando as derivadas de tela
vec3 relevo(vec3 N, vec3 P, float h) {
  vec3 dpx = dFdx(P), dpy = dFdy(P);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx); float det = dot(dpx, r1);
  vec3 g = (dFdx(h) * r1 + dFdy(h) * r2) * sign(det);
  return normalize(abs(det) * N - g);
}
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + 1.), f.x), f.y); }
vec2 plano(vec3 p, vec3 n) { vec3 a = abs(n); return a.z > max(a.x, a.y) ? p.xy : a.x > a.y ? p.yz : p.xz; }
float chao(float x) { float a = clamp((x - 0.12) / 0.38, 0.0, 1.0), b = clamp((-x - 0.36) / 0.14, 0.0, 1.0); return 0.06 * a * a + 0.02 * b * b; }
void main() {
  if (vMasc < 0.0) discard;                        // furo da abertura, janela de ar e borda dos recortes
  if ((vMat == 9) != (uPassada == 1)) discard;      // a bolsa de ar vai numa segunda passada, transparente
  vec3 V = normalize(uCam - vP), N = normalize(vN);
  bool dentro = !gl_FrontFacing;
  if (dentro) N = -N;
  if (vMat == 9) {                                  // bolsa de ar: plástico transparente, só reflexo e um véu
    float NdV0 = max(dot(N, V), 1e-3), Fv = 0.04 + 0.96 * pow(1.0 - NdV0, 5.0);
    vec3 dv, ev; luzes(vP, N, V, 0.03, dv, ev);
    vec3 cv = (amb(reflect(-V, N), 0.0) + ev) * Fv + vec3(0.85, 0.92, 1.0) * 0.035 * amb(N, 4.0);
    float av = clamp(0.08 + Fv * 0.9, 0.0, 1.0);
    saida = vec4(cv, av); return;
  }
  int mat = dentro && (vMat == 0 || vMat == 4 || vMat == 1) ? 7 : vMat;
  vec3 base = uCor[mat]; float rough = 0.8, metal = 0.0, coat = 0.0, sheen = 0.0;
  float h = 0.0, oc = vAO;
  vec2 q = plano(vO, vON);
  float lim = uDetalhe;
  if (mat == 0 || mat == 4 || mat == 7) {          // tricô: pontos em "V" em fileiras
    vec2 k = q * (mat == 7 ? 300.0 : 210.0);
    float fade = clamp(1.6 - fwidth(k.x) * 1.6, 0.0, 1.0) * lim;
    float c = fract(k.x), r = fract(k.y + abs(c - 0.5) * 1.3);
    float pt = sin(r * PI) * pow(sin(c * PI), 0.6);
    h = pt * 0.0011 * fade;
    base *= mix(1.0, 0.72 + 0.34 * pt, fade) * (0.94 + 0.12 * ruido(k * 0.08));
    rough = 0.88; sheen = 0.35;
  } else if (mat == 1 || mat == 8) {               // recortes: couro sintético com borda e costura
    float borda = smoothstep(0.0, 0.0028, vMasc);
    float linha = smoothstep(0.0009, 0.0002, abs(vMasc - 0.0052)) * step(0.45, fract(dot(vO, vec3(1.0, 0.35, 1.0)) * 330.0));
    float fq = clamp(1.5 - fwidth(q.x * 600.0) * 1.5, 0.0, 1.0);
    h = (ruido(q * 600.0) * 0.00005 * fq + borda * 0.0006 - linha * 0.0003) * lim;
    base *= mix(0.55, 1.0, borda);
    base = mix(base, uCor[5] * 0.9, linha * 0.85 * lim);
    rough = mat == 8 ? 0.45 : 0.82; coat = mat == 8 ? 0.3 : 0.0; sheen = mat == 8 ? 0.0 : 0.45;   // camurça fosca; realce em couro
  } else if (mat == 2) {                           // espuma da entressola, com dois sulcos esculpidos
    float zr = vO.z - chao(vO.x);
    float s1 = exp(-pow((zr - 0.040) / 0.0035, 2.0)), s2 = exp(-pow((zr - 0.058) / 0.0028, 2.0)) * smoothstep(0.1, -0.2, vO.x);
    float lateral = 1.0 - abs(vON.z);
    h = (-(s1 + s2 * 0.8) * 0.0016 * lateral + ruido(q * 1400.0) * 0.00008) * lim;
    oc *= 1.0 - (s1 + s2) * 0.22 * lateral;
    rough = 0.72; sheen = 0.15;
    float aro = smoothstep(0.009, 0.006, vMasc) * lateral;       // moldura colorida em volta da janela de ar
    base = mix(base, uCor[8], aro); rough = mix(rough, 0.45, aro);
  } else if (mat == 3) {                           // borracha: gomos em losango embaixo
    float emb = smoothstep(-0.3, -0.7, vON.z);
    vec2 k = vec2(vO.x * 52.0 + vO.y * 40.0, vO.x * 52.0 - vO.y * 40.0);
    float g = min(abs(fract(k.x) - 0.5), abs(fract(k.y) - 0.5));
    float sulco = smoothstep(0.08, 0.02, g) * emb;
    h = (-sulco * 0.0018 + ruido(q * 1800.0) * 0.00006) * lim;
    base *= 1.0 - sulco * 0.45; oc *= 1.0 - sulco * 0.3;
    rough = 0.62;
  } else if (mat == 5) {                           // cadarço: trama fina
    h = sin(dot(vO, vec3(900.0, 300.0, 900.0))) * 0.00012 * lim; rough = 0.8; sheen = 0.3;
  } else if (mat == 6) { metal = 1.0; rough = 0.22; }
  if (h != 0.0) N = relevo(N, vP, h);
  if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));
  float NdV = max(dot(N, V), 1e-3);
  vec3 R = reflect(-V, N);
  vec3 F0 = mix(vec3(0.04), base, metal);
  vec2 ab = envBRDF(rough, NdV); vec3 Fe = F0 * ab.x + ab.y;
  vec3 dif, esp; luzes(vP, N, V, rough, dif, esp);
  float ocE = mix(1.0, oc, 0.85), ocD = oc * oc;
  vec3 c = (amb(R, lodDe(rough)) * ocE + esp * mix(1.0, oc, 0.5)) * Fe;
  vec3 albedo = base * (1.0 - metal);
  c += albedo * (amb(N, 4.0) * ocD + dif * mix(1.0, oc, 0.6)) * (1.0 - Fe);
  if (sheen > 0.0) c += base * sheen * pow(1.0 - NdV, 4.0) * amb(N, 3.0) * oc * 0.8;      // brilho de tecido na borda
  if (coat > 0.0) {
    vec2 cb = envBRDF(0.08, NdV); float Fc = (0.04 * cb.x + cb.y) * coat;
    vec3 dc, ec; luzes(vP, N, V, 0.08, dc, ec);
    c = c * (1.0 - Fc) + (amb(R, 0.6) * ocE + ec) * Fc;
  }
  if (dentro && vMat != 2) c *= 0.55;
  saida = vec4(c, 1.0);
}`;

// ---------- WebGL ----------
let gl = null;
try { gl = tela.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: gravando, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
let falhou = !gl;
const hdr = !falhou && !!gl.getExtension('EXT_color_buffer_float');
const leve = !falhou && !gravando && (() => { const i = gl.getExtension('WEBGL_debug_renderer_info');
  const r = i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r || ''); })();
let pFundo, pCamada, pTenis, vao, nIdx = 0, texAmb = null, pronto = false, ANC = {};
function programa(vs, fs) {
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nome] = gl.getUniformLocation(p, nome); }
  return { p, u };
}
if (!falhou) try {
  pFundo = programa(VS_TELA, FS_FUNDO);
  pCamada = programa(VS_TELA, hdr ? FS_CAMADA : FS_CAMADA.replace('cor = c.a > 1e-4 ? vec4(agx(c.rgb / c.a) * c.a, c.a) : vec4(0);', 'cor = c;'));
  pTenis = programa(VS_TENIS, hdr ? FS_TENIS : FS_TENIS.replace('out vec4 saida;', 'out vec4 saida;' + GLSL_AGX).replace('saida = vec4(c, 1.0);', 'saida = vec4(agx(c), 1.0);').replace('saida = vec4(cv, av);', 'saida = vec4(agx(cv) * av, av);'));
} catch (e) { console.error(e); falhou = true; }

function sobeMalha(buf, info) {
  const nv = info.vertices, nt = info.triangulos;
  vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, nv * 16), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 6);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.UNSIGNED_BYTE, true, 16, 9);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.BYTE, false, 16, 10);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.UNSIGNED_BYTE, false, 16, 11);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(buf, nv * 16, nt * 3), gl.STATIC_DRAW);
  nIdx = nt * 3; gl.bindVertexArray(null);
  ANC = info.ancoras;
}
function sobeAmbiente(img) {
  texAmb = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texAmb);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// ---------- Alvo da cena: HDR do tamanho da tela, com 4x MSAA ----------
let alvo = null, qualidade = 0;
const ESCALA = [1, .72, .5];
function montaAlvo(W, H) {
  if (alvo && alvo.W === W && alvo.H === H && alvo.q === qualidade) return;
  if (alvo) { gl.deleteFramebuffer(alvo.ms); gl.deleteRenderbuffer(alvo.c); gl.deleteRenderbuffer(alvo.d); gl.deleteFramebuffer(alvo.f); gl.deleteTexture(alvo.t); }
  const amostras = leve || qualidade > 1 ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), FMT = hdr ? gl.RGBA16F : gl.RGBA8;
  const ms = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, amostras, FMT, W, H);
  gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, amostras, gl.DEPTH_COMPONENT24, W, H);
  gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, W, H);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  alvo = { W, H, ms, c, d, f, t, q: qualidade };
}
function ajustaTamanho() {
  const dpr = Math.min(devicePixelRatio || 1, gravando ? 2 : leve ? .5 : 1.75) * (gravando ? 1 : ESCALA[qualidade]);
  tela.width = Math.round(innerWidth * dpr); tela.height = Math.round(innerHeight * dpr);
  if (!falhou) montaAlvo(tela.width, tela.height);
}

// ---------- Matrizes ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pont = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mul4 = (A, B) => { const M = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let x = 0; for (let k = 0; k < 4; k++) x += A[k * 4 + r] * B[c * 4 + k]; M[c * 4 + r] = x; } return M; };
const TG = 0.21;   // tan(meio ângulo vertical): lente de ~85 mm
function camera(Hq, asp, sx, sy) {
  const D = Hq / TG, eye = [0, -D, D * 0.17], f = norm(sub([0, 0, 0], eye)), s = norm(cruz(f, [0, 0, 1])), u = cruz(s, f);
  const V = new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -pont(s, eye), -pont(u, eye), pont(f, eye), 1]);
  const n = 0.05, l = 40;
  const P = new Float32Array([1 / (TG * asp), 0, 0, 0, 0, 1 / TG, 0, 0, -sx, -sy, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]);
  return { VP: mul4(P, V), eye };
}
function modelo(yaw, tilt, roll, alt) {   // M = T(0,0,alt) · Rz(yaw) · Ry(-tilt) · Rx(roll) · T(centro)
  const cz = Math.cos(yaw), sz = Math.sin(yaw), cy = Math.cos(-tilt), sy = Math.sin(-tilt), cx = Math.cos(roll), sx = Math.sin(roll);
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const m3 = (A, B) => A.map((r, i) => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const R = m3(m3(Rz, Ry), Rx), c = [0, 0, -0.19];
  const t = [0, 1, 2].map(i => R[i][0] * c[0] + R[i][1] * c[1] + R[i][2] * c[2] + (i === 2 ? alt : 0));
  return { M: new Float32Array([R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1]),
    R3: new Float32Array([R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]), R, t };
}
const projeta = (VP, p) => { const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [x / w, y / w]; };
const aplica = (mo, p) => [0, 1, 2].map(i => mo.R[i][0] * p[0] + mo.R[i][1] * p[1] + mo.R[i][2] * p[2] + mo.t[i]);

const LUZES = [
  { p: [-3.2, -3.4, 3.6], w: 900, r: 1.5 }, { p: [1.5, -2.6, 3.2], w: 260, r: 1.0 },
  { p: [3.4, 2.8, 1.2], w: 1600, r: 0.8 }, { p: [-3.6, 2.4, -1.6], w: 1300, r: 0.8 }];
const luzP = new Float32Array(LUZES.flatMap(l => l.p)), luzR = new Float32Array(LUZES.map(l => l.r)), luzC = new Float32Array(12);
// deslocamento de cada peça no modo desmontado (em unidades do tênis)
const EXP = new Float32Array([0, 0, -0.30, 0, 0, -0.15, 0, 0, 0.04, 0, 0, 0.04, -0.05, 0, 0.34, 0, 0, 0.21]);
const ROTULOS = ['Solado de borracha', 'Entressola de espuma', 'Cabedal em tricô', 'Recortes com costura', 'Língua acolchoada', 'Cadarço e ilhoses'];

// ---------- Cores ----------
let PALETAS = [], escolhida = 0, corAtual = null;
const CHAVES = ['cabedal', 'recorte', 'entressola', 'borracha', 'lingua', 'cadarco', 'ilhos', 'forro', 'gola'];
const paletaLin = i => CHAVES.map(k => linear(hex(PALETAS[i][k])));

// ---------- Rolagem, mouse e textos ----------
let alvoRol = 0, rol = 0, vel = 0, mx = 0, my = 0, sx = 0, sy = 0, cx = innerWidth / 2, cy = innerHeight / 2, ccx = cx, ccy = cy, temMouse = false;
const cursor = document.getElementById('cursor'), contador = document.getElementById('contador'), nomeCor = document.getElementById('nome-cor');
const rotulos = [...document.querySelectorAll('.peca')];
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visivel')), { threshold: .25 });
document.querySelectorAll('.aparece').forEach(el => io.observe(el));
addEventListener('scroll', () => { alvoRol = scrollY / innerHeight; }, { passive: true });
addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; temMouse = true; cx = e.clientX; cy = e.clientY; mx = cx / innerWidth - .5; my = cy / innerHeight - .5; }, { passive: true });
document.querySelectorAll('[data-cor]').forEach(b => b.addEventListener('click', () => {
  escolhida = +b.dataset.cor; document.querySelectorAll('[data-cor]').forEach(o => o.classList.toggle('ativo', o === b));
}));
const cache = {};
function poeVar(nome, valor) { if (cache[nome] !== valor) { cache[nome] = valor; document.documentElement.style.setProperty(nome, valor); } }
const css = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');

let agora = 0, ultimo = performance.now(), giroFinal = 0;
function quadro(dt) {
  if (!gravando) { const w = 7, x0 = rol - alvoRol, e = Math.exp(-w * dt), q = (vel + w * x0) * dt; rol = alvoRol + (x0 + q) * e; vel = (vel - w * q) * e; }
  sx += (mx - sx) * (1 - Math.exp(-dt * 3)); sy += (my - sy) * (1 - Math.exp(-dt * 3));
  ccx += (cx - ccx) * (1 - Math.exp(-dt * 18)); ccy += (cy - ccy) * (1 - Math.exp(-dt * 18));
  const n = ETAPAS.length - 1, p = Math.max(0, Math.min(n, rol));
  const i0 = Math.min(n - 1, Math.floor(p)), f = p - i0, e = ease(f), fs = f * f * (3 - 2 * f);
  const A = ETAPAS[i0], B = ETAPAS[i0 + 1];
  // cores do fundo e da página (a última etapa segue a paleta escolhida)
  const fd = (E, k) => E.cor < 0 ? FUNDO_COR[escolhida][k] : E[k];
  const fundo = misturaHsl(hex(fd(A, 'fundo')), hex(fd(B, 'fundo')), fs), fundo2 = misturaHsl(hex(fd(A, 'fundo2')), hex(fd(B, 'fundo2')), fs), luz = misturaHsl(hex(fd(A, 'luz')), hex(fd(B, 'luz')), fs);
  const escuro = p > 1.5 && p < 2.5 || (p > 3.5 && escolhida === 2);
  poeVar('--fundo', css(fundo)); poeVar('--tinta', escuro ? '#f2f5ea' : (fs < .5 ? A : B).tinta);
  poeVar('--acento', p > 3.5 ? ['#d93a1f', '#0e8f80', '#c6f73a', '#8a5226'][escolhida] : (fs < .5 ? A : B).acento);
  const etapa = Math.round(p);
  const corEtapa = E => E.cor < 0 ? escolhida : E.cor;
  if (cache.etapa !== etapa || cache.esc !== escolhida) { cache.etapa = etapa; cache.esc = escolhida;
    contador.innerHTML = `<b>0${etapa + 1}</b> / 05`; if (PALETAS.length) nomeCor.textContent = 'Cor: ' + PALETAS[corEtapa(ETAPAS[etapa])].nome; }
  // paleta do tênis: mistura das duas etapas, suavizada no tempo (troca de cor pelo botão também desliza)
  if (PALETAS.length) {
    const ca = paletaLin(corEtapa(A)), cb = paletaLin(corEtapa(B));
    const alvoC = ca.map((c, i) => c.map((v, j) => lerp(v, cb[i][j], fs)));
    if (!corAtual || (gravando && agora === 0)) corAtual = alvoC.map(c => c.slice());
    const k = 1 - Math.exp(-dt * 9);
    corAtual.forEach((c, i) => c.forEach((v, j) => { c[j] = v + (alvoC[i][j] - v) * k; }));
  }
  const m = mobile(), W = innerWidth, H = innerHeight, asp = W / H;
  const la = m ? MOB[i0] : [A.x, A.y, A.H], lb = m ? MOB[i0 + 1] : [B.x, B.y, B.H];
  const px = lerp(la[0], lb[0], e), py = lerp(la[1], lb[1], e) + (modoVideo ? .03 : 0), Hq = lerp(la[2], lb[2], e) * (m ? 1.25 : 1) * (modoVideo ? .68 : 1);
  const pulso = Math.sin(Math.PI * e);
  if (p > 3) giroFinal += dt * 0.35 * Math.min(1, (p - 3) * 2); else giroFinal *= Math.exp(-dt * 2);
  const yaw = lerp(A.yaw, B.yaw, e) + (i0 === 0 ? -2 * Math.PI * e : 0) + sx * 0.45 + giroFinal + 0.06 * Math.sin(agora / 2400);
  const tilt = lerp(A.tilt, B.tilt, e) + sy * 0.12 + 0.025 * Math.sin(agora / 1700) + 0.12 * pulso;
  const roll = lerp(A.roll, B.roll, e);
  const E = lerp(A.E, B.E, e);
  const flutua = 0.012 * Math.sin(agora / 1300) + 0.05 * pulso + 0.04 * E;
  const cam = camera(Hq, asp, px * 2, -py * 2), mo = modelo(yaw, tilt, roll, flutua);
  // sombra no chão: o ponto do chão embaixo do tênis
  const chao = projeta(cam.VP, [0, 0, -0.19 - 0.02]);
  const largura = Math.abs(projeta(cam.VP, [0.5, 0, -0.21])[0] - projeta(cam.VP, [-0.5, 0, -0.21])[0]) * asp * 0.5;
  const centroTela = projeta(cam.VP, aplica(mo, [0, 0, 0.17]));

  if (falhou) {
    document.body.style.background = css(fundo);
    return;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, tela.width, tela.height);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.useProgram(pFundo.p); const U = pFundo.u;
  gl.uniform3fv(U.uFundo, fundo); gl.uniform3fv(U.uFundo2, fundo2); gl.uniform3fv(U.uLuz, luz);
  gl.uniform1f(U.uTempo, agora / 1000); gl.uniform1f(U.uAsp, asp);
  gl.uniform2f(U.uCentro, centroTela[0] * .5, centroTela[1] * .5); gl.uniform2f(U.uMouse, sx, sy);
  gl.uniform1f(U.uRaio, .55 * .5 / Hq * .5 + .15); gl.uniform1f(U.uSimples, leve || qualidade > 1 ? 1 : 0);
  gl.uniform4f(U.uSombra, chao[0] * .5, chao[1] * .5 - .01, Math.max(.05, largura * .55), Math.max(.02, largura * .09));
  gl.uniform1f(U.uSombraF, (1 - E * .75) * (1 - flutua * 4) * (escuro ? 1.3 : 1));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!pronto) return;

  gl.bindFramebuffer(gl.FRAMEBUFFER, alvo.ms); gl.viewport(0, 0, alvo.W, alvo.H);
  gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
  const T = pTenis.u; gl.useProgram(pTenis.p);
  gl.uniformMatrix4fv(T.uVP, false, cam.VP); gl.uniformMatrix4fv(T.uM, false, mo.M); gl.uniformMatrix3fv(T.uR, false, mo.R3);
  gl.uniform1f(T.uE, E); gl.uniform3fv(T.uExp, EXP); gl.uniform3fv(T.uCam, cam.eye);
  gl.uniform3fv(T.uCor, new Float32Array(corAtual.flat())); gl.uniform1f(T.uDetalhe, leve ? 0 : 1);
  LUZES.forEach((l, i) => { luzC[i * 3] = luzC[i * 3 + 1] = luzC[i * 3 + 2] = l.w; });
  gl.uniform3fv(T.uLuzP, luzP); gl.uniform3fv(T.uLuzC, luzC); gl.uniform1fv(T.uLuzR, luzR);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texAmb); gl.uniform1i(T.uAmb, 0);
  gl.bindVertexArray(vao);
  gl.uniform1i(T.uPassada, 0); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.uniform1i(T.uPassada, 1); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0);
  gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, alvo.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, alvo.f);
  gl.blitFramebuffer(0, 0, alvo.W, alvo.H, 0, 0, alvo.W, alvo.H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, tela.width, tela.height);
  gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(pCamada.p); gl.bindTexture(gl.TEXTURE_2D, alvo.t); gl.uniform1i(pCamada.u.uCena, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
  // etiquetas das peças no modo desmontado
  const vis = Math.max(0, (E - .6) / .4);
  rotulos.forEach((el, i) => {
    if (vis <= 0) { if (el.style.opacity !== '0') el.style.opacity = '0'; return; }
    const a = ANC[i]; const o = [EXP[i * 3] * E, EXP[i * 3 + 1] * E, EXP[i * 3 + 2] * E];
    const s = projeta(cam.VP, aplica(mo, [a[0] + o[0], a[1] + o[1] + (i === 3 ? -0.04 * E : 0), a[2] + o[2] + (i === 3 ? 0.05 * E : 0)]));
    el.style.opacity = vis.toFixed(3);
    el.style.transform = `translate(${((s[0] + 1) / 2 * W).toFixed(1)}px, ${((1 - s[1]) / 2 * H).toFixed(1)}px)`;
  });
  if (!m) cursor.style.transform = `translate(${ccx}px, ${ccy}px)`;
}
let amostrasDt = [];
function laco(ts) {
  const dtReal = (ts - ultimo) / 1000, dt = Math.min(.05, dtReal); ultimo = ts; agora = ts;
  if (pronto && !gravando && !falhou && document.visibilityState === 'visible' && dtReal < .5) {
    amostrasDt.push(dtReal);
    if (amostrasDt.length >= 40) {
      const med = amostrasDt.sort((a, b) => a - b)[amostrasDt.length >> 1]; amostrasDt = [];
      if (med > .045 && qualidade === 2) semWebGL();
      else if (med > .022 && qualidade < 2) { qualidade = med > .045 ? 2 : qualidade + 1; ajustaTamanho(); }
    }
  }
  if (!gravando) quadro(dt);
  requestAnimationFrame(laco);
}
function semWebGL() { falhou = true; document.getElementById('reserva').style.display = 'block'; tela.style.display = 'none'; aviso.classList.add('fim'); if (!rodando) { rodando = true; requestAnimationFrame(laco); } }
let rodando = false;
fetch('cores.json').then(r => r.json()).then(c => { PALETAS = c; if (falhou) semWebGL(); });
if (!falhou) {
  addEventListener('resize', ajustaTamanho); ajustaTamanho();
  let feitos = 0; const marca = () => { barra.style.width = (++feitos * 60) + 'px'; };
  Promise.all([
    fetch('tenis.json').then(r => r.json()),
    fetch('tenis.bin').then(r => r.arrayBuffer()).then(b => { marca(); return b; }),
    new Promise((ok, erro) => { const i = new Image(); i.onload = () => { marca(); ok(i); }; i.onerror = erro; i.src = 'ambiente.png'; }),
    fetch('cores.json').then(r => r.json()),
  ]).then(([info, buf, img, cores]) => {
    PALETAS = cores; sobeMalha(buf, info); sobeAmbiente(img);
    pronto = true; aviso.classList.add('fim');
  }).catch(e => { console.error(e); semWebGL(); });
  rodando = true; requestAnimationFrame(laco);
}
window.__quadrosProntos = () => falhou || pronto;
window.__desenharEm = (posRolagem, tempoMs, cursorX, cursorY) => {
  const dt = Math.max(1 / 60, (tempoMs - agora) / 1000); agora = tempoMs;
  scrollTo(0, posRolagem * innerHeight); alvoRol = rol = posRolagem; vel = 0;
  if (cursorX !== undefined) { temMouse = true; cx = cursorX; cy = cursorY; mx = cx / innerWidth - .5; my = cy / innerHeight - .5; }
  if (!falhou) quadro(dt);
};
})();
