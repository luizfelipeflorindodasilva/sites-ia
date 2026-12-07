// Nexo em tempo real: 22 mil contas envernizadas calculadas e iluminadas na GPU (WebGL2) a cada quadro.
// Mesma cena do Blender (nexo2.py): formas, paletas, redemoinho, faíscas, 4 luzes de área, brilho (bloom)
// e a curva de cor AgX Punchy. Nada é vídeo: a transformação é contínua, sem emendas.
(() => {
// os títulos usam pesos da fonte que só apareceriam na primeira rolagem (e baixar ali dava um tranco)
if (document.fonts) ['600 40px Unbounded', '800 40px Unbounded', '500 16px "Inter Tight"', '600 16px "Inter Tight"'].forEach(f => document.fonts.load(f).catch(() => {}));
const nuvem = document.getElementById('nuvem');
const aviso = document.getElementById('carregando');
const contador = document.getElementById('contador');
const mobile = matchMedia('(max-width: 1100px)').matches || matchMedia('(pointer: coarse)').matches;
const estreito = matchMedia('(max-width: 1100px)');
const Q = new URLSearchParams(location.search);   // chaves de teste: ?n=, ?bloom=0, ?aa=0
const N = +Q.get('n') || (mobile ? 14000 : 22000);
contador.textContent = N.toLocaleString('pt-BR') + ' partículas · tempo real';

// ---------------- Etapas (cores em sRGB, convertidas para linear) ----------------
const lin = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const ETAPAS = [
  { pal: ['#10b5a6', '#46e3cf', '#087080', '#c4fff4'], fundo: '#06302d', brilho: '#1aa596', aro: '#5fffe6', acento: '#46e3cf' },
  { pal: ['#ff5a4a', '#ff9a70', '#e02e6a', '#ffd2b8'], fundo: '#3a0d16', brilho: '#c4383a', aro: '#ff8a6a', acento: '#ff8a70' },
  { pal: ['#7a5cff', '#b49dff', '#3a2bd8', '#4fd2ff'], fundo: '#15104a', brilho: '#5a44d8', aro: '#8fb0ff', acento: '#a896ff' },
  { pal: ['#ffae1a', '#ffd166', '#f06a2a', '#fff0c2'], fundo: '#3a2005', brilho: '#c47a12', aro: '#ffc860', acento: '#ffc24a' },
  { pal: ['#10b5a6', '#ff5a4a', '#7a5cff', '#ffae1a'], fundo: '#0b2226', brilho: '#2f7f88', aro: '#ffffff', acento: '#46e3cf' },
].map(e => ({ ...e, palL: new Float32Array(e.pal.flatMap(lin)), fundoL: lin(e.fundo), brilhoL: lin(e.brilho), aroL: lin(e.aro) }));

// ---------------- Formas (mesma matemática do Blender) ----------------
function semente(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const r = semente(6);
const U = (a, b) => a + (b - a) * r();
const gauss = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
const dir3 = () => { const x = gauss(), y = gauss(), z = gauss(), l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
function capsula(n, L = 1.0, R = 0.82) {
  const o = new Float32Array(n * 3), aCil = 2 * Math.PI * R * 2 * L, aTam = 4 * Math.PI * R * R;
  for (let i = 0; i < n; i++) {
    let p;
    if (r() < aCil / (aCil + aTam)) { const a = r() * 2 * Math.PI; p = [U(-L, L), Math.cos(a) * R, Math.sin(a) * R]; }
    else { const d = dir3(); d[0] = Math.abs(d[0]) * (r() < .5 ? -1 : 1); p = [d[0] * R + Math.sign(d[0]) * L, d[1] * R, d[2] * R]; }
    const cx = Math.max(-L, Math.min(L, p[0])), k = U(0.86, 1) ** 0.5;
    o.set([cx + (p[0] - cx) * k, p[1] * k, p[2] * k], i * 3);
  }
  return o;
}
function celula(n, R = 1.45) {
  const o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = dir3(), rug = 1 + 0.05 * Math.sin(7 * d[0] + 3) * Math.sin(6 * d[1] + 1) * Math.sin(5 * d[2]);
    const rr = r() < 0.8 ? R * U(0.94, 1) * rug : R * 0.42 * Math.cbrt(r());
    o.set([d[0] * rr, d[1] * rr, d[2] * rr], i * 3);
  }
  return o;
}
function dna(n, comp = 3.9, raio = 0.62, voltas = 2) {
  const o = new Float32Array(n * 3), c = Math.cos(-28 * Math.PI / 180), s = Math.sin(-28 * Math.PI / 180);
  for (let i = 0; i < n; i++) {
    let x, y, z, ru;
    if (r() < 0.7) { x = U(-comp / 2, comp / 2); const a = x / comp * voltas * 2 * Math.PI + (r() < .5 ? 0 : Math.PI); y = Math.cos(a) * raio; z = Math.sin(a) * raio; ru = 0.055; }
    else { x = Math.round(U(-comp / 2, comp / 2) / 0.2) * 0.2; const a = x / comp * voltas * 2 * Math.PI, t = U(-1, 1); y = Math.cos(a) * raio * t; z = Math.sin(a) * raio * t; ru = 0.055 * 0.45; }
    x += gauss() * ru; y += gauss() * ru; z += gauss() * ru;
    o.set([x * c - z * s, y, x * s + z * c], i * 3);
  }
  return o;
}
function anel(n, R = 1.25, rt = 0.40) {
  const o = new Float32Array(n * 3), c = Math.cos(64 * Math.PI / 180), s = Math.sin(64 * Math.PI / 180);
  for (let i = 0; i < n; i++) {
    const u = r() * 2 * Math.PI, v = r() * 2 * Math.PI, rr = rt * U(0.82, 1) ** 0.5;
    const x = (R + rr * Math.cos(v)) * Math.cos(u), y = (R + rr * Math.cos(v)) * Math.sin(u), z = rr * Math.sin(v);
    o.set([x, y * c - z * s, y * s + z * c], i * 3);
  }
  return o;
}
// a partícula i ocupa regiões parecidas em todas as formas (onda da esquerda para a direita)
function ordena(p) {
  const n = p.length / 3, chave = new Float32Array(n), idx = Array.from({ length: n }, (_, i) => i);
  for (let i = 0; i < n; i++) chave[i] = p[i * 3] + gauss() * 0.18;
  idx.sort((a, b) => chave[a] - chave[b]);
  const o = new Float32Array(n * 3); idx.forEach((j, i) => o.set(p.subarray(j * 3, j * 3 + 3), i * 3)); return o;
}
const caps = ordena(capsula(N));
const FORMAS = [caps, ordena(celula(N)), ordena(dna(N)), ordena(anel(N)), caps];
const curva = new Float32Array(N * 3), dados = new Float32Array(N * 4), fx = new Float32Array(N * 2);
for (let i = 0; i < N; i++) {
  const atraso = Math.max(0, Math.min(0.4, 0.4 * i / (N - 1) + U(-0.04, 0.04)));
  curva.set([gauss() * 0.35, gauss() * 0.35, gauss() * 0.35], i * 3);
  dados.set([atraso, r() * 2 * Math.PI, U(0.6, 1.25) ** 1.4, Math.min(3, Math.floor(r() * 4))], i * 4);   // atraso, fase, tamanho, tom
  fx.set([r() < 0.045 ? 1 : 0, r() < 0.5 ? 1 : 2], i * 2);                                                 // faísca, frequência
}

// ---------------- AgX Punchy (mesma curva de cor do Blender) ----------------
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
  v = pow(max(v, 0.0), vec3(1.35)); v = l + 1.4 * (v - l);        // "Punchy"
  return clamp(Mi * v, 0.0, 1.0);
}`;
// mesma conta em JS, para a página ter exatamente a cor da borda da cena
function agxJS(c) {
  const M = [[0.842479062253094, 0.0784335999999992, 0.0792237451477643], [0.0423282422610123, 0.878468636469772, 0.0791661274605434], [0.0423756549057051, 0.0784336, 0.879142973793104]];
  const Mi = [[1.19687900512017, -0.0980208811401368, -0.0990297440797205], [-0.0528968517574562, 1.15190312990417, -0.0989611768448433], [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]];
  const mul = (m, v) => m.map(l => l[0] * v[0] + l[1] * v[1] + l[2] * v[2]);
  let v = mul(M, c).map(x => (Math.max(-12.47393, Math.min(4.026069, Math.log2(Math.max(x, 1e-10)))) + 12.47393) / 16.500001);
  v = v.map(x => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; });
  const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  v = v.map(x => l + 1.4 * (Math.max(x, 0) ** 1.35 - l));
  return mul(Mi, v).map(x => Math.round(Math.max(0, Math.min(1, x)) * 255));
}

// ---------------- Shaders ----------------
const VS_CONTAS = `#version 300 es
in vec3 aA; in vec3 aB; in vec3 aCurva; in vec4 aDados; in vec2 aFx;
uniform float uU, uLp, uPix, uEsc;
uniform mat4 uMV, uP;
uniform vec3 uPalA[4], uPalB[4];
out vec3 vCor; out float vBri; out vec3 vCentro; out float vRaio; out vec3 vFora;
void main() {
  float atraso = aDados.x, fase = aDados.y, tam = aDados.z; int tom = int(aDados.w);
  float ti = clamp((uU - atraso) / 0.6, 0.0, 1.0); ti = ti * ti * (3.0 - 2.0 * ti);
  float meio = sin(3.14159265 * ti);
  vec3 p = mix(aA, aB, ti);
  vec3 sAB = aA + aB + vec3(1e-6);
  p += aCurva * 0.8 * meio + normalize(sAB) * meio * 0.38;
  float ang = meio * (1.2 + 1.6 * fase / 6.2831853);
  float c = cos(ang), s = sin(ang);
  p.xy = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  float fr = aFx.y;
  p += 0.018 * vec3(sin(uLp * fr + fase), cos(uLp * fr + fase * 1.3), sin(uLp + fase * 0.7));
  vCor = mix(uPalA[tom], uPalB[tom], ti);
  float pisca = pow(0.5 + 0.5 * sin(uLp * fr + fase), 6.0);
  vBri = (aFx.x > 0.5 ? 0.6 + 9.0 * pisca + 5.0 * meio : 0.0) + 0.6 * meio * meio * meio;
  vec4 mv = uMV * vec4(p, 1.0);
  vCentro = mv.xyz; vRaio = 0.036 * tam * uEsc;
  vFora = normalize(mat3(uMV) * (p + vec3(1e-5)));   // lado da forma em que a conta está (para a sombra)
  gl_Position = uP * mv;
  gl_PointSize = 2.0 * vRaio * uPix / -mv.z;
}`;
const FS_CONTAS = `#version 300 es
precision highp float;
uniform vec3 uLuzPos[4], uLuzCor[4], uCentro;
uniform mat3 uOlhoMundo;
uniform mat4 uP;
in vec3 vCor; in float vBri; in vec3 vCentro; in float vRaio; in vec3 vFora;
out vec4 saida;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
  float r2 = dot(q, q);
  if (r2 > 1.0) discard;
  vec3 n = vec3(q, sqrt(1.0 - r2));
  vec3 pos = vCentro + n * vRaio;                     // ponto real na superfície da esfera
  vec3 v = normalize(-pos);
  float nv = max(dot(n, v), 0.0);
  float fres = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  vec3 dif = vec3(0.0), esp = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 l = normalize(uLuzPos[i] - pos);
    float nl = max(dot(n, l), 0.0), nlw = max((dot(n, l) + 0.35) / 1.35, 0.0);   // luz de área grande: sombra suave
    vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.0);
    // sombra da própria forma: contas do lado oposto à luz ficam encobertas pelas da frente
    float vis = mix(0.04, 1.0, smoothstep(-0.15, 0.75, dot(vFora, normalize(uLuzPos[i] - uCentro))));
    dif += uLuzCor[i] * nlw * vis;
    esp += uLuzCor[i] * nl * vis * (pow(nh, 40.0) * 1.8 + pow(nh, 600.0) * 5.0);    // base (rug. 0,16) + verniz
  }
  // reflexo do estúdio: escuro embaixo, claro em cima (eixo Z do mundo)
  vec3 rm = uOlhoMundo * reflect(-v, n);
  vec3 amb = mix(vec3(0.01, 0.01, 0.012), vec3(0.55, 0.58, 0.6), clamp(rm.z * 0.5 + 0.5, 0.0, 1.0)) * 0.6;
  vec3 ambD = mix(vec3(0.01, 0.01, 0.012), vec3(0.55, 0.58, 0.6), clamp((uOlhoMundo * n).z * 0.5 + 0.5, 0.0, 1.0)) * 0.6;
  float ao = mix(0.45, 1.0, smoothstep(-0.6, 0.6, dot(vFora, vec3(0.0, 0.0, 1.0)))) * mix(0.55, 1.0, smoothstep(-0.5, 0.6, dot(vFora, normalize(uLuzPos[0] - uCentro))));   // oclusão: o miolo e o fundo recebem menos luz do estúdio
  amb *= ao; ambD *= ao;
  float vao = mix(0.5, 1.0, n.z);   // vão entre as contas
  vec3 c = (vCor * (dif + ambD * 1.0) * (1.0 - fres) + esp * (0.22 + fres) + amb * fres * 2.4) * vao + vCor * vBri;
  saida = vec4(c, 1.0);
}`;
const VS_TELA = `#version 300 es
out vec2 vUv;
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FS_FUNDO = `#version 300 es
precision highp float;
uniform vec3 uFundo, uBrilho;
in vec2 vUv; out vec4 saida;
void main() {
  float t = pow(clamp(length(vUv - 0.5) / 0.36, 0.0, 1.0), 0.8);
  saida = vec4(mix(uBrilho * 0.8, uFundo, t), 1.0);
}`;
const FS_BRILHO = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uLimiar;
in vec2 vUv; out vec4 saida;
void main() {   // reduz pela metade (13 amostras) e, no primeiro passo, separa só o que passa do limiar
  vec2 d = uTexel;
  vec3 a = texture(uTex, vUv + d * vec2(-2, 2)).rgb, b = texture(uTex, vUv + d * vec2(0, 2)).rgb, c = texture(uTex, vUv + d * vec2(2, 2)).rgb;
  vec3 e = texture(uTex, vUv + d * vec2(-1, 1)).rgb, f = texture(uTex, vUv + d * vec2(1, 1)).rgb, g = texture(uTex, vUv + d * vec2(-2, 0)).rgb;
  vec3 h = texture(uTex, vUv).rgb, i = texture(uTex, vUv + d * vec2(2, 0)).rgb, j = texture(uTex, vUv + d * vec2(-1, -1)).rgb;
  vec3 k = texture(uTex, vUv + d * vec2(1, -1)).rgb, l = texture(uTex, vUv + d * vec2(-2, -2)).rgb, m = texture(uTex, vUv + d * vec2(0, -2)).rgb;
  vec3 n = texture(uTex, vUv + d * vec2(2, -2)).rgb;
  vec3 s = (e + f + j + k) * 0.125 + (a + c + l + n) * 0.03125 + (b + g + i + m) * 0.0625 + h * 0.125;
  if (uLimiar > 0.0) { float br = max(s.r, max(s.g, s.b)); s *= max(br - uLimiar, 0.0) / max(br, 1e-4); }
  saida = vec4(min(s, vec3(60.0)), 1.0);
}`;
const FS_SOBE = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel;
in vec2 vUv; out vec4 saida;
void main() {   // amplia somando (tenda 3x3)
  vec2 d = uTexel;
  vec3 s = texture(uTex, vUv).rgb * 4.0
    + (texture(uTex, vUv + vec2(d.x, 0)).rgb + texture(uTex, vUv - vec2(d.x, 0)).rgb + texture(uTex, vUv + vec2(0, d.y)).rgb + texture(uTex, vUv - vec2(0, d.y)).rgb) * 2.0
    + texture(uTex, vUv + d).rgb + texture(uTex, vUv - d).rgb + texture(uTex, vUv + vec2(d.x, -d.y)).rgb + texture(uTex, vUv + vec2(-d.x, d.y)).rgb;
  saida = vec4(s / 16.0, 1.0);
}`;
const FS_FINAL = `#version 300 es
precision highp float;
uniform sampler2D uCena, uBloom; uniform float uForca;
in vec2 vUv; out vec4 saida;
${GLSL_AGX}
void main() {
  vec3 c = texture(uCena, vUv).rgb + texture(uBloom, vUv).rgb * uForca;
  saida = vec4(agx(c), 1.0);
}`;
const FS_DIRETO = FS_CONTAS.replace('out vec4 saida;', `out vec4 saida;\n${GLSL_AGX}`).replace('saida = vec4(c, 1.0);', 'saida = vec4(agx(c), 1.0);');
const FS_FUNDO_DIRETO = FS_FUNDO.replace('out vec4 saida;', `out vec4 saida;\n${GLSL_AGX}`).replace('saida = vec4(mix(uBrilho * 0.8, uFundo, t), 1.0);', 'saida = vec4(agx(mix(uBrilho * 0.8, uFundo, t)), 1.0);');

