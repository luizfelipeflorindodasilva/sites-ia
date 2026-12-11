// Passo Ar 01 em tempo real (WebGL2): um tênis escaneado por fotogrametria (malha e fotos reais), sem logos.
// A rolagem gira, aproxima, mostra a malha crua do escaneamento e troca as cores tingindo a foto no shader.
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
  { yaw: -0.62, tilt: 0.16, roll: 0.0, H: 0.70, x: 0.22, y: 0.0, E: 0, cor: 0, fundo: '#ece8da', fundo2: '#cfcaa6', luz: '#b9b45a', tinta: '#1b1d10', acento: '#6b7a1f' },
  { yaw: 0.0, tilt: 0.02, roll: 0.0, H: 0.66, x: -0.21, y: 0.02, E: 0, cor: 1, fundo: '#dbe4ee', fundo2: '#a9bfd8', luz: '#3a78d0', tinta: '#0a1a2e', acento: '#1f4fa0' },
  { yaw: -0.42, tilt: 0.10, roll: 0.0, H: 0.86, x: 0.16, y: 0.02, E: 1, cor: 2, fundo: '#101112', fundo2: '#23262a', luz: '#c6f73a', tinta: '#f2f5ea', acento: '#c6f73a' },
  { yaw: -0.95, tilt: 0.12, roll: 0.04, H: 0.46, x: 0.24, y: 0.02, E: 0, cor: 3, fundo: '#efe3d0', fundo2: '#d9bf98', luz: '#ff9a3a', tinta: '#2a1a0c', acento: '#8a5226' },
  { yaw: -0.45, tilt: 0.14, roll: 0.0, H: 0.80, x: 0.0, y: -0.25, E: 0, cor: -1, fundo: '#efebe6', fundo2: '#dcd3c8', luz: '#b9b45a', tinta: '#16120f', acento: '#6b7a1f' },
];
const MOB = [[0, -.20, 1.1], [0, -.20, 1.1], [0, -.14, 1.55], [0, -.20, .78], [0, -.24, 1.1]];   // x, y, H no celular
const FUNDO_COR = [   // fundo da última etapa conforme a paleta escolhida
  { fundo: '#ece8da', fundo2: '#cfcaa6', luz: '#b9b45a' }, { fundo: '#dbe4ee', fundo2: '#a9bfd8', luz: '#3a78d0' },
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
layout(location = 0) in vec3 aPos; layout(location = 1) in vec3 aNor; layout(location = 2) in vec2 aUV;
uniform mat4 uVP, uM; uniform mat3 uR;
out vec3 vP, vN, vO; out vec2 vUv, vUvB;
void main() {
  vec3 p = aPos / 30000.0;
  vec4 w = uM * vec4(p, 1.0);
  vO = p; vP = w.xyz; vN = uR * aNor; vUvB = aUV; vUv = vec2(aUV.x, 1.0 - aUV.y);
  gl_Position = uVP * w;
}`;
const FS_TENIS = `#version 300 es
precision highp float;
in vec3 vP, vN, vO; in vec2 vUv, vUvB;
uniform mat4 uLVP; uniform mat3 uR; uniform highp sampler2DShadow uSomb; uniform float uTemSomb;
uniform vec3 uCam, uTinta, uSola, uBalanco; uniform float uForca, uForcaSola, uBarro;
uniform vec3 uLuzP[4], uLuzC[4]; uniform float uLuzR[4];
uniform sampler2D uAmb, uCorT, uNorT, uAoT; uniform float uDetalhe;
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
float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ruido3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + 1.0), f.x), f.y), f.z); }
vec3 gradR(vec3 x) { const float e = 0.35; float c = ruido3(x);
  return vec3(ruido3(x + vec3(e,0,0)) - c, ruido3(x + vec3(0,e,0)) - c, ruido3(x + vec3(0,0,e)) - c) / e; }
