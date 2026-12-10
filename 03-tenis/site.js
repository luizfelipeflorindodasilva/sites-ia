// Passo Ar 01 · edição de estúdio
// Tudo o que aparece do tênis são quadros renderizados em Blender Cycles (fundo transparente + sombra real).
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const GRAVANDO = /gravar/.test(location.search);
  if (GRAVANDO) { document.documentElement.classList.add('gravando'); document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager'); }

  const CORES = [
    { id: 'oliva', nome: 'Oliva', cod: 'OLV', a: '#56553a', b: '#efeae0', desc: 'Camurça oliva, entressola osso', fora: [44] },
    { id: 'carvao', nome: 'Carvão', cod: 'CRV', a: '#2a2a2d', b: '#4a4a50', desc: 'Camurça carvão, entressola grafite', fora: [37] },
    { id: 'marinho', nome: 'Marinho', cod: 'MAR', a: '#263349', b: '#efede6', desc: 'Camurça marinho, entressola osso', fora: [43, 44] },
    { id: 'areia', nome: 'Areia', cod: 'ARE', a: '#b39066', b: '#efe3cd', desc: 'Camurça areia, entressola creme', fora: [] },
    { id: 'bordo', nome: 'Bordô', cod: 'BRD', a: '#5a1c25', b: '#efe9df', desc: 'Camurça bordô, entressola osso', fora: [37, 44] },
    { id: 'terracota', nome: 'Terracota', cod: 'TRC', a: '#9a4a2b', b: '#f0e6d6', desc: 'Camurça terracota, entressola creme', fora: [38] },
    { id: 'nevoa', nome: 'Névoa', cod: 'NEV', a: '#a9aeb1', b: '#f4f4f2', desc: 'Camurça névoa, entressola branca', fora: [44] },
    { id: 'mostarda', nome: 'Mostarda', cod: 'MST', a: '#a57a2a', b: '#f1e8d4', desc: 'Camurça mostarda, entressola creme', fora: [37, 38] },
  ];
  const NF = 150, NG = 36;
  const movel = Math.min(innerWidth, innerHeight * 1.78) * Math.min(devicePixelRatio || 1, 2) < 1200;
  const pasta = movel ? 'r/filme-m/' : 'r/filme/';

  const carrega = src => new Promise(ok => { const im = new Image(); im.decoding = 'async'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
  async function lote(srcs, cada, par = 8) {
    const out = new Array(srcs.length); let i = 0, feitos = 0;
    await Promise.all(Array.from({ length: par }, async () => {
      while (i < srcs.length) { const k = i++; out[k] = await carrega(srcs[k]); cada && cada(++feitos / srcs.length); }
    }));
    return out;
  }

  // ---------- canvas com o melhor encaixe ----------
  function prepara(cv) {
    const ctx = cv.getContext('2d');
    const ajusta = () => { const r = cv.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2); cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); };
    ajusta(); addEventListener('resize', ajusta);
    return { cv, ctx, ajusta };
  }
  function desenha(T, a, b, t, opt = {}) {
    const { cv, ctx } = T, cw = cv.width, ch = cv.height;
    ctx.clearRect(0, 0, cw, ch);
    const im = a || b; if (!im) return;
    const iw = im.naturalWidth, ih = im.naturalHeight;
    let s = Math.min(cw / iw, ch / ih);                          // cabe inteiro
    if (cw / ch < 1) s = (cw / iw) * (opt.retrato || 1.5);       // retrato: amplia e corta as laterais
    else s *= opt.zoom || 1;
    const k = opt.cheio || 0;                                     // closes: abre para tela cheia
    if (k) s += (Math.max(cw / iw, ch / ih) - s) * k;
    const cx = (opt.cx ?? .5) + (.5 - (opt.cx ?? .5)) * k, cy = (opt.cy ?? .5) + (.5 - (opt.cy ?? .5)) * k;
    const w = iw * s, h = ih * s, x = cw * cx - w / 2, y = ch * cy - h / 2;
    if (a) { ctx.globalAlpha = 1; ctx.drawImage(a, x, y, w, h); }
    if (b && t > .002) { ctx.globalAlpha = t; ctx.drawImage(b, x, y, w, h); }
    ctx.globalAlpha = 1;
    // bordas do quadro somem aos poucos (a sombra do chão não termina num corte)
    const f = Math.min(w, h) * .12 * (1 - k); ctx.globalCompositeOperation = 'destination-out';
    const borda = (x0, y0, x1, y1, rx, ry, rw, rh) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); };
    borda(x, 0, x + f, 0, x - 2, y - 2, f + 2, h + 4); borda(x + w, 0, x + w - f, 0, x + w - f, y - 2, f + 2, h + 4);
    borda(0, y, 0, y + f, x - 2, y - 2, w + 4, f + 2); borda(0, y + h, 0, y + h - f, x - 2, y + h - f, w + 4, f + 2);
    ctx.globalCompositeOperation = 'source-over';
    // véu escuro do lado do texto, só quando a imagem ocupa a tela
    if (k > .01 && opt.texto) {
      const g = opt.texto === 'baixo' ? ctx.createLinearGradient(0, ch, 0, ch * .35)
        : opt.texto === 'esq' ? ctx.createLinearGradient(0, 0, cw * .62, 0) : ctx.createLinearGradient(cw, 0, cw * .38, 0);
      g.addColorStop(0, `rgba(14,13,11,${.82 * k})`); g.addColorStop(.55, `rgba(14,13,11,${.35 * k})`); g.addColorStop(1, 'rgba(14,13,11,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      const v = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .45, cw / 2, ch / 2, Math.max(cw, ch) * .75);
      v.addColorStop(0, 'rgba(14,13,11,0)'); v.addColorStop(1, `rgba(14,13,11,${.45 * k})`); ctx.fillStyle = v; ctx.fillRect(0, 0, cw, ch);
    }
  }
  // quanto do filme está em close (0 = tênis inteiro, 1 = tela cheia)
  const cheioEm = i => { const ss = (a, b, x) => { const t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }; return ss(22, 36, i) * (1 - ss(116, 132, i)); };
  // posição do tênis em cada capítulo do filme (x do centro), para o texto nunca ficar por cima dele
  const LADO = [[0, .62], [.17, .62], [.37, .4], [.56, .4], [.57, .62], [.79, .62], [.8, .5], [1, .5]];
  const ladoEm = p => { for (let i = 0; i < LADO.length - 1; i++) { const [a0, v0] = LADO[i], [a1, v1] = LADO[i + 1]; if (p <= a1) { const t = lim((p - a0) / (a1 - a0 || 1), 0, 1); return v0 + (v1 - v0) * t * t * (3 - 2 * t); } } return .5; };

  // quadro ainda não chegou: usa o mais próximo já carregado
  const perto = (q, i) => { for (let d = 0; d < q.length; d++) { if (q[i - d]) return q[i - d]; if (q[i + d]) return q[i + d]; } return null; };
  // ---------- abertura ----------
  const intro = $('#intro'), pct = $('#intro-pct'), linha = $('#intro-linha');
  let quadros = [];
  const fontes = Array.from({ length: NF }, (_, i) => `${pasta}f${String(i).padStart(3, '0')}.webp`);
  const pronto = lote(fontes, p => { pct.textContent = String(Math.round(p * 100)).padStart(3, '0'); linha.style.transform = `scaleX(${p})`; }).then(q => { quadros = q; });
  Promise.race([pronto, new Promise(r => setTimeout(r, 15000))]).then(() => {
    setTimeout(() => { intro.classList.add('saiu'); document.body.classList.add('abriu'); }, GRAVANDO ? 0 : 350);
    trocaCor(0, true);
  });

  // ---------- 01 filme ----------
  const TF = prepara($('#tela-filme')), secF = $('#filme'), caps = $$('.cap'), gig = $('#gigante');
  const qTxt = $('#quadro'), barra = $('#trilho-barra');
  let pF = 0, pFalvo = 0, ultimoF = -1;
  function progresso(sec) { const r = sec.getBoundingClientRect(); return lim(-r.top / (r.height - innerHeight), 0, 1); }

  // ---------- 02 detalhes ----------
  const secD = $('#detalhes'), faixa = $('#faixa'), paineis = $$('.painel'), detN = $('#det-n');
  let pD = 0;

  // ---------- 03 comparação ----------
  const comp = $('#compara');
  let arrastaComp = false;
  const moveComp = e => { const r = comp.getBoundingClientRect(); comp.style.setProperty('--x', lim((e.clientX - r.left) / r.width * 100, 2, 98) + '%'); };
  comp.addEventListener('pointerdown', e => { arrastaComp = true; comp.setPointerCapture(e.pointerId); moveComp(e); });
  comp.addEventListener('pointermove', e => arrastaComp && moveComp(e));
  comp.addEventListener('pointerup', () => arrastaComp = false);

  // ---------- 04 atelier ----------
  const TG = prepara($('#tela-giro')), giro = $('#giro'), graus = $('#giro-graus'), cargaG = $('#giro-carga');
  const cache = {}; let atual = null, anterior = null, fade = 1, gi = 0, gv = 0, ultimoToque = -1e9, pegando = false, gx = 0;
  const nome = $('#nome-cor'), cod = $('#cod-cor'), desc = $('#cor-desc'), amostras = $('#amostras'), tams = $('#tamanhos');
  CORES.forEach((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.setProperty('--a', c.a); b.style.setProperty('--b', c.b);
    b.setAttribute('aria-label', c.nome); b.title = c.nome; b.onclick = () => trocaCor(i); amostras.appendChild(b);
  });
  let tamanho = null, corI = 0;
  function montaTamanhos() {
    tams.innerHTML = '';
    for (let n = 37; n <= 44; n++) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = n;
      b.disabled = CORES[corI].fora.includes(n); if (b.disabled) b.title = 'Esgotado nesta cor';
      if (n === tamanho && !b.disabled) b.classList.add('ativo');
      b.onclick = () => { tamanho = n; $$('button', tams).forEach(x => x.classList.toggle('ativo', x === b)); };
      tams.appendChild(b);
    }
    if (tamanho && CORES[corI].fora.includes(tamanho)) tamanho = null;
  }
  async function trocaCor(i, primeira) {
    corI = i; const c = CORES[i];
    $$('button', amostras).forEach((b, k) => b.classList.toggle('ativo', k === i));
    document.documentElement.style.setProperty('--acento', c.a);
    nome.classList.add('troca');
    setTimeout(() => { nome.textContent = c.nome; cod.textContent = 'AR01-' + c.cod; desc.textContent = c.desc; nome.classList.remove('troca'); }, primeira ? 0 : 320);
    montaTamanhos();
    if (!cache[c.id]) {
      const bt = $$('button', amostras)[i], gir = document.createElement('i'); gir.className = 'carga'; bt.appendChild(gir);
      cargaG.style.opacity = 1;
      cache[c.id] = await lote(Array.from({ length: NG }, (_, k) => `r/giro/${c.id}/g${String(k).padStart(2, '0')}.webp`), p => cargaG.style.width = p * 100 + '%', 6);
      gir.remove(); cargaG.style.opacity = 0; setTimeout(() => cargaG.style.width = 0, 600);
      if (corI !== i) return;
    }
    anterior = atual; atual = cache[c.id]; fade = anterior ? 0 : 1;
    if (!primeira) setTimeout(() => { // pré-carrega a vizinha
      const v = CORES[(i + 1) % CORES.length]; if (!cache[v.id]) lote(Array.from({ length: NG }, (_, k) => `r/giro/${v.id}/g${String(k).padStart(2, '0')}.webp`), null, 3).then(q => cache[v.id] = cache[v.id] || q);
    }, 800);
  }
  giro.addEventListener('pointerdown', e => { pegando = true; gx = e.clientX; gv = 0; giro.classList.add('pegando'); giro.setPointerCapture(e.pointerId); ultimoToque = performance.now(); });
  giro.addEventListener('pointermove', e => { if (!pegando) return; const dx = e.clientX - gx; gx = e.clientX; const d = -dx / 14; gi += d; gv = d; ultimoToque = performance.now(); });
  const solta = () => { pegando = false; giro.classList.remove('pegando'); ultimoToque = performance.now(); };
  giro.addEventListener('pointerup', solta); giro.addEventListener('pointercancel', solta);

  const toast = $('#toast'), sacola = $('#sacola'); let nSacola = 0, tt;
  const avisa = (txt) => { toast.innerHTML = `<i></i>${txt}`; toast.classList.add('ver'); clearTimeout(tt); tt = setTimeout(() => toast.classList.remove('ver'), 2600); };
  $('#reservar').onclick = () => {
    if (!tamanho) { avisa('Escolha um tamanho primeiro'); tams.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 380 }); return; }
    nSacola++; sacola.textContent = `(${nSacola})`; const s = sacola.parentElement; s.classList.remove('pulo'); void s.offsetWidth; s.classList.add('pulo');
    avisa(`Reservado · Ar 01 ${CORES[corI].nome} · ${tamanho}`);
  };

  // ---------- letreiro ----------
  const let_ = $('#letreiro');
  const um = CORES.map(c => `<span style="--c:${c.a}">${c.nome}</span>`).join('');
  let_.innerHTML = um + um + um;
  let lx = 0, ultimoY = scrollY;

  // ---------- textos que sobem ----------
  function quebra(el) {
    const anda = n => {
      [...n.childNodes].forEach(f => {
        if (f.nodeType === 3) {
          const frag = document.createDocumentFragment();
          f.textContent.split(/(\s+)/).forEach(w => {
            if (!w) return; if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            const o = document.createElement('span'); o.className = 'sobe'; const d = document.createElement('span'); d.textContent = w; o.appendChild(d); frag.appendChild(o);
          });
          f.replaceWith(frag);
        } else if (f.nodeType === 1 && f.tagName !== 'BR') anda(f);
      });
    };
    anda(el);
    $$('.sobe > span', el).forEach((s, i) => s.style.transitionDelay = i * 45 + 'ms');
  }
  $$('.mat-txt h2, .painel-txt h3, .ficha .micro, .rodape .marca').forEach(quebra);
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visivel'); } }), { threshold: .25 });
  $$('.mat-txt, .painel-txt, .ficha, .rodape').forEach(e => io.observe(e));

  // ---------- cursor ----------
  const cur = $('#cursor'), curT = $('#cursor-txt'); let mx = -100, my = -100, cx = -100, cy = -100;
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; });
  const rotulos = [[giro, 'Girar'], [comp, 'Arrastar']];
  rotulos.forEach(([el, t]) => { el.addEventListener('pointerenter', () => { cur.classList.add('grande'); curT.textContent = t; }); el.addEventListener('pointerleave', () => cur.classList.remove('grande')); });

  // ---------- topo claro/escuro e item ativo ----------
  const topo = $('.topo'), escuros = [secD, $('.rodape')], links = $$('.topo nav a');
  const alvos = links.map(a => $(a.getAttribute('href')));

  // ---------- laço principal ----------
  let tempoG = null;
  function passo() {
    // filme
    pFalvo = progresso(secF); pF += (pFalvo - pF) * (GRAVANDO ? 1 : .12);
    const f = pF * (NF - 1), i0 = Math.floor(f), fr = f - i0;
    const chave = Math.round(f * 20);
    if (quadros.length && (chave !== ultimoF || TF.sujo)) {
      const lar = TF.cv.width / TF.cv.height > 1.25;
      const k = cheioEm(f), lx = ladoEm(pF);
      desenha(TF, perto(quadros, i0), quadros[Math.min(i0 + 1, NF - 1)], fr, lar ? { zoom: .64, cx: lx, cy: .42, cheio: k, texto: lx > .5 ? 'esq' : 'dir' } : { zoom: .98, cx: .5, cy: .36, retrato: 1.35, cheio: k, texto: 'baixo' }); ultimoF = chave; TF.sujo = false;
      secF.classList.toggle('noite', k > .5); gig.style.opacity = 1 - k;
      qTxt.textContent = 'f ' + String(i0).padStart(3, '0'); barra.style.transform = `scaleY(${pF})`;
      gig.style.transform = `translate(calc(-50% + ${(0.5 - pF) * 26}vw), -54%)`;
      caps.forEach(c => c.classList.toggle('ativo', pF >= +c.dataset.de && pF < +c.dataset.ate));
    }
    // detalhes
    const q = progresso(secD); pD += (q - pD) * (GRAVANDO ? 1 : .1);
    faixa.style.transform = `translate3d(${-pD * (paineis.length - 1) * 100}vw,0,0)`;
    const k = Math.round(pD * (paineis.length - 1));
    detN.textContent = `0${k + 1} / 0${paineis.length}`;
    paineis.forEach((p, j) => Math.abs(j - pD * (paineis.length - 1)) < .6 && p.classList.add('visto'));
    // giro
    if (atual) {
      const parado = !pegando && performance.now() - ultimoToque > 2200;
      if (GRAVANDO && tempoG != null) gi = tempoG / 1000 * 2.6;
      else if (!pegando) { gi += gv; gv *= .93; if (parado) gi += .045; }
      if (fade < 1) fade = Math.min(1, fade + (GRAVANDO ? .06 : .045));
      const g = ((gi % NG) + NG) % NG, j0 = Math.floor(g), jf = g - j0, j1 = (j0 + 1) % NG;
      const r = TG.cv.getBoundingClientRect();
      if (r.bottom > 0 && r.top < innerHeight) {
        const { ctx } = TG;
        desenha(TG, atual[j0], atual[j1], jf, { zoom: .92, retrato: 1.3, cy: .5 });
        if (anterior && fade < 1) {
          // dissolve da cor anterior por cima
          ctx.globalAlpha = 1 - fade; const tmp = TG.tmp || (TG.tmp = document.createElement('canvas'));
          tmp.width = TG.cv.width; tmp.height = TG.cv.height; desenha({ cv: tmp, ctx: tmp.getContext('2d') }, anterior[j0], anterior[j1], jf, { zoom: .92, retrato: 1.3, cy: .5 });
          ctx.globalAlpha = 1 - fade; ctx.drawImage(tmp, 0, 0); ctx.globalAlpha = 1;
        }
      }
      graus.textContent = String(Math.round(g * 10 + 150) % 360).padStart(3, '0') + '°';
    }
    // letreiro
    const v = scrollY - ultimoY; ultimoY = scrollY; lx -= 0.6 + Math.abs(v) * .25;
    const w = let_.scrollWidth / 3; if (-lx > w) lx += w; let_.style.transform = `translate3d(${lx}px,0,0)`;
    // cursor
    cx += (mx - cx) * .2; cy += (my - cy) * .2; cur.style.transform = `translate3d(${cx}px,${cy}px,0)`;
    // topo
    const escuro = escuros.some(s => { const r = s.getBoundingClientRect(); return r.top < 40 && r.bottom > 40; });
    topo.classList.toggle('escuro', escuro || secF.classList.contains('noite'));
    let aqui = -1; alvos.forEach((s, j) => { const r = s.getBoundingClientRect(); if (r.top < innerHeight * .5) aqui = j; });
    links.forEach((a, j) => a.classList.toggle('aqui', j === aqui));
  }
  function quadro() { passo(); requestAnimationFrame(quadro); }
  addEventListener('resize', () => { TF.sujo = true; });
  if (!GRAVANDO) requestAnimationFrame(quadro);
  // gravação quadro a quadro (ferramentas/gravar_demo.py): pos em alturas de tela
  window.__desenharEm = (pos, ms) => { scrollTo(0, pos * innerHeight); tempoG = ms; passo(); };
  window.__quadrosProntos = () => quadros.length === NF && quadros.every(Boolean) && !!atual && [...document.images].every(i => i.complete && i.naturalWidth);
  window.__passo = { CORES, trocaCor: i => trocaCor(i) };
})();