// ---------------- WebGL ----------------
const tela = document.createElement('canvas'); nuvem.append(tela);
let gl = null;
try { gl = tela.getContext('webgl2', { antialias: false, alpha: false, depth: false, premultipliedAlpha: false, preserveDrawingBuffer: !!window.__gravarDemo, powerPreference: 'high-performance' }); } catch (e) { gl = null; }
let falhou = !gl, hdr = false, Pc, Pf, Pb, Ps, Pfin, vao, locA, locB, kLigado = -1;
const fbs = {};
function programa(vs, fs) {
  const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nome] = gl.getUniformLocation(p, nome); }
  return { p, u };
}
if (!falhou) {
  try {
    hdr = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    Pc = programa(VS_CONTAS, hdr ? FS_CONTAS : FS_DIRETO);
    Pf = programa(VS_TELA, hdr ? FS_FUNDO : FS_FUNDO_DIRETO);
    if (hdr) { Pb = programa(VS_TELA, FS_BRILHO); Ps = programa(VS_TELA, FS_SOBE); Pfin = programa(VS_TELA, FS_FINAL); }
  } catch (e) { console.error(e); falhou = true; }
}
if (!falhou) {
  vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = (d, nome, tam) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    const l = gl.getAttribLocation(Pc.p, nome); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, tam, gl.FLOAT, false, 0, 0); };
  buf(curva, 'aCurva', 3); buf(dados, 'aDados', 4); buf(fx, 'aFx', 2);
  const todas = new Float32Array(N * 15); FORMAS.forEach((f, i) => todas.set(f, i * N * 3));
  const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, todas, gl.STATIC_DRAW);
  locA = gl.getAttribLocation(Pc.p, 'aA'); locB = gl.getAttribLocation(Pc.p, 'aB');
  gl.enableVertexAttribArray(locA); gl.enableVertexAttribArray(locB);
  gl.bindBuffer(gl.ARRAY_BUFFER, bf);
  ligaFormas(0); gl.bindVertexArray(null);
}
function ligaFormas(k) {
  gl.bindVertexArray(vao);
  gl.vertexAttribPointer(locA, 3, gl.FLOAT, false, 0, k * N * 12);
  gl.vertexAttribPointer(locB, 3, gl.FLOAT, false, 0, (k + 1) * N * 12);
  kLigado = k;
}
function textura(w, h) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, f, w, h };
}
// cena em HDR com 4x MSAA -> resolvida numa textura -> 5 níveis de bloom -> AgX
function montaAlvos(w, h) {
  Object.values(fbs).flat().forEach(o => { if (o && o.t) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); } });
  if (fbs.ms) { gl.deleteFramebuffer(fbs.ms.f); gl.deleteRenderbuffer(fbs.ms.c); gl.deleteRenderbuffer(fbs.ms.d); }
  const amostras = Q.get('aa') === '0' ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, c);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, amostras, hdr ? gl.RGBA16F : gl.RGBA8, w, h);
  gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, amostras, gl.DEPTH_COMPONENT24, w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
  fbs.ms = { f, c, d, w, h };
  if (hdr) {
    fbs.cena = textura(w, h);
    fbs.desce = []; let x = w, y = h;
    for (let i = 0; i < 6; i++) { x = Math.max(1, x >> 1); y = Math.max(1, y >> 1); fbs.desce.push(textura(x, y)); }
    fbs.sobe = fbs.desce.slice(0, 5).map(o => textura(o.w, o.h));
  }
}