float visivel(vec3 P, vec3 N) {   // sombra da luz principal: PCF 5x5 com deslocamento pela normal
  if (uTemSomb < 0.5) return 1.0;
  vec4 q = uLVP * vec4(P + N * 0.009, 1.0); vec3 c = q.xyz / q.w * 0.5 + 0.5;
  if (any(lessThan(c.xy, vec2(0.0))) || any(greaterThan(c.xy, vec2(1.0)))) return 1.0;
  float s = 0.0, t = 1.0 / 2048.0;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) s += texture(uSomb, vec3(c.xy + vec2(x, y) * t * 1.6, c.z - 0.004));
  return s / 25.0;
}
float ggx(float NdH, float a) { float a2 = a * a, d = NdH * NdH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
void luzes(vec3 P, vec3 N, vec3 V, float rough, float vis0, out vec3 dif, out vec3 esp) {
  dif = vec3(0); esp = vec3(0);
  float a = max(rough * rough, 0.002), NdV = max(dot(N, V), 1e-3);
  for (int i = 0; i < 4; i++) {
    vec3 L = uLuzP[i] - P; float d2 = dot(L, L), d = sqrt(d2); L /= d;
    float cosL = max(dot(normalize(uLuzP[i]), L), 0.0);
    vec3 E = uLuzC[i] / (4.0 * PI * d2) * cosL * (i == 0 ? vis0 : 1.0);
    float NdL = max(dot(N, L), 0.0);
    dif += E * (NdL * 0.85 + 0.15 * max(dot(N, L) * 0.5 + 0.5, 0.0) * 0.5) / PI;
    float a2 = clamp(a + uLuzR[i] / (2.0 * d), 0.0, 1.0);
    vec3 H = normalize(L + V);
    float k = a * 0.5, G = NdL / (NdL * (1.0 - k) + k) * NdV / (NdV * (1.0 - k) + k);
    esp += E * NdL * ggx(max(dot(N, H), 0.0), a2) * (a * a) / (a2 * a2) * G / max(4.0 * NdL * NdV, 1e-3);
  }
}
void main() {
  vec3 V = normalize(uCam - vP), N0 = normalize(vN);
  bool dentro = !gl_FrontFacing;
  if (dentro) N0 = -N0;
  // mapa de normais do escaneamento (espaço tangente, sem tangentes: quadro pelas derivadas)
  vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 du1 = dFdx(vUvB), du2 = dFdy(vUvB);
  vec3 p2 = cross(dp2, N0), p1 = cross(N0, dp1);
  vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
  float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  vec3 tn = texture(uNorT, vUv).xyz * 2.0 - 1.0; tn.xy *= uDetalhe * mix(1.0, 1.6, uBarro);
  vec3 N = normalize(mat3(T * im, B * im, N0) * tn);
  { vec3 o1 = vO * 900.0, o2 = vO * 260.0;
    float f1 = 1.0 - smoothstep(0.25, 0.7, length(fwidth(o1))), f2 = 1.0 - smoothstep(0.25, 0.7, length(fwidth(o2)));
    vec3 g = mat3(uR) * (gradR(o1) * 0.16 * f1 + gradR(o2) * 0.1 * f2);
    N = normalize(N - (g - N * dot(g, N)) * (dentro ? 0.0 : 1.0)); }
  if (dot(N, V) < 0.02) N = normalize(N + V * (0.02 - dot(N, V)));
  // cor da foto, com o tom azulado da luz do escaneamento corrigido
  vec3 t = texture(uCorT, vUv).rgb * uBalanco;
  float l = dot(t, vec3(0.2126, 0.7152, 0.0722)), mx = max(t.r, max(t.g, t.b)), sat = (mx - min(t.r, min(t.g, t.b))) / max(mx, 1e-4);
  float branco = smoothstep(0.16, 0.34, l) * (1.0 - smoothstep(0.18, 0.4, sat));      // entressola branca
  float plastico = smoothstep(0.08, 0.2, t.b - t.r) * (1.0 - smoothstep(0.06, 0.16, l)); // bolha de ar
  vec3 base = mix(t, uTinta * pow(l / 0.045, 1.22), uForca * (1.0 - branco) * (1.0 - plastico));
  base = mix(base, uSola * l / 0.55, uForcaSola * branco);
  base = clamp(base, 0.0, 0.95);
  float rough = mix(0.84, 0.6, branco); rough = mix(rough, 0.18, plastico);
  float oc = mix(texture(uAoT, vUv).r, 1.0, 0.25);
  base = mix(base, vec3(0.5, 0.5, 0.52), uBarro); rough = mix(rough, 0.55, uBarro);
  float NdV = max(dot(N, V), 1e-3);
  vec3 R = reflect(-V, N);
  vec2 ab = envBRDF(rough, NdV); vec3 Fe = vec3(0.04) * ab.x + ab.y;
  float vis0 = visivel(vP, normalize(vN));
  vec3 dif, esp; luzes(vP, N, V, rough, vis0, dif, esp);
  float ocE = mix(1.0, oc, 0.85), ocD = oc * oc;
  vec3 c = (amb(R, lodDe(rough)) * ocE + esp * mix(1.0, oc, 0.5)) * Fe;
  float ceu = 0.62 + 0.38 * smoothstep(-0.6, 0.9, N.z);   // estúdio: luz vem de cima, o chão devolve pouco
  c += base * (amb(N, 4.0) * ocD * 0.72 * ceu + dif * mix(1.0, oc, 0.6)) * (1.0 - Fe);
  c += base * 0.35 * (1.0 - branco) * pow(1.0 - NdV, 4.0) * amb(N, 3.0) * oc * 0.8;   // brilho aveludado da camurça na borda
  if (dentro) c *= 0.5;
  saida = vec4(c, 1.0);
}`;

const FS_PROF = `#version 300 es
precision highp float; out vec4 c; void main() { c = vec4(1); }`;
const VS_CHAO = `#version 300 es
uniform mat4 uVP; uniform vec3 uC; uniform vec2 uRot; uniform float uZ; out vec2 vUv;
void main() { vec2 q = vec2((gl_VertexID & 1) == 0 ? -0.8 : 0.8, gl_VertexID < 2 ? -0.4 : 0.4);
  vUv = vec2(q.x / 1.6 + 0.5, 0.5 - q.y / 0.8);
  vec2 r = vec2(q.x * uRot.x - q.y * uRot.y, q.x * uRot.y + q.y * uRot.x);
  gl_Position = uVP * vec4(uC.xy + r, uZ, 1.0); }`;
const FS_CHAO = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uS; uniform float uForca, uBorra; out vec4 cor;
void main() { float a = textureLod(uS, vUv, uBorra).r; a = pow(a, 1.6) * uForca; cor = vec4(0.0, 0.0, 0.0, a); }`;

// ---------- WebGL ----------
let gl = null;
try { gl = tela.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: gravando, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
let falhou = !gl;
const hdr = !falhou && !!gl.getExtension('EXT_color_buffer_float');
const leve = !falhou && !gravando && (() => { const i = gl.getExtension('WEBGL_debug_renderer_info');
  const r = i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r || ''); })();
let pProf, pChao, texChao = null, somb = null, pFundo, pCamada, pTenis, vao, nIdx = 0, texAmb = null, texCor = null, texNor = null, texAo = null, pronto = false, ALT = 0.5;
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
  pTenis = programa(VS_TENIS, hdr ? FS_TENIS : FS_TENIS.replace('out vec4 saida;', 'out vec4 saida;' + GLSL_AGX).replace('saida = vec4(c, 1.0);', 'saida = vec4(agx(c), 1.0);'));
  pProf = programa(VS_TENIS, FS_PROF); pChao = programa(VS_CHAO, FS_CHAO);
} catch (e) { console.error(e); falhou = true; }
function montaSombra() {   // mapa de profundidade da luz principal
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  somb = { t, f };
}
function vistaLuz(p) {   // câmera ortográfica da luz principal olhando o tênis
  const f = norm(sub([0, 0, 0], p)), s = norm(cruz(f, [0, 0, 1])), u = cruz(s, f), r = 0.85, d = Math.hypot(...p);
  const V = new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -pont(s, p), -pont(u, p), pont(f, p), 1]);
  const n = d - 0.9, l = d + 0.9;
  const P = new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (l - n), 0, 0, 0, -(l + n) / (l - n), 1]);
  return mul4(P, V);
}

