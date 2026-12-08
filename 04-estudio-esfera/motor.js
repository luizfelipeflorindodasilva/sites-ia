// Lasca em tempo real (WebGL2): a mesma cena do Blender (blender/cena.py), calculada a cada quadro.
// 420 lascas com a física de abertura do Cycles, 5 materiais (laca, vidro, cromo iridescente, ouro, laca de 4 tons),
// núcleo incandescente, 4 luzes de área, o mundo "studio" pré-desfocado (ambiente.png) e a curva de cor AgX Punchy.
// Nada é vídeo: a rolagem move a cena continuamente, sem emendas.
(() => {
const tela = document.getElementById('cena');
const aviso = document.getElementById('carregando'), barra = document.getElementById('barra');
const gravando = /[?&]gravar/.test(location.search);
if (gravando) document.documentElement.classList.add('gravando');
const mobile = () => innerWidth <= 1100;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
if (document.fonts) ['800 60px Syne', '700 20px Syne', '400 16px Inter', '600 16px Inter'].forEach(f => document.fonts.load(f).catch(() => {}));

// ---------- Etapas da página: cores do fundo, da luz e do texto; posição da esfera ----------
const ETAPAS = [
  { fundo: '#f6dcd8', fundo2: '#eeb2a8', luz: '#ff4a2a', forca: .55, tinta: '#1b0d0e', acento: '#d9262d', x: .27, y: -.01, esc: .88, mat: 'Laca vermelha' },
  { fundo: '#d3eee6', fundo2: '#8fd3c4', luz: '#18d6c0', forca: .55, tinta: '#06241e', acento: '#0b8a73', x: -.27, y: 0, esc: .92, mat: 'Vidro fosco' },
  { fundo: '#120c24', fundo2: '#341a78', luz: '#8a52ff', forca: .85, tinta: '#f1ecff', acento: '#a98bff', x: .22, y: 0, esc: 1.08, mat: 'Cromo iridescente' },
  { fundo: '#f5e5c8', fundo2: '#e6bd78', luz: '#ff9418', forca: .6, tinta: '#2a1703', acento: '#bf6400', x: -.27, y: 0, esc: .92, mat: 'Ouro escovado' },
  { fundo: '#100d0d', fundo2: '#3a1810', luz: '#ff6a2a', forca: .8, tinta: '#f6efe8', acento: '#ff6a4a', x: 0, y: .17, esc: .58, mat: 'Laca em 4 tons' },
];
const MOB = [[0, .2, 1], [0, .22, .95], [0, .22, 1.05], [0, .22, .95], [0, .25, .9]];   // x, y, escala no celular
ETAPAS.forEach(e => { e.cFundo = hex(e.fundo); e.cFundo2 = hex(e.fundo2); e.cLuz = hex(e.luz); });

// ---------- Estados da cena 3D (iguais ao cena.py) ----------
// E = abertura, P = inclinação, H = meia-altura do enquadramento, nuc = cor do núcleo, forca/mio = brilho do núcleo e do miolo
const ESTADOS = [
  { E: 0.00, P: 0.10, H: 1.42, nuc: [1.0, 0.16, 0.015], forca: 22.0, mio: 1.5, aro: [1.0, 0.35, 0.30] },
  { E: 0.34, P: -0.16, H: 1.95, nuc: [0.05, 0.85, 1.00], forca: 3.0, mio: 0.5, aro: [0.30, 1.0, 0.85] },
  { E: 1.00, P: 0.22, H: 2.40, nuc: [0.45, 0.10, 1.00], forca: 1.6, mio: 0.12, aro: [0.70, 0.45, 1.0] },
  { E: 0.34, P: -0.10, H: 1.95, nuc: [1.0, 0.40, 0.03], forca: 14.0, mio: 0.2, aro: [1.0, 0.70, 0.35] },
  { E: 0.00, P: 0.10, H: 1.42, nuc: [1.0, 0.42, 0.10], forca: 18.0, mio: 1.4, aro: [0.95, 0.85, 1.0] },
];
const ease = x => { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---------- Cores da página: HSL pelo caminho mais curto ----------
function hsl([r, g, b]) {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function rgb([h, s, l]) {
  const k = n => (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
}
function misturaHsl(a, b, t) {
  const A = hsl(a), B = hsl(b);
  let dh = B[0] - A[0]; if (dh > .5) dh -= 1; if (dh < -.5) dh += 1;
  return rgb([(A[0] + dh * t + 1) % 1, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

// ---------- Shaders ----------
const GLSL_AGX = `
vec3 agxCurva(vec3 x) { vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 v) {
  const mat3 M = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
                      0.0784335999999992, 0.878468636469772, 0.0784336,
                      0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 Mi = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
                       -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
                       -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  v = clamp(log2(max(M * v, 1e-10)), -12.47393, 4.026069);
  v = agxCurva((v + 12.47393) / 16.500001);
  float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = pow(max(v, 0.0), vec3(1.35)); v = l + 1.4 * (v - l);
  return clamp(Mi * v, 0.0, 1.0);
}`;
const VS_TELA = `#version 300 es
uniform vec4 uRet;   // retângulo em NDC: centro xy, meia largura/altura zw (zero = tela cheia)
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; vec2 q = p * 2.0 - 1.0;
  gl_Position = vec4(uRet.z > 0.0 ? uRet.xy + q * uRet.zw : q, 0.0, 1.0); }`;
const FS_FUNDO = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 cor;
uniform vec3 uFundo, uFundo2, uLuz; uniform float uForca, uTempo, uAsp, uSimples; uniform vec2 uCentro, uMouse; uniform float uRaio;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * ruido(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
void main() {
  vec2 p = vec2((vUv.x - .5) * uAsp, vUv.y - .5);
  float t = uTempo * .05;
  float n = .5 + .25 * p.x;
  if (uSimples < .5) { vec2 q = vec2(fbm(p * 1.4 + vec2(t, -t * .7)), fbm(p * 1.4 + vec2(-t * .8, t) + 3.3)); n = fbm(p * 1.1 + q * 1.6 + uMouse * .25); }
  vec3 c = mix(uFundo, uFundo2, smoothstep(.25, .85, n) * .75);
  vec2 d = p - vec2(uCentro.x * uAsp, uCentro.y);
  float r = length(d) / max(uRaio, .05);
  float brilho = exp(-r * r * 1.6) * uForca * (.92 + .08 * sin(uTempo * 1.3));
  c = mix(c, uLuz, clamp(brilho * .55, 0., 1.)) + uLuz * brilho * .18;
  c *= 1. - .22 * dot(p, p);
  c += (h(gl_FragCoord.xy + fract(uTempo) * 91.) - .5) * .022;
  cor = vec4(c, 1);
}`;
// a cena (HDR, alfa pré-multiplicado) passa pela AgX e é pousada sobre o fundo
const FS_CAMADA = `#version 300 es
precision highp float;
uniform sampler2D uCena; in vec2 vUv; out vec4 cor;
${GLSL_AGX}
void main() {
  vec4 c = texture(uCena, vUv);
  cor = c.a > 1e-4 ? vec4(agx(c.rgb / c.a) * c.a, c.a) : vec4(0);
}`;

const VS_LASCA = `#version 300 es
in vec3 aPos, aNor, aCen, aEixo; in vec4 aInfo;   // info: aleatório 1, aleatório 2, ordem, tipo (0 pele, 1 miolo)
in vec4 aBorda;                                  // direção da borda (chanfro) e distância do centro da lasca (0..1)
uniform mat4 uVP; uniform mat3 uG;
uniform vec2 uE; uniform float uU, uPulso, uT, uMouseF; uniform vec2 uMouse;
out vec3 vP, vN, vB; out float vFac, vRaio; flat out vec4 vInfo;
mat3 eixoAng(vec3 a, float t) { float c = cos(t), s = sin(t), k = 1.0 - c;
  return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
float ease(float x) { x = clamp(x, 0.0, 1.0); return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0; }
void pose(float E, float rnd, float rnd2, float fi, out float d, out float a) {
  float s = sin(6.2831853 * uT + fi);
  d = E * (0.48 + 0.38 * rnd) + (0.010 + 0.05 * E) * s;
  a = E * (rnd2 - 0.5) * 1.5 + (0.03 + 0.16 * E) * s;
}
void main() {
  float rnd = aInfo.x, rnd2 = aInfo.y, ordem = aInfo.z, fi = ordem * 6.2831853;
  float da, aa, db, ab;
  pose(uE.x, rnd, rnd2, fi, da, aa); pose(uE.y, rnd, rnd2, fi, db, ab);
  float ui = ease((uU - ordem * 0.28) / 0.72);            // onda de cima para baixo
  float d = mix(da, db, ui) + uPulso * (0.25 + 0.55 * rnd) * 0.75;
  float ang = mix(aa, ab, ui) + uPulso * (rnd2 - 0.5) * 2.4;
  // o cursor levanta as lascas por onde passa
  vec3 cw = uG * aCen; vec4 cc = uVP * vec4(cw, 1.0);
  float m = smoothstep(0.34, 0.0, length(cc.xy / cc.w - uMouse)) * smoothstep(0.1, -0.5, cw.y) * uMouseF;
  d += m * (0.07 + 0.07 * rnd); ang += m * (0.18 + 0.3 * rnd2);
  mat3 R = eixoAng(aEixo, ang);
  vec3 p = uG * (aCen * (0.9575 + d) + R * aPos);
  vP = p; vN = uG * (R * aNor); vB = uG * (R * aBorda.xyz); vRaio = aBorda.w;
  float f = clamp(uU * 1.55 - ordem * 0.55, 0.0, 1.0); vFac = f * f * (3.0 - 2.0 * f);
  vInfo = aInfo;
  gl_Position = uVP * vec4(p, 1.0);
}`;
const FS_LASCA = `#version 300 es
precision highp float;
in vec3 vP, vN, vB; in float vFac, vRaio; flat in vec4 vInfo;
uniform vec3 uCam, uNuc; uniform float uNucF, uMio, uFecha; uniform ivec2 uMat;
uniform vec3 uLuzP[4], uLuzC[4]; uniform float uLuzR[4];
uniform sampler2D uAmb;
out vec4 saida;
const float PI = 3.14159265;
vec3 amostra(float u, float v, float l) {
  vec2 c;
  if (l < 0.5) c = vec2(clamp(u, 0.001, 0.999), clamp(v, 0.002, 0.998) * 0.5);
  else { float k = l - 1.0; c = vec2(mod(k, 2.0) * 0.5, 0.5 + floor(k / 2.0) * 0.25) + vec2(clamp(u, 0.002, 0.998) * 0.5, clamp(v, 0.004, 0.996) * 0.25); }
  vec4 t = textureLod(uAmb, c, 0.0);
  return t.rgb * t.a * 32.0;
}
vec3 amb(vec3 d, float lod) {   // mesma projeção equirretangular do Blender
  float u = fract(0.5 - atan(d.y, -d.x) / (2.0 * PI)), v = acos(clamp(d.z, -1.0, 1.0)) / PI;
  float l0 = floor(lod); return mix(amostra(u, v, l0), amostra(u, v, min(l0 + 1.0, 4.0)), lod - l0);
}
float lodDe(float r) { float s = r * r * 1.6;   // largura do reflexo GGX ~ aspereza²
  return s < 0.07 ? s / 0.07 : s < 0.16 ? 1.0 + (s - 0.07) / 0.09 : s < 0.32 ? 2.0 + (s - 0.16) / 0.16 : min(4.0, 3.0 + (s - 0.32) / 0.33); }
vec2 envBRDF(float r, float NdV) {
  vec4 rr = r * vec4(-1, -0.0275, -0.572, 0.022) + vec4(1, 0.0425, 1.04, -0.04);
  float a = min(rr.x * rr.x, exp2(-9.28 * NdV)) * rr.x + rr.y;
  return vec2(-1.04, 1.04) * a + rr.zw;
}
struct Mat { vec3 base; float metal, rough, coat, trans, film; };
Mat material(int i, bool miolo, float rnd) {
  Mat m = Mat(vec3(0.8), 0.0, 0.5, 0.0, 0.0, 0.0);
  if (miolo && (i == 0 || i == 4)) { m.base = vec3(0.80, 0.74, 0.66); m.rough = 0.78; return m; }   // cerâmica crua
  if (i == 0) { m.base = vec3(0.42, 0.004, 0.008); m.rough = 0.30; m.coat = 1.0; }
  else if (i == 1) { m.base = vec3(0.35, 0.95, 0.85); m.trans = 1.0; m.rough = 0.16; }
  else if (i == 2) { m.base = vec3(0.75, 0.75, 0.80); m.metal = 1.0; m.rough = 0.10; m.film = mix(260.0, 760.0, rnd); }
  else if (i == 3) { m.base = vec3(1.0, 0.64, 0.22); m.metal = 1.0; m.rough = 0.26; }
  else {
    m.base = rnd < 0.25 ? vec3(0.50, 0.005, 0.012) : rnd < 0.5 ? vec3(0.0, 0.32, 0.26) : rnd < 0.75 ? vec3(0.13, 0.01, 0.48) : vec3(0.80, 0.30, 0.01);
    m.rough = 0.3; m.coat = 1.0;
  }
  return m;
}
float ggx(float NdH, float a) { float a2 = a * a, d = NdH * NdH * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
// luz das 4 áreas: difusa (já multiplicada pela cor de base) e especular (sem o F)
void luzes(vec3 P, vec3 N, vec3 V, float rough, out vec3 dif, out vec3 esp) {
  dif = vec3(0); esp = vec3(0);
  float a = max(rough * rough, 0.002), NdV = max(dot(N, V), 1e-3);
  for (int i = 0; i < 4; i++) {
    vec3 L = uLuzP[i] - P; float d2 = dot(L, L), d = sqrt(d2); L /= d;
    float cosL = max(dot(normalize(uLuzP[i]), L), 0.0);              // a área aponta para o centro
    vec3 E = uLuzC[i] / (4.0 * PI * d2) * cosL;               // área do Cycles: P / (4 pi d²)
    float NdL = max(dot(N, L), 0.0);
    dif += E * NdL / PI;
    float a2 = clamp(a + uLuzR[i] / (2.0 * d), 0.0, 1.0);             // luz grande alarga o reflexo
    vec3 H = normalize(L + V);
    float k = a * 0.5, G = NdL / (NdL * (1.0 - k) + k) * NdV / (NdV * (1.0 - k) + k);
    esp += E * NdL * ggx(max(dot(N, H), 0.0), a2) * (a * a) / (a2 * a2) * G / max(4.0 * NdL * NdV, 1e-3);
  }
}
vec4 tonaliza(Mat m, vec3 P, vec3 N, vec3 V, bool miolo) {
  float NdV = max(dot(N, V), 1e-3);
  vec3 R = reflect(-V, N);
  float occ = miolo ? mix(1.0, 0.12, uFecha) : 1.0;                  // o miolo fica na sombra das outras lascas
  vec3 F0 = mix(vec3(0.04), m.base, m.metal);
  if (m.film > 0.0) {                                                // película fina: cores de bolha de sabão
    float ct = sqrt(1.0 - (1.0 - NdV * NdV) / 4.0);
    vec3 fase = 2.0 * 2.0 * m.film * ct / vec3(650.0, 550.0, 450.0);
    F0 *= 0.35 + 0.95 * (0.5 + 0.5 * cos(2.0 * PI * fase));
  }
  vec2 ab = envBRDF(m.rough, NdV);
  vec3 Fe = F0 * ab.x + ab.y;
  vec3 dif, esp; luzes(P, N, V, m.rough, dif, esp);
  vec3 c = (amb(R, lodDe(m.rough)) + esp) * Fe * occ;
  vec3 albedo = m.base * (1.0 - m.metal) * (1.0 - m.trans);
  // núcleo incandescente: uma esfera que ilumina o lado de dentro das lascas
  float dn = length(P); vec3 Ln = -P / dn;
  vec3 Enuc = uNuc * uNucF * 0.55 * PI * (0.86 * 0.86) / (dn * dn) * max(dot(N, Ln), 0.0);
  c += albedo * ((amb(N, 4.0) + dif) * occ + Enuc / PI) * (1.0 - Fe);
  float alfa = 1.0;
  if (m.trans > 0.0) {                                               // vidro: deixa ver o fundo, tingido
    vec3 T = refract(-V, N, 1.0 / 1.47);
    vec3 dentro = amb(length(T) > 0.0 ? T : -V, lodDe(m.rough + 0.12)) * 0.35 + uNuc * uNucF * 0.18 * NdV;
    vec3 tinta = mix(m.base, vec3(1.0), 0.5);
    c += tinta * dentro * (1.0 - Fe) * occ + Enuc * tinta * 0.08;
    alfa = mix(0.42, 0.9, pow(1.0 - NdV, 2.0));
  }
  if (m.coat > 0.0) {                                                // verniz por cima
    vec2 cb = envBRDF(0.04, NdV); float Fc = 0.04 * cb.x + cb.y;
    vec3 dc, ec; luzes(P, N, V, 0.04, dc, ec);
    c = c * (1.0 - Fc) + (amb(R, 0.0) + ec) * Fc * occ;
  }
  if (miolo) c += uNuc * uMio;                                       // o miolo também brilha
  return vec4(c, alfa);
}
void main() {
  vec3 V = normalize(uCam - vP), N = normalize(vN);
  bool miolo = vInfo.w > 0.5; float rnd = vInfo.x;
  // chanfro de 7 mm na borda da pele: a normal tomba para fora e a borda pega a luz
  if (!miolo) { float w = fwidth(vRaio); N = normalize(N + normalize(vB) * 1.3 * smoothstep(0.93 - w, 0.97, vRaio)); }
  if (dot(N, V) < 0.0) N = -N;
  vec4 a;
  if (uMat.y == uMat.x || vFac <= 0.0) a = tonaliza(material(uMat.x, miolo, rnd), vP, N, V, miolo);
  else if (vFac >= 1.0) a = tonaliza(material(uMat.y, miolo, rnd), vP, N, V, miolo);
  else a = mix(tonaliza(material(uMat.x, miolo, rnd), vP, N, V, miolo), tonaliza(material(uMat.y, miolo, rnd), vP, N, V, miolo), vFac);
  saida = vec4(a.rgb * a.a, a.a);
}`;
const VS_NUCLEO = `#version 300 es
in vec3 aPos; uniform mat4 uVP; uniform mat3 uG; out vec3 vO;
void main() { vO = aPos; gl_Position = uVP * vec4(uG * (aPos * 0.86), 1.0); }`;
const FS_NUCLEO = `#version 300 es
precision highp float;
in vec3 vO; uniform vec3 uNuc; uniform float uNucF, uTempo; out vec4 saida;
float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float ruido(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + 1.0), f.x), f.y), f.z); }
void main() {
  vec3 p = vO * 0.86 * 2.6 + vec3(0.0, 0.0, uTempo * 0.33);
  p += 0.8 * vec3(ruido(p + 3.1), ruido(p + 7.7), ruido(p + 1.3)) - 0.4;     // distorção, como no Noise do Blender
  float n = 0.0, a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { n += a * ruido(p); s += a; p = p * 2.0 + 5.3; a *= 0.6; }
  n /= s;
  float r = mix(0.25, 1.0, clamp((n - 0.38) / 0.24, 0.0, 1.0));
  saida = vec4(uNuc * uNucF * r, 1.0);
}`;

// ---------- WebGL ----------
let gl = null;
try { gl = tela.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: gravando, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
let falhou = !gl;
// ?diag: caixa com o que o navegador oferece e por que o 3D caiu na imagem fixa (para depurar em outros PCs)
const diag = /[?&]diag/.test(location.search) ? { motivo: falhou ? 'navegador sem WebGL2' : '-' } : null;
if (diag) {
  const c = document.createElement('canvas');
  diag.webgl1 = !!(c.getContext('webgl') || c.getContext('experimental-webgl'));
  diag.renderer = (() => { const g = gl || document.createElement('canvas').getContext('webgl'); if (!g) return '-';
    const i = g.getExtension('WEBGL_debug_renderer_info'); return i ? g.getParameter(i.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); })();
  const caixa = document.createElement('pre');
  Object.assign(caixa.style, { position: 'fixed', left: '8px', top: '70px', zIndex: 20, background: 'rgba(0,0,0,.8)', color: '#7f7', font: '12px monospace', padding: '10px', maxWidth: '46vw', whiteSpace: 'pre-wrap', pointerEvents: 'none' });
  addEventListener('DOMContentLoaded', () => document.body.append(caixa));
  setInterval(() => { caixa.textContent = Object.entries(diag).map(([k, v]) => k + ': ' + v).join(String.fromCharCode(10)) + String.fromCharCode(10) + 'navegador: ' + navigator.userAgent; }, 500);
}
// sem cor de ponto flutuante (comum no Linux), a cena é desenhada já com a AgX aplicada, em 8 bits
const hdr = !falhou && !!gl.getExtension('EXT_color_buffer_float');
// 3D desenhado pelo processador (sem placa de vídeo liberada): versão leve
const leve = !falhou && !gravando && (() => { const i = gl.getExtension('WEBGL_debug_renderer_info');
  const r = i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r || ''); })();
if (diag && gl) Object.assign(diag, { webgl2: 'sim', cor_float: hdr ? 'sim' : 'não', versao_leve: leve ? 'sim' : 'não', max_amostras: gl.getParameter(gl.MAX_SAMPLES) });
let pFundo, pCamada, pLasca, pNucleo, vaoL, vaoN, nL = 0, nN = 0, texAmb = null, pronto = false;
function programa(vs, fs, attrs = []) {
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nome] = gl.getUniformLocation(p, nome); }
  return { p, u };
}
if (!falhou) try {
  pFundo = programa(VS_TELA, FS_FUNDO);
  const ldr = (fs, de, para) => hdr ? fs : fs.replace('out vec4 saida;', 'out vec4 saida;' + GLSL_AGX).replace(de, para);
  pCamada = programa(VS_TELA, hdr ? FS_CAMADA : FS_CAMADA.replace('cor = c.a > 1e-4 ? vec4(agx(c.rgb / c.a) * c.a, c.a) : vec4(0);', 'cor = c;'));
  pLasca = programa(VS_LASCA, ldr(FS_LASCA, 'saida = vec4(a.rgb * a.a, a.a);', 'saida = vec4(agx(a.rgb) * a.a, a.a);'), ['aPos', 'aNor', 'aCen', 'aEixo', 'aInfo', 'aBorda']);
  pNucleo = programa(VS_NUCLEO, ldr(FS_NUCLEO, 'saida = vec4(uNuc * uNucF * r, 1.0);', 'saida = vec4(agx(uNuc * uNucF * r), 1.0);'), ['aPos']);
} catch (e) { console.error(e); falhou = true; if (diag) diag.motivo = 'erro no shader: ' + String(e.message || e).slice(0, 300); }

// ---------- Geometria: as mesmas lascas do Blender (Voronoi esférico de 420 células) ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const soma = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const pont = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const esc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
function montaLascas(celulas) {
  let sem = 4; const r = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
  const R0 = 1.0, RI = 0.915, ENCOLHE = 0.95, D = [];
  celulas.forEach(cel => {
    const c = norm(cel.c);
    const vs = cel.v.map(v => norm(soma(c, esc(sub(norm(v), c), ENCOLHE))));   // fresta entre as lascas
    const anel = [];
    vs.forEach((a, k) => { anel.push(a); anel.push(norm(soma(a, vs[(k + 1) % vs.length]))); });
    const eixo = norm(cruz(c, [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]));
    const rnd = r(), rnd2 = r(), ordem = Math.min(1, Math.max(0, 0.5 - c[2] * 0.5 + (r() * 2 - 1) * 0.08));
    const origem = esc(c, (R0 + RI) / 2);
    const vert = (p, n, tipo, b = [0, 0, 0], raio = 0) => D.push(...sub(p, origem), ...n, ...c, ...eixo, rnd, rnd2, ordem, tipo, ...b, raio);
    const n = anel.length, cf = esc(c, R0), cd = esc(c, RI);
    for (let k = 0; k < n; k++) {
      const a = anel[k], b = anel[(k + 1) % n];
      const fa = esc(a, R0), fb = esc(b, R0), da = esc(a, RI), db = esc(b, RI);
      // pele: face quase chapada (o chanfro do Blender com "harden normals"), cada lasca reflete do seu jeito
      const ba = norm(sub(a, esc(c, pont(a, c)))), bb = norm(sub(b, esc(c, pont(b, c)))), bm = norm(soma(ba, bb));
      vert(cf, c, 0, bm, 0); vert(fa, norm(soma(esc(c, 3), a)), 0, ba, 1); vert(fb, norm(soma(esc(c, 3), b)), 0, bb, 1);
      vert(cd, esc(c, -1), 1); vert(db, esc(b, -1), 1); vert(da, esc(a, -1), 1);   // lado de dentro
      let nl = norm(cruz(sub(fb, fa), sub(da, fa)));                                // lateral (chapada)
      if (pont(nl, sub(esc(soma(a, b), .5), esc(c, pont(c, esc(soma(a, b), .5))))) < 0) nl = esc(nl, -1);
      vert(fa, nl, 1); vert(fb, nl, 1); vert(db, nl, 1);
      vert(fa, nl, 1); vert(db, nl, 1); vert(da, nl, 1);
    }
  });
  return new Float32Array(D);
}
function bola(seg = 40) {
  const D = [], p = (a, b) => { const t = a / seg * Math.PI, f = b / (seg * 2) * 2 * Math.PI; return [Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f), Math.cos(t)]; };
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg * 2; j++) D.push(...p(i, j), ...p(i + 1, j), ...p(i + 1, j + 1), ...p(i, j), ...p(i + 1, j + 1), ...p(i, j + 1));
  return new Float32Array(D);
}
function sobeGeometria(celulas) {
  const L = montaLascas(celulas); nL = L.length / 20;
  vaoL = gl.createVertexArray(); gl.bindVertexArray(vaoL);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, L, gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 3, 9], [4, 4, 12], [5, 4, 16]].forEach(([l, t, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, t, gl.FLOAT, false, 80, o * 4); });
  const B = bola(); nN = B.length / 3;
  vaoN = gl.createVertexArray(); gl.bindVertexArray(vaoN);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, B, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
}
function sobeAmbiente(img) {
  texAmb = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texAmb);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
}

// ---------- Alvo da cena: quadrado HDR com 4x MSAA (o mesmo enquadramento quadrado do render) ----------
let alvo = null;
function montaAlvo(S) {
  if (alvo && alvo.S === S && alvo.q === qualidade) return;
  if (alvo) { gl.deleteFramebuffer(alvo.ms); gl.deleteRenderbuffer(alvo.c); gl.deleteRenderbuffer(alvo.d); gl.deleteFramebuffer(alvo.f); gl.deleteTexture(alvo.t); }
  const amostras = leve || qualidade > 1 ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), FMT = hdr ? gl.RGBA16F : gl.RGBA8;
  const ms = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, amostras, FMT, S, S);
  gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, amostras, gl.DEPTH_COMPONENT24, S, S);
  gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, S, S);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  alvo = { S, ms, c, d, f, t, q: qualidade };
}
let qualidade = 0;   // 0 cheia; 1 e 2 baixam a resolução quando o computador não dá conta
const ESCALA = [1, .72, .5];
const reserva = document.getElementById('reserva');
const ladoBase = (W, H, m) => m ? Math.min(W * 1.12, H * .62) : Math.min(H * 1.06, W * .62);
function ajustaTamanho() {
  const dpr = Math.min(devicePixelRatio || 1, gravando ? 2 : leve ? .5 : 1.75) * (gravando ? 1 : ESCALA[qualidade]);
  tela.width = Math.round(innerWidth * dpr); tela.height = Math.round(innerHeight * dpr);
  if (!falhou) {
    const m = mobile(), maxEsc = m ? 1.05 : 1.08;
    montaAlvo(Math.min(leve ? 360 : m ? 900 : 1600, Math.round(ladoBase(innerWidth, innerHeight, m) * maxEsc * dpr / 8) * 8));
  }
}

// ---------- Câmera (85 mm, sensor 36 mm) e luzes, como no cena.py ----------
const TG = 18 / 85;
function vista(D) {   // câmera em (0, -D, 0.06 D) olhando para a origem, Z para cima
  const eye = [0, -D, D * 0.06], f = norm(esc(eye, -1)), s = norm(cruz(f, [0, 0, 1])), u = cruz(s, f);
  const V = new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -pont(s, eye), -pont(u, eye), pont(f, eye), 1]);
  const n = 0.1, l = 60, P = new Float32Array([1 / TG, 0, 0, 0, 0, 1 / TG, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]);
  const M = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let x = 0; for (let k = 0; k < 4; k++) x += P[k * 4 + r] * V[c * 4 + k]; M[c * 4 + r] = x; }
  return { M, eye };
}
function giroGrupo(ax, az) {   // Euler XYZ do Blender: Rz * Rx
  const cx = Math.cos(ax), sx = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az);
  return new Float32Array([cz, sz, 0, -sz * cx, cz * cx, sx, sz * sx, -cz * sx, cx]);
}
const LUZES = [
  { p: [-3.2, -3.4, 3.6], w: 900, r: 1.5, aro: false },    // chave
  { p: [1.5, -2.6, 3.2], w: 260, r: 1.0, aro: false },     // faixa
  { p: [3.4, 2.8, 1.2], w: 1600, r: 0.8, aro: true },      // aro 1
  { p: [-3.6, 2.4, -1.6], w: 1300, r: 0.8, aro: true },    // aro 2
];
const luzP = new Float32Array(LUZES.flatMap(l => l.p)), luzR = new Float32Array(LUZES.map(l => l.r)), luzC = new Float32Array(12);

// ---------- Rolagem, mouse e textos ----------
let alvoRol = 0, rol = 0, vel = 0, mx = 0, my = 0, sx = 0, sy = 0, cx = innerWidth / 2, cy = innerHeight / 2, ccx = cx, ccy = cy, temMouse = false, mouseF = 0;
const cursor = document.getElementById('cursor'), contador = document.getElementById('contador'), material = document.getElementById('material');
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visivel')), { threshold: .25 });
document.querySelectorAll('.aparece').forEach(el => io.observe(el));
addEventListener('scroll', () => { alvoRol = scrollY / innerHeight; }, { passive: true });
addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; temMouse = true; cx = e.clientX; cy = e.clientY; mx = cx / innerWidth - .5; my = cy / innerHeight - .5; }, { passive: true });
const cache = {};
function poeVar(nome, valor) { if (cache[nome] !== valor) { cache[nome] = valor; document.documentElement.style.setProperty(nome, valor); } }
const css = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');

let agora = 0, ultimo = performance.now();
const prof = /[?&]prof/.test(location.search) && gl && gl.getExtension('EXT_disjoint_timer_query_webgl2') ? { ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), fila: [], dados: [] } : null;
if (prof) window.__prof = prof.dados;
function quadro(dt) {
  // mola criticamente amortecida: cada toque da roda vira uma aceleração suave
  if (!gravando) { const w = 7, x0 = rol - alvoRol, e = Math.exp(-w * dt), q = (vel + w * x0) * dt; rol = alvoRol + (x0 + q) * e; vel = (vel - w * q) * e; }
  sx += (mx - sx) * (1 - Math.exp(-dt * 4)); sy += (my - sy) * (1 - Math.exp(-dt * 4));
  ccx += (cx - ccx) * (1 - Math.exp(-dt * 18)); ccy += (cy - ccy) * (1 - Math.exp(-dt * 18));
  const n = ETAPAS.length - 1, p = Math.max(0, Math.min(n, rol));
  const i0 = Math.min(n - 1, Math.floor(p)), f = p - i0, fs = f * f * (3 - 2 * f);
  const A = ETAPAS[i0], B = ETAPAS[i0 + 1];
  const fundo = misturaHsl(A.cFundo, B.cFundo, fs), fundo2 = misturaHsl(A.cFundo2, B.cFundo2, fs), luz = misturaHsl(A.cLuz, B.cLuz, fs);
  poeVar('--fundo', fs < .5 ? A.fundo : B.fundo);   // o canvas cobre a página: trocar só na metade evita recalcular o estilo a cada quadro
  poeVar('--tinta', fs < .5 ? A.tinta : B.tinta); poeVar('--acento', fs < .5 ? A.acento : B.acento);
  const etapa = Math.round(p);
  if (cache.etapa !== etapa) { cache.etapa = etapa; contador.innerHTML = `<b>0${etapa + 1}</b> / 05`; material.textContent = ETAPAS[etapa].mat + (falhou ? ' · render Cycles' : ' · tempo real'); }
  const m = mobile();
  const la = m ? MOB[i0] : [A.x, A.y, A.esc], lb = m ? MOB[i0 + 1] : [B.x, B.y, B.esc];
  const px = la[0] + (lb[0] - la[0]) * fs, py = la[1] + (lb[1] - la[1]) * fs, escala = la[2] + (lb[2] - la[2]) * fs;
  const W = innerWidth, H = innerHeight;
  const lado = ladoBase(W, H, m) * escala;
  const cxv = W / 2 + px * W + sx * 18, cyv = H / 2 - py * H + sy * 14;

  if (falhou) {
    document.body.style.background = css(fundo);
    reserva.style.width = lado + 'px'; reserva.style.transform = `translate(${cxv - lado / 2}px, ${cyv - lado / 2}px)`;
    return;
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, tela.width, tela.height);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.useProgram(pFundo.p);
  const U = pFundo.u;
  gl.uniform3fv(U.uFundo, fundo); gl.uniform3fv(U.uFundo2, fundo2); gl.uniform3fv(U.uLuz, luz);
  gl.uniform1f(U.uForca, A.forca + (B.forca - A.forca) * fs); gl.uniform1f(U.uTempo, agora / 1000); gl.uniform1f(U.uAsp, W / H);
  gl.uniform2f(U.uCentro, cxv / W - .5, .5 - cyv / H); gl.uniform2f(U.uMouse, sx, sy);
  gl.uniform1f(U.uRaio, lado / H * .42); gl.uniform1f(U.uSimples, leve || qualidade > 1 ? 1 : 0); gl.uniform4f(U.uRet, 0, 0, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (!pronto) return;

  // ----- cena 3D: o mesmo roteiro do cena.py, mas contínuo -----
  const sa = i0, u = f, Ea = ESTADOS[sa], Eb = ESTADOS[sa + 1];
  const e = ease(u), pulso = Math.sin(Math.PI * e);
  const t = (agora / 3000) % 1, lp = 2 * Math.PI * t;
  const G = giroGrupo(lerp(Ea.P, Eb.P, e) + 0.05 * Math.sin(2 * lp) + sy * 0.25, 2 * Math.PI * e + 0.15 * Math.sin(lp) + sx * 0.5);
  const camD = (lerp(Ea.H, Eb.H, e) + 0.25 * pulso) * 85 / 18, cam = vista(camD);
  const nuc = lerp3(Ea.nuc, Eb.nuc, e);
  const aro = lerp3(Ea.aro, Eb.aro, e);
  LUZES.forEach((l, i) => { const c = l.aro ? aro : [1, 1, 1]; luzC[i * 3] = l.w * c[0]; luzC[i * 3 + 1] = l.w * c[1]; luzC[i * 3 + 2] = l.w * c[2]; });
  const abertura = lerp(Ea.E, Eb.E, e) + pulso;
  mouseF += ((temMouse && !m ? 1 : 0) - mouseF) * (1 - Math.exp(-dt * 3));
  const mxq = (ccx - cxv) / (lado / 2), myq = -(ccy - cyv) / (lado / 2);

  const S = alvo.S;
  gl.bindFramebuffer(gl.FRAMEBUFFER, alvo.ms);
  gl.viewport(0, 0, S, S);
  gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE);
  // núcleo
  gl.useProgram(pNucleo.p);
  gl.uniformMatrix4fv(pNucleo.u.uVP, false, cam.M); gl.uniformMatrix3fv(pNucleo.u.uG, false, G);
  gl.uniform3fv(pNucleo.u.uNuc, nuc); gl.uniform1f(pNucleo.u.uNucF, lerp(Ea.forca, Eb.forca, e) * (1 + 0.9 * pulso)); gl.uniform1f(pNucleo.u.uTempo, agora / 1000);
  gl.bindVertexArray(vaoN); gl.drawArrays(gl.TRIANGLES, 0, nN);
  // lascas (vidro com transparência, por isso a mistura fica ligada)
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const L = pLasca.u;
  gl.useProgram(pLasca.p);
  gl.uniformMatrix4fv(L.uVP, false, cam.M); gl.uniformMatrix3fv(L.uG, false, G);
  gl.uniform2f(L.uE, Ea.E, Eb.E); gl.uniform1f(L.uU, u); gl.uniform1f(L.uPulso, pulso); gl.uniform1f(L.uT, t);
  gl.uniform1f(L.uMouseF, mouseF); gl.uniform2f(L.uMouse, mxq, myq);
  gl.uniform3f(L.uCam, 0, -camD, camD * 0.06); gl.uniform3fv(L.uNuc, nuc);
  gl.uniform1f(L.uNucF, lerp(Ea.forca, Eb.forca, e) * (1 + 0.9 * pulso)); gl.uniform1f(L.uMio, lerp(Ea.mio, Eb.mio, e) * (1 + 1.5 * pulso));
  gl.uniform1f(L.uFecha, Math.max(0, Math.min(1, 1 - abertura * 2.5)));
  gl.uniform2i(L.uMat, sa, u > 0 ? sa + 1 : sa);
  gl.uniform3fv(L.uLuzP, luzP); gl.uniform3fv(L.uLuzC, luzC); gl.uniform1fv(L.uLuzR, luzR);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texAmb); gl.uniform1i(L.uAmb, 0);
  gl.bindVertexArray(vaoL); gl.drawArrays(gl.TRIANGLES, 0, nL);
  gl.bindVertexArray(null);
  // resolve o MSAA e pousa a esfera sobre o fundo, já com a AgX
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, alvo.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, alvo.f);
  gl.blitFramebuffer(0, 0, S, S, 0, 0, S, S, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, tela.width, tela.height);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(pCamada.p);
  gl.bindTexture(gl.TEXTURE_2D, alvo.t); gl.uniform1i(pCamada.u.uCena, 0);
  gl.uniform4f(pCamada.u.uRet, cxv / W * 2 - 1, 1 - cyv / H * 2, lado / W, lado / H);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.BLEND);
  if (!m) cursor.style.transform = `translate(${ccx}px, ${ccy}px)`;
}
let amostrasDt = [];
function laco(ts) {
  const dtReal = (ts - ultimo) / 1000;
  const dt = Math.min(.05, dtReal); ultimo = ts; agora = ts;
  // se a mediana dos quadros passar de 22 ms, baixa um degrau de qualidade (com a aba visível)
  if (pronto && !gravando && !falhou && document.visibilityState === 'visible' && dtReal < .5) {
    amostrasDt.push(dtReal);
    if (amostrasDt.length >= 40 || (amostrasDt.length >= 6 && amostrasDt.reduce((a, b) => a + b, 0) > 1.5)) {
      const med = amostrasDt.sort((a, b) => a - b)[amostrasDt.length >> 1]; amostrasDt = [];
      if (diag) diag.mediana_ms = (med * 1000).toFixed(1) + ' (qualidade ' + qualidade + ')';
      if (med > .045 && qualidade === 2) { if (diag) diag.motivo = 'lento demais mesmo na versão leve'; semWebGL(); }   // nem na versão mais leve dá: a imagem fixa rola lisa
      else if (med > .022 && qualidade < 2) { qualidade = med > .045 ? 2 : qualidade + 1; ajustaTamanho(); }
    }
  }
  if (!gravando) {
    if (prof) {   // ?prof: mede o tempo de CPU e de GPU de cada quadro
      const q = gl.createQuery(); gl.beginQuery(prof.ext.TIME_ELAPSED_EXT, q);
      const t0 = performance.now(); quadro(dt); const cpu = performance.now() - t0;
      gl.endQuery(prof.ext.TIME_ELAPSED_EXT); prof.fila.push([q, cpu, ts]);
      while (prof.fila.length && gl.getQueryParameter(prof.fila[0][0], gl.QUERY_RESULT_AVAILABLE)) {
        const [q0, c0, t] = prof.fila.shift(); prof.dados.push([Math.round(t), +c0.toFixed(2), +(gl.getQueryParameter(q0, gl.QUERY_RESULT) / 1e6).toFixed(2)]); gl.deleteQuery(q0);
      }
    } else quadro(dt);
  }
  requestAnimationFrame(laco);
}

// ---------- Início ----------
function semWebGL() { falhou = true; Object.assign(reserva.style, { display: 'block', left: '0', top: '0', right: 'auto' }); tela.style.display = 'none'; aviso.classList.add('fim'); if (!rodando) { rodando = true; requestAnimationFrame(laco); } }
let rodando = false;
if (falhou) semWebGL();
else {
  addEventListener('resize', ajustaTamanho); ajustaTamanho();
  let feitos = 0; const marca = () => { barra.style.width = (++feitos * 60) + 'px'; };
  Promise.all([
    fetch('lascas.json').then(r => r.json()).then(c => { marca(); return c; }),
    new Promise((ok, erro) => { const i = new Image(); i.onload = () => { marca(); ok(i); }; i.onerror = erro; i.src = 'ambiente.png'; }),
  ]).then(([celulas, img]) => {
    sobeGeometria(celulas); sobeAmbiente(img);
    pronto = true; aviso.classList.add('fim');
  }).catch(e => { console.error(e); if (diag) diag.motivo = 'erro ao carregar: ' + e; semWebGL(); });
  rodando = true; requestAnimationFrame(laco);
}

// ---------- Gravação do vídeo de demonstração (quadro a quadro, com relógio próprio) ----------
window.__quadrosProntos = () => falhou || pronto;
window.__desenharEm = (posRolagem, tempoMs, cursorX, cursorY) => {
  const dt = Math.max(1 / 60, (tempoMs - agora) / 1000); agora = tempoMs;
  scrollTo(0, posRolagem * innerHeight); alvoRol = rol = posRolagem; vel = 0;
  if (cursorX !== undefined) { temMouse = true; cx = cursorX; cy = cursorY; mx = cx / innerWidth - .5; my = cy / innerHeight - .5; }
  if (!falhou) quadro(dt);
};
})();