// ---------------- Câmera (85 mm, sensor 36 mm, a 13,5 m) e luzes, iguais à cena do Blender ----------------
const DIST = 13.5, FOV = 2 * Math.atan(18 / 85);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
const olho = [0, -DIST, 0.8];
const fz = unit(sub(olho, [0, 0, 0])), fxv = unit(cruz([0, 0, 1], fz)), fy = cruz(fz, fxv);
const VISTA = new Float32Array([fxv[0], fy[0], fz[0], 0, fxv[1], fy[1], fz[1], 0, fxv[2], fy[2], fz[2], 0,
  -(fxv[0] * olho[0] + fxv[1] * olho[1] + fxv[2] * olho[2]), -(fy[0] * olho[0] + fy[1] * olho[1] + fy[2] * olho[2]), -(fz[0] * olho[0] + fz[1] * olho[1] + fz[2] * olho[2]), 1]);
const OLHO_MUNDO = new Float32Array([fxv[0], fxv[1], fxv[2], fy[0], fy[1], fy[2], fz[0], fz[1], fz[2]]);
const noOlho = p => [0, 1, 2].map(i => VISTA[i] * p[0] + VISTA[4 + i] * p[1] + VISTA[8 + i] * p[2] + VISTA[12 + i]);
const LUZES = [[-5, -6, 6], [6, 5, 3], [-6, 5, -2], [0, -5, -6]].map(noOlho);
const LUZ_POS = new Float32Array(LUZES.flat()), CENTRO = new Float32Array(noOlho([0, 0, 0]));
const ENERGIA = [2600, 3200, 1800, 350], DIST_L = [[-5, -6, 6], [6, 5, 3], [-6, 5, -2], [0, -5, -6]].map(p => Math.hypot(...p));
const INTENS = ENERGIA.map((e, i) => e / (4 * Math.PI * DIST_L[i] ** 2) * 1.35);
const PROJ = (() => { const t = 1 / Math.tan(FOV / 2), n = 9, f = 18; return new Float32Array([t, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); })();
function mult(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + l] * b[c * 4 + k]; o[c * 4 + l] = s; } return o; }
// rotação XYZ do Blender (R = Rz·Ry·Rx) com escala uniforme
function modelo(rx, ry, rz, esc) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  const m = [cz * cy, sz * cy, -sy, cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx];
  return new Float32Array([m[0] * esc, m[1] * esc, m[2] * esc, 0, m[3] * esc, m[4] * esc, m[5] * esc, 0, m[6] * esc, m[7] * esc, m[8] * esc, 0, 0, 0, 0, 1]);
}