function sobeMalha(buf, info) {
  const nv = info.vertices; nIdx = info.indices; ALT = info.max[2];
  vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(buf, 0, nv * 16), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.SHORT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 6);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, 16, 10);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(buf, nv * 16, nIdx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
}
function sobeTextura(img, srgb) {   // fotos do escaneamento, com mipmaps e filtro anisotrópico
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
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
  const R = m3(m3(Rz, Ry), Rx), c = [0, 0, -ALT / 2];
  const t = [0, 1, 2].map(i => R[i][0] * c[0] + R[i][1] * c[1] + R[i][2] * c[2] + (i === 2 ? alt : 0));
  return { M: new Float32Array([R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1]),
    R3: new Float32Array([R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]), R, t };
}
const projeta = (VP, p) => { const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [x / w, y / w]; };
const aplica = (mo, p) => [0, 1, 2].map(i => mo.R[i][0] * p[0] + mo.R[i][1] * p[1] + mo.R[i][2] * p[2] + mo.t[i]);

const LUZES = [
  { p: [-3.2, -3.4, 3.6], w: 1550, r: 1.3 }, { p: [1.5, -2.6, 3.2], w: 260, r: 1.0 },
  { p: [3.4, 2.8, 1.2], w: 1600, r: 0.8 }, { p: [-3.6, 2.4, -1.6], w: 1300, r: 0.8 }];