// ---------------- Tamanho ----------------
let escalaForcada = 0, W = 0, H = 0, qualidade = 1;
function ajusta() {
  if (falhou) return;
  const dpr = escalaForcada || Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5) * qualidade;
  const w = Math.max(64, Math.round(nuvem.clientWidth * dpr)), h = Math.max(64, Math.round(nuvem.clientHeight * dpr));
  if (w === W && h === H) return;
  W = w; H = h; tela.width = w; tela.height = h; montaAlvos(w, h);
}

// ---------------- Desenho de um quadro ----------------
const suave = t => t * t * (3 - 2 * t);
const ease = u => 0.5 - 0.5 * Math.cos(Math.PI * u);
const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const sinal = b => (b % 2 ? 1 : -1);
// giro acumulado do grupo: meia volta por troca (alterna o sentido), contínuo em qualquer posição s
function giroZ(k, e) { let g = 0; for (let j = 0; j < k; j++) g += Math.PI * sinal(j + 1); return g + Math.PI * e * sinal(k + 1); }
const relogio = gl && gl.getExtension('EXT_disjoint_timer_query_webgl2');
const tempos = []; window.__nexoGpu = tempos; let consulta = null;
function quadro(s, tempo) {
  if (relogio && Q.has('gpu')) {
    if (consulta && gl.getQueryParameter(consulta, gl.QUERY_RESULT_AVAILABLE)) { tempos.push(gl.getQueryParameter(consulta, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(consulta); consulta = null; }
    if (!consulta) { consulta = gl.createQuery(); gl.beginQuery(relogio.TIME_ELAPSED_EXT, consulta); var medindo = true; }
  }
  const r_ = quadro_(s, tempo);
  if (typeof medindo !== 'undefined' && medindo) gl.endQuery(relogio.TIME_ELAPSED_EXT);
  return r_;
}
function quadro_(s, tempo) {
  const k = Math.min(Math.floor(s), 3), u = Math.min(1, s - k);
  const A = ETAPAS[k], B = ETAPAS[k + 1];
  const e = ease(u), meioG = Math.sin(Math.PI * e), lp = 2 * Math.PI * (tempo / 2);
  const fundo = lerp3(A.fundoL, B.fundoL, e), brilho = lerp3(A.brilhoL, B.brilhoL, e).map(c => c * (1 + 0.8 * meioG)), aro = lerp3(A.aroL, B.aroL, e);
  if (falhou) return fundo;
  ajusta();
  // 1) fundo + contas na cena HDR com MSAA
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbs.ms.f); gl.viewport(0, 0, W, H);
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.bindVertexArray(null);
  gl.useProgram(Pf.p); gl.uniform3fv(Pf.u.uFundo, fundo); gl.uniform3fv(Pf.u.uBrilho, brilho);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.useProgram(Pc.p); if (kLigado !== k) ligaFormas(k); else gl.bindVertexArray(vao);
  const M = modelo(0.10 * Math.sin(lp), 0.06 * Math.sin(lp), giroZ(k, e) + 0.22 * Math.sin(lp), 1 + 0.04 * meioG);
  gl.uniformMatrix4fv(Pc.u.uMV, false, mult(VISTA, M)); gl.uniformMatrix4fv(Pc.u.uP, false, PROJ);
  gl.uniform1f(Pc.u.uU, k === 3 && u >= 1 ? 1 : u); gl.uniform1f(Pc.u.uLp, lp);
  gl.uniform1f(Pc.u.uPix, H / (2 * Math.tan(FOV / 2))); gl.uniform1f(Pc.u.uEsc, 1 + 0.04 * meioG);
  gl.uniform3fv(Pc.u.uPalA, A.palL); gl.uniform3fv(Pc.u.uPalB, B.palL);
  const cores = new Float32Array(12);
  [[1, 1, 1], aro, aro, aro].forEach((c, i) => cores.set(c.map(x => x * INTENS[i]), i * 3));
  gl.uniform3fv(Pc.u.uLuzPos, LUZ_POS); gl.uniform3fv(Pc.u.uLuzCor, cores); gl.uniform3fv(Pc.u.uCentro, CENTRO);
  gl.uniformMatrix3fv(Pc.u.uOlhoMundo, false, OLHO_MUNDO);
  gl.drawArrays(gl.POINTS, 0, N);
  gl.bindVertexArray(null);
  gl.disable(gl.DEPTH_TEST);
  if (!hdr) {   // sem float: a cor já saiu pronta, só copia para a tela
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbs.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); return fundo;
  }
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbs.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fbs.cena.f);
  gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  // 2) bloom (limiar 1,2 como no compositor do Blender)
  gl.useProgram(Pb.p); let fonte = fbs.cena;
  fbs.desce.forEach((alvo, i) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, alvo.f); gl.viewport(0, 0, alvo.w, alvo.h);
    gl.bindTexture(gl.TEXTURE_2D, fonte.t); gl.uniform1i(Pb.u.uTex, 0);
    gl.uniform2f(Pb.u.uTexel, 1 / fonte.w, 1 / fonte.h); gl.uniform1f(Pb.u.uLimiar, i === 0 ? 1.2 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); fonte = alvo;
  });
  gl.useProgram(Ps.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = 4; i >= 0; i--) {
    const alvo = fbs.sobe[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, alvo.f); gl.viewport(0, 0, alvo.w, alvo.h);
    gl.disable(gl.BLEND);   // começa com o nível do mesmo tamanho...
    gl.bindTexture(gl.TEXTURE_2D, fbs.desce[i].t); gl.uniform2f(Ps.u.uTexel, 0.5 / fbs.desce[i].w, 0.5 / fbs.desce[i].h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);    // ...e soma o nível de baixo ampliado
    const de = i === 4 ? fbs.desce[5] : fbs.sobe[i + 1];
    gl.bindTexture(gl.TEXTURE_2D, de.t); gl.uniform2f(Ps.u.uTexel, 1 / de.w, 1 / de.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.disable(gl.BLEND);
  // 3) composição final com AgX
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
  gl.useProgram(Pfin.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbs.cena.t); gl.uniform1i(Pfin.u.uCena, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, fbs.sobe[0].t); gl.uniform1i(Pfin.u.uBloom, 1);
  gl.uniform1f(Pfin.u.uForca, 0.55 / 6);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.activeTexture(gl.TEXTURE0);
  return fundo;
}

// ---------------- Sem WebGL2: fotos de cada etapa (renderizadas no Blender) ----------------
const PASTA = mobile ? 'v/m/' : 'v/';
let fotos = null;
if (falhou) {
  tela.remove();
  fotos = [0, 1, 2, 3, 4].map(k => { const i = new Image(); i.alt = ''; i.src = PASTA + 'e' + k + '.webp'; nuvem.append(i); return i; });
  fotos[0].classList.add('ver'); fotos[0].decode().then(() => aviso.classList.add('fim'), () => aviso.classList.add('fim'));
  contador.textContent = 'Nexo';
}

// ---------------- Página ----------------
const roteiro = [{ x: 0, y: 0 }, { x: -21, y: 0 }, { x: 21, y: 0 }, { x: -21, y: 0 }, { x: 0, y: -15 }];   // x em vw, y em vh
const gigante = document.getElementById('gigante'), seta = document.getElementById('seta');
const marcas = [...document.querySelectorAll('.barra i')];
const heroTextos = [...document.querySelectorAll('.hero > *')];
const raiz = document.documentElement.style;
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
let alvo = 0, s = 0, vel = 0;
// A forma troca assim que a seção seguinte ocupa 25% da tela, e a troca anda sozinha até o fim
// (com a roda do mouse a página para no meio do caminho; a forma nunca fica "misturada").
addEventListener('scroll', () => { alvo = lim(Math.floor(scrollY / innerHeight + 0.75), 0, 4); }, { passive: true });
const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visivel')), { threshold: .3 });
document.querySelectorAll('.aparece').forEach(el => io.observe(el));
let mx = 0, my = 0, px = 0, py = 0;
addEventListener('pointermove', ev => { if (ev.pointerType === 'touch') return; mx = ev.clientX / innerWidth - .5; my = ev.clientY / innerHeight - .5; }, { passive: true });

const DURACAO = 1.6;   // segundos por troca de forma
let ultimo = performance.now(), corAtual = '', acentoAtual = '', fotoAtual = 0;
function laco() {
  const agora = window.__tempo ?? performance.now();
  const dt = window.__gravando ? 1 / 60 : Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora;
  if (!window.__gravando) {
    // velocidade suave (acelera e freia), mais rápida quando pula várias etapas
    const falta = alvo - s, teto = (Math.abs(falta) > 1.2 ? 2 : 1) / DURACAO;
    const desejada = Math.sign(falta) * Math.min(teto, Math.abs(falta) * 3.2);
    vel += (desejada - vel) * (1 - Math.exp(-dt * 7));
    s += vel * dt;
    if (Math.abs(alvo - s) < 0.0005 && Math.abs(vel) < 0.01) { s = alvo; vel = 0; }
    s = lim(s, 0, 4);
  }
  window.__nexoS = s; const fundo = quadro(s, agora / 1000);
  const i = Math.min(Math.floor(s), 3), f = s - i, g = suave(lim(f / 0.6, 0, 1));   // chega ao lado antes do texto aparecer
  const cor = `rgb(${agxJS(fundo)})`;
  if (cor !== corAtual) { corAtual = cor; document.body.style.background = cor; raiz.setProperty('--fundo', cor); }
  const acento = ETAPAS[Math.round(s)].acento;
  if (acento !== acentoAtual) { acentoAtual = acento; raiz.setProperty('--acento', acento); }
  if (fotos && Math.round(s) !== fotoAtual) { fotos[fotoAtual].classList.remove('ver'); fotoAtual = Math.round(s); fotos[fotoAtual].classList.add('ver'); }
  const kk = 1 - Math.exp(-dt * 4); px += (mx - px) * kk; py += (my - py) * kk;
  const larga = !estreito.matches;
  const x = larga ? roteiro[i].x + (roteiro[i + 1].x - roteiro[i].x) * g : 0;
  const y = larga ? roteiro[i].y + (roteiro[i + 1].y - roteiro[i].y) * g : 0;
  const tx = x * innerWidth / 100 + px * -22, ty = y * innerHeight / 100 + py * -14 + Math.sin(agora / 1400) * 5;
  nuvem.style.transform = `translate(calc(-50% + ${tx.toFixed(1)}px), calc(-50% + ${ty.toFixed(1)}px))`;
  const abertura = 1 - suave(lim(s / 0.6, 0, 1));
  gigante.style.opacity = abertura; gigante.style.transform = `translateY(${(1 - abertura) * -40}px)`;
  seta.style.opacity = abertura; contador.style.opacity = 0.4 + 0.6 * abertura;
  heroTextos.forEach(el => el.style.opacity = el.classList.contains('visivel') || window.__gravando ? Math.max(0, 1 - lim(scrollY / innerHeight, 0, 1) * 2.4) : '');
  marcas.forEach((m, n) => m.classList.toggle('ativo', n === Math.round(s)));
  if (!window.__gravando) requestAnimationFrame(laco);
}
if (!falhou) { ajusta(); addEventListener('resize', ajusta); }
laco();
if (!falhou) requestAnimationFrame(() => aviso.classList.add('fim'));

// gravação do vídeo de demonstração, quadro a quadro
window.__quadrosProntos = () => true;
window.__desenharEm = (posRolagem, tempoMs, cursorX, cursorY) => {
  if (!window.__gravando) { escalaForcada = 2; ajusta(); }
  window.__gravando = true; window.__tempo = tempoMs; document.body.classList.add('gravando');
  scrollTo(0, posRolagem * innerHeight); alvo = s = lim(posRolagem, 0, 4);
  if (cursorX !== undefined) { mx = cursorX / innerWidth - .5; my = cursorY / innerHeight - .5; }
  laco();
};
})();