const luzP = new Float32Array(LUZES.flatMap(l => l.p)), luzR = new Float32Array(LUZES.map(l => l.r)), luzC = new Float32Array(12);
// pontos das etiquetas na etapa "escaneamento" (coordenadas do tênis: x = bico, y = lado, z = cima)
const ANC = [[-0.31, -0.16, 0.10], [0.05, -0.17, 0.20], [0.30, -0.14, 0.09], [-0.12, -0.15, 0.01]];

// ---------- Cores ----------
let PALETAS = [], escolhida = 0, corAtual = null;
const paletaVet = i => { const P = PALETAS[i]; return [...linear(hex(P.tinta)), P.forca, ...linear(hex(P.sola)), P.forcaSola]; };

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
  poeVar('--acento', p > 3.5 ? ['#6b7a1f', '#1f4fa0', '#c6f73a', '#8a5226'][escolhida] : (fs < .5 ? A : B).acento);
  const etapa = Math.round(p);
  const corEtapa = E => E.cor < 0 ? escolhida : E.cor;
  if (cache.etapa !== etapa || cache.esc !== escolhida) { cache.etapa = etapa; cache.esc = escolhida;
    contador.innerHTML = `<b>0${etapa + 1}</b> / 05`; if (PALETAS.length) nomeCor.textContent = 'Cor: ' + PALETAS[corEtapa(ETAPAS[etapa])].nome; }
  // paleta do tênis: mistura das duas etapas, suavizada no tempo (troca de cor pelo botão também desliza)
  if (PALETAS.length) {
    const ca = paletaVet(corEtapa(A)), cb = paletaVet(corEtapa(B));
    const alvoC = ca.map((v, i) => lerp(v, cb[i], fs));
    if (!corAtual || (gravando && agora === 0)) corAtual = alvoC.slice();
    const k = 1 - Math.exp(-dt * 9);
    corAtual.forEach((v, i) => { corAtual[i] = v + (alvoC[i] - v) * k; });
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
  const chao = projeta(cam.VP, [0, 0, -ALT / 2 - 0.02]);
  const largura = Math.abs(projeta(cam.VP, [0.5, 0, -ALT / 2 - 0.02])[0] - projeta(cam.VP, [-0.5, 0, -ALT / 2 - 0.02])[0]) * asp * 0.5;
  const centroTela = projeta(cam.VP, aplica(mo, [0, 0, ALT * 0.42]));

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
  gl.uniform1f(U.uSombraF, texChao ? 0.22 * (1 - E * .75) : (1 - E * .75) * (1 - flutua * 4) * (escuro ? 1.3 : 1));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!pronto) return;

  const usaSomb = !leve && qualidade < 2;
  const LVP = vistaLuz(LUZES[0].p);
  if (usaSomb) {
    if (!somb) montaSombra();
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0);   // não ler e escrever o mesmo mapa
    gl.bindFramebuffer(gl.FRAMEBUFFER, somb.f); gl.viewport(0, 0, 2048, 2048); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
    gl.useProgram(pProf.p); gl.uniformMatrix4fv(pProf.u.uVP, false, LVP); gl.uniformMatrix4fv(pProf.u.uM, false, mo.M); gl.uniformMatrix3fv(pProf.u.uR, false, mo.R3);
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, alvo.ms); gl.viewport(0, 0, alvo.W, alvo.H);
  gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
  // sombra de contato real (gerada no Blender), deitada no chão e girando com o tênis
  if (texChao) {
    const cen = aplica(mo, [0, 0, 0]), solo = Math.max(0, flutua + 0.5 * Math.abs(tilt) * 0.35);
    gl.useProgram(pChao.p); gl.uniformMatrix4fv(pChao.u.uVP, false, cam.VP);
    gl.uniform3f(pChao.u.uC, cen[0], cen[1], 0); gl.uniform2f(pChao.u.uRot, Math.cos(yaw), Math.sin(yaw)); gl.uniform1f(pChao.u.uZ, -ALT / 2 - 0.004);
    gl.uniform1f(pChao.u.uForca, (escuro ? 0.85 : 0.62) * (1 - E * 0.7) * Math.max(0.25, 1 - solo * 5));
    gl.uniform1f(pChao.u.uBorra, Math.min(5, solo * 40));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texChao); gl.uniform1i(pChao.u.uS, 0);
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }
  const T = pTenis.u; gl.useProgram(pTenis.p);
  gl.uniformMatrix4fv(T.uVP, false, cam.VP); gl.uniformMatrix4fv(T.uM, false, mo.M); gl.uniformMatrix3fv(T.uR, false, mo.R3);
  gl.uniform3fv(T.uCam, cam.eye); gl.uniform1f(T.uBarro, E); gl.uniform1f(T.uDetalhe, leve ? 0.6 : 1);
  gl.uniform3f(T.uTinta, corAtual[0], corAtual[1], corAtual[2]); gl.uniform1f(T.uForca, corAtual[3]);
  gl.uniform3f(T.uSola, corAtual[4], corAtual[5], corAtual[6]); gl.uniform1f(T.uForcaSola, corAtual[7]);
  gl.uniform3f(T.uBalanco, 1.12, 1.03, 0.86);
  LUZES.forEach((l, i) => { luzC[i * 3] = luzC[i * 3 + 1] = luzC[i * 3 + 2] = l.w; });
  gl.uniform3fv(T.uLuzP, luzP); gl.uniform3fv(T.uLuzC, luzC); gl.uniform1fv(T.uLuzR, luzR);
  [texAmb, texCor, texNor, texAo].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  gl.uniform1i(T.uAmb, 0); gl.uniform1i(T.uCorT, 1); gl.uniform1i(T.uNorT, 2); gl.uniform1i(T.uAoT, 3);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, somb ? somb.t : null); gl.uniform1i(T.uSomb, 4);
  gl.uniformMatrix4fv(T.uLVP, false, LVP); gl.uniform1f(T.uTemSomb, usaSomb && somb ? 1 : 0); gl.activeTexture(gl.TEXTURE0);
  gl.bindVertexArray(vao);
  gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_INT, 0);
  gl.bindVertexArray(null);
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
    const s = projeta(cam.VP, aplica(mo, ANC[i]));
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
  let feitos = 0; const marca = () => { barra.style.width = (++feitos * 36) + 'px'; };
  Promise.all([
    fetch('tenis.json').then(r => r.json()),
    fetch('tenis.bin').then(r => r.arrayBuffer()).then(b => { marca(); return b; }),
    ...['ambiente.png', 'cor.jpg', 'normal.jpg', 'ao.jpg'].map(src => new Promise((ok, erro) => { const i = new Image(); i.onload = () => { marca(); ok(i); }; i.onerror = erro; i.src = src; })),
    fetch('cores.json').then(r => r.json()),
  ]).then(([info, buf, img, cor, nor, ao, cores]) => {
    PALETAS = cores; sobeMalha(buf, info); sobeAmbiente(img);
    texCor = sobeTextura(cor, true); texNor = sobeTextura(nor, false); texAo = sobeTextura(ao, false);
    const sm = new Image(); sm.onload = () => { texChao = sobeTextura(sm, false); gl.bindTexture(gl.TEXTURE_2D, texChao);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }; sm.src = 'sombra.png';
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
