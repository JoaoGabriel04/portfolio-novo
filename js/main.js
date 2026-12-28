import * as THREE from 'three';
import { criarNuvem } from './particulas.js';
import { convidar, aoEntrar } from './entrada.js';

const IDS = ['rosto', 'origem', 'formacao', 'projetos', 'proximo'];
const DURACAO = { rosto: 8, origem: 5, formacao: 5.5, projetos: 13, proximo: 3.5 };   // segundos, sem contar as passagens
const PASSAGEM = 1.8;            // o texto antigo sai, o prompt novo se escreve e só então a nuvem obedece
const TROCA = 0.25;              // momento da passagem em que a cena nova assume
const DIGITAR = 1.1;             // segundos para o prompt se escrever
const FIM = IDS.length - 1;

const $ = s => document.querySelector(s), raiz = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const leve = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const mix = THREE.MathUtils.lerp, limitar = THREE.MathUtils.clamp, suave = THREE.MathUtils.smoothstep;

/* carregamento */
let pct = window.pct0 ?? 0, alvoPct = Math.max(0.05, pct);   // continua de onde a página parou
window.pct0 = null;
(function contar() {
  pct = Math.min(alvoPct, pct + Math.max((alvoPct - pct) * 0.1, 0.006));
  $('#pct').textContent = Math.floor(pct * 100) + '%';
  $('#barra').style.setProperty('--pct', pct);
  if (pct < 1) return requestAnimationFrame(contar);
  convidar();
})();
const passo = v => { alvoPct = Math.max(alvoPct, v); };

let comecar = () => {};
aoEntrar(() => { raiz.classList.remove('presa'); comecar(); });

iniciar().catch(e => { console.error(e); raiz.classList.remove('tem3d', 'guiada'); $('#palco').hidden = true; }).finally(() => passo(1));

async function iniciar() {
  const renderer = new THREE.WebGLRenderer({ canvas: $('#palco'), antialias: false, powerPreference: 'high-performance' });
  let nitidez = Math.min(devicePixelRatio, 2), lentos = 0;
  renderer.setClearColor('#0B0607');
  const mundo = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);
  const n = leve ? 18000 : 60000, nuvem = criarNuvem(n);
  mundo.add(nuvem.pontos);
  passo(0.25);

  const texturas = new THREE.TextureLoader();
  const carregar = { textura: url => texturas.loadAsync(url), json: url => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); }) };
  const cenas = await Promise.all(IDS.map(async (id, i) => {
    const mod = await import(`./formas/${id}.js`), grupo = new THREE.Group();
    mundo.add(grupo);
    const formas = (await mod.formas({ n, grupo, carregar, leve })).map(nuvem.preparar);
    passo(0.25 + 0.55 * (i + 1) / IDS.length);
    const secao = document.getElementById(id === 'projetos' ? 'projetos-cena' : id), letras = secao.querySelector('.prompt span');
    return { id, mod, grupo, formas, secao, letras, total: letras.textContent.length, resto: [...secao.querySelectorAll('.texto > :not(.prompt, .passos)')], passos: [...secao.querySelectorAll('.passo')] };
  }));

  function medir() {
    const w = innerWidth, h = innerHeight, largo = w > 760 || w > h;
    renderer.setPixelRatio(nitidez);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = largo ? 35 : 46;
    // a forma fica à direita do texto na tela larga e acima dele no celular
    if (largo) camera.setViewOffset(w, h, -w * 0.21, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    nuvem.u.tamanho.value = h * nitidez * (largo ? .021 : .024);
  }
  addEventListener('resize', medir);
  medir();

  const ponteiro = { x: 0, y: 0 }, mira = { x: 0, y: 0 }, raio = new THREE.Vector3();
  let forca = 0, toque = false;
  const apontar = e => { mira.x = e.clientX / innerWidth * 2 - 1; mira.y = e.clientY / innerHeight * 2 - 1; forca = 1; toque = e.pointerType === 'touch'; };
  if (!calm) { addEventListener('pointermove', apontar, { passive: true }); addEventListener('pointerdown', apontar, { passive: true }); }

  /* ritmo: um arrasto, uma seção, a qualquer hora. A troca acompanha o dedo; ao soltar, completa ou volta.
     A cena toca do começo ao chegar (cabeca, 0..1) e depois segue viva (vivo, em segundos).
     A história ocupa o topo da página; a página comum rola normalmente abaixo dela. */
  let indice = 0, cabeca = 0, vivo = 0, deNovo = false, passagem = null, fila = 0, chegou = 0, ultimo = 0, tempo = 0;
  const noTopo = () => scrollY < 2, contada = () => indice === FIM && !passagem;
  let dono = null;   // cada toque pertence inteiro à história ou à página

  function ficar(i, c = 0) { indice = i; cabeca = c; vivo = fila = 0; deNovo = false; passagem = null; }
  function avancar(dt) {
    if (calm) { ficar(limitar(Math.round(scrollY / innerHeight), 0, FIM), 1); return; }
    if (passagem) {
      const p = passagem;
      if (p.presa) p.t = mix(p.t, p.meta, 1 - Math.exp(-20 * dt));
      else p.t += p.desiste ? -dt * .6 : dt / PASSAGEM;
      if (p.t >= 1) { const f = fila; ficar(p.para); fila = f; chegou = performance.now(); }
      else if (p.t < 0) passagem = null;
    } else if (fila) passa(fila);
    else if (cabeca < 1) cabeca = Math.min(1, cabeca + dt / DURACAO[IDS[indice]]);
    else if (cenas[indice].mod.ciclo) { cabeca = 0; deNovo = true; }
    else vivo += dt;
  }
  const trocar = (para, dir, presa = false) => { passagem = { para, dir, presa, t: 0, meta: 0 }; };
  function passa(dir) {
    fila = passagem ? dir : 0;   // arrastou durante uma troca: a próxima vem em seguida
    if (fila) return;
    if (dir > 0 && indice === FIM) irPara('#projetos');
    else if (cenas[indice + dir]) trocar(indice + dir, dir);
  }
  // o arrasto, com o dedo ou com o mouse
  let pegou = null, quando = 0;
  function pega(y) { pegou = y; quando = performance.now(); }
  function puxa(y) {
    if (pegou === null || (passagem && !passagem.presa)) return;
    const d = pegou - y, dir = Math.sign(d), quanto = Math.min(1, Math.abs(d) / (innerHeight * .4));
    if (Math.abs(d) < 6 || !cenas[indice + dir]) { if (passagem) passagem.meta = 0; return; }
    if (passagem?.dir !== dir) trocar(indice + dir, dir, true);
    passagem.meta = quanto * (TROCA - .01);
    if (quanto === 1) larga(y);   // arrastou bastante: não precisa soltar
  }
  function larga(y) {
    if (pegou === null) return;
    const d = pegou - y, tamanho = Math.abs(d), vale = tamanho > innerHeight * .12 || (tamanho > 24 && tamanho / (performance.now() - quando) > .35);
    pegou = null;
    if (passagem?.presa) { passagem.presa = false; passagem.desiste = !vale || Math.sign(d) !== passagem.dir; }
    else if (vale) passa(Math.sign(d));
  }
  // um giro da roda, uma seção; devolve true quando o giro é da história, e não da página
  function girar(dir) {
    const agora = performance.now(), novo = agora - ultimo > 250;
    ultimo = agora;
    if (!noTopo() || (dir < 0 && !indice && !passagem)) return false;
    if (dir > 0 && contada()) return !(agora - chegou > 2500 || (novo && agora - chegou > 500));   // a roda que já vinha girando não pula o fim
    if (!passagem && (novo || agora - chegou > 2500)) passa(dir);
    return true;
  }
  let destino = null, lugar = 0;   // página comum: a roda marca o destino e a página desliza até ele
  function deslizar(dt) {
    if (destino === null) return;
    if (Math.abs(scrollY - lugar) > 2) { destino = null; return; }   // outra coisa moveu a página
    lugar = mix(lugar, destino, 1 - Math.exp(-8 * dt));
    if (Math.abs(destino - lugar) < .5) lugar = destino;
    scrollTo({ top: lugar, behavior: 'instant' });
    if (lugar === destino) destino = null;
  }
  function irPara(hash) {
    destino = dono = pegou = null;
    const alvo = $(hash), i = cenas.findIndex(c => c.secao === alvo);
    if (!alvo) return;
    history.replaceState(null, '', hash);
    if (i < 0) { ficar(FIM, 1); alvo.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); alvo.tabIndex = -1; alvo.focus({ preventScroll: true }); return; }
    scrollTo({ top: 0, behavior: 'smooth' });
    if (calm) return;
    if (i === indice) ficar(i); else { fila = 0; trocar(i, Math.sign(i - indice)); }
  }

  function ouvir() {
    addEventListener('wheel', e => {
      if (e.ctrlKey) return;
      if (!destino) {   // enquanto a página desliza, a roda é dela
        if (Math.abs(e.deltaY) > 3) { if (girar(Math.sign(e.deltaY))) return e.preventDefault(); }
        else if (noTopo()) return;
      }
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (destino === null) destino = lugar = scrollY;
      destino = limitar(destino + e.deltaY * [1, 40, innerHeight][e.deltaMode], 0, raiz.scrollHeight - innerHeight);
    }, { passive: false });
    for (const tipo of ['keydown', 'pointerdown', 'touchstart']) addEventListener(tipo, () => { destino = dono = null; }, { passive: true });
    let y0 = 0;
    addEventListener('touchstart', e => { if (e.touches.length > 1) return larga(pegou); pega(y0 = e.touches[0].clientY); dono = !noTopo() ? 'pagina' : contada() ? null : 'historia'; }, { passive: true });
    addEventListener('touchmove', e => {
      if (e.touches.length > 1 || dono === 'pagina') return;
      const d = y0 - e.touches[0].clientY;
      if (!dono) {
        if (!d) return;
        dono = d > 0 ? 'pagina' : 'historia';   // decide já no primeiro movimento: depois dele o navegador não devolve a rolagem
        if (dono === 'pagina') { pegou = null; return; }
      }
      if (e.cancelable) e.preventDefault();
      puxa(e.touches[0].clientY);
    }, { passive: false });
    addEventListener('touchend', e => { if (dono === 'historia') larga(e.changedTouches[0].clientY); else pegou = null; });
    for (const tipo of ['touchcancel', 'blur']) addEventListener(tipo, () => larga(pegou));
    addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0 && noTopo() && !e.target.closest('a, button')) pega(e.clientY); });
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') puxa(e.clientY); });
    addEventListener('pointerup', e => { if (e.pointerType === 'mouse') larga(e.clientY); });
    addEventListener('keydown', e => {
      if (e.target.closest('input, textarea') || (e.key === ' ' && e.target.closest('a, button'))) return;
      const dir = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (!dir || !noTopo() || (dir > 0 && contada()) || (dir < 0 && !indice && !passagem)) return;
      e.preventDefault();
      if (!e.repeat) passa(dir);
    });
    $('#dica').onclick = () => { if (contada()) irPara('#projetos'); else { scrollTo(0, 0); passa(1); } };
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    irPara(a.hash);
  });

  /* que formas estão em cena agora */
  function formasAgora() {
    const { formas, id } = cenas[indice], k = formas.findLastIndex(f => f.de <= cabeca), f = formas[k];
    const antes = formas[k - 1] ?? (deNovo ? formas.at(-1) : f), m = limitar((cabeca - f.de) * DURACAO[id] / (f.leva ?? 1.6), 0, 1);
    if (!passagem) return [antes, f, m];
    // saiu no meio de uma transformação: ela vai para o lado mais perto, e só então a nuvem segue para a cena nova
    const { para, t } = passagem, perto = Math.round(m);
    return t < .42 ? [antes, f, mix(m, perto, suave(t, 0, .4))] : [perto ? f : antes, cenas[para].formas[0], suave(t, .42, 1)];
  }

  function desenhar(dt) {
    tempo += dt;
    const [a, b, m] = formasAgora();
    nuvem.mostrar(a, b, m);
    const t = passagem?.t ?? 0, meio = passagem && t >= TROCA, atual = meio ? passagem.para : indice, local = meio ? 0 : cabeca;
    const presenca = !passagem ? 1 : meio ? suave(t, TROCA, TROCA + .1) : 1 - suave(t, 0, TROCA - .02);
    let densidade = 1;
    cenas.forEach((c, i) => {
      const aqui = i === atual;
      c.grupo.visible = aqui;
      c.secao.style.visibility = calm || aqui ? 'visible' : 'hidden';
      if (!aqui) return;
      densidade = c.mod.update?.({ local, presenca, pointer: ponteiro, dt, tempo, calm })?.nuvem ?? 1;
      if (calm) return;
      const s = deNovo && !meio ? 99 : local * DURACAO[c.id];   // na segunda volta, só os passos se repetem
      const escrita = i === 0 ? s / DIGITAR : meio ? (t - TROCA - .04) / .42 : 1;
      c.letras.style.setProperty('--letras', Math.floor(limitar(escrita, 0, 1) * c.total));
      c.secao.style.opacity = presenca;
      c.resto.forEach((el, k) => {
        const inicio = (i ? .1 : 2.2) + k * .25, op = suave(s, inicio, inicio + .7);
        el.style.opacity = op;
        el.style.translate = `0 ${(1 - op) * 14}px`;
        el.style.visibility = op < .02 ? 'hidden' : '';
      });
      c.passos.forEach(el => {
        const de = +el.dataset.de, op = suave(local, de + .01, de + .05) * (1 - suave(local, el.dataset.ate - .03, +el.dataset.ate));
        el.style.opacity = op;
        el.style.translate = `0 ${(1 - op) * 14}px`;
      });
    });
    const PADRAO = { pos: [0, 0, 8.2], alvo: [0, 0, 0] }, ver = (i, l, v = 0) => {
      const c = cenas[i].mod.camera?.(l, v) ?? PADRAO;
      if (!i || innerWidth > 760 || innerHeight > 680 || innerWidth > innerHeight) return c;
      const [x, y, z] = c.pos, [ax, ay, az] = c.alvo;   // celular baixo: forma menor e mais alta, para não ficar atrás do texto
      return { pos: [x * 1.6, y - 1.4, z * 1.6], alvo: [ax, ay - 1.4, az] };
    };
    let cam = ver(indice, cabeca, vivo);
    if (passagem) {   // a câmera viaja junto com a nuvem
      const de = cam, para = ver(passagem.para, 0), k = suave(t, .3, 1), sobe = passagem.dir * .9 * limitar(t / TROCA, 0, 1) * (1 - suave(t, .3, .8));   // a forma sobe com o dedo
      const meioTermo = p => de[p].map((v, j) => mix(v, para[p][j], k) - (j === 1 ? sobe : 0));
      cam = { pos: meioTermo('pos'), alvo: meioTermo('alvo') };
    }
    camera.position.set(cam.pos[0] + ponteiro.x * .22, cam.pos[1] - ponteiro.y * .12, cam.pos[2]);
    camera.lookAt(...cam.alvo);
    camera.updateMatrixWorld();
    raio.set(ponteiro.x, -ponteiro.y, .5).unproject(camera).sub(camera.position);
    nuvem.u.mouse.value.copy(camera.position).addScaledVector(raio, -camera.position.z / raio.z);
    Object.assign(nuvem.u.forcaMouse, { value: forca });
    nuvem.u.tempo.value = tempo;
    nuvem.u.opacidade.value = densidade;
    nuvem.pontos.renderOrder = densidade < .15 ? .5 : 2;   // com a foto na tela, a poeira passa por trás do rosto
    renderer.render(mundo, camera);
  }

  // desenha tudo uma vez atrás do carregamento: nada é enviado à placa pela primeira vez no meio da história
  raiz.classList.add('tem3d');
  if (!calm) raiz.classList.add('guiada');
  await document.fonts.ready;
  await renderer.compileAsync(mundo, camera);
  for (let i = 0; i <= FIM; i++) for (const l of [0, .3, .65, .8, 1]) {
    indice = i; cabeca = l; desenhar(0);
    await new Promise(r => setTimeout(r));
  }
  ficar(0, calm ? 1 : 0);
  desenhar(0);

  let antes = 0, espera = 0;
  comecar = () => {
    antes = performance.now();
    if (!calm) ouvir();
    renderer.setAnimationLoop(laco);
  };
  function laco(agora) {
    const bruto = (agora - antes) / 1000, dt = limitar(bruto, 0, 0.1);
    antes = agora;
    // computador lento: troca nitidez por fluidez (intervalos longos são aba escondida)
    if (bruto > 0.024 && bruto < 0.09) lentos++; else if (bruto < 0.02) lentos = Math.max(0, lentos - 1);
    if (lentos > 45 && nitidez > 0.8) { lentos = 0; nitidez = Math.max(0.75, nitidez - 0.25); medir(); }
    deslizar(dt);
    if (dono === 'historia' && !noTopo() && !contada()) scrollTo({ top: 0, behavior: 'instant' });   // o toque era da história, mas o navegador rolou assim mesmo
    if (!noTopo()) chegou = agora;   // voltou da página: o embalo da roda não troca a cena sozinho
    raiz.classList.toggle('contando', !calm && noTopo() && !contada());
    const coberto = scrollY >= $('#depois').offsetTop;
    renderer.domElement.style.visibility = coberto ? 'hidden' : '';
    raiz.style.setProperty('--saindo', limitar(scrollY / 200, 0, 1));
    const parado = !passagem && noTopo();
    espera = parado ? espera + dt : 0;
    $('#dica').classList.toggle('fora', espera < 0.8);
    const acabou = !noTopo() && scrollY > innerHeight * .5;
    if ($('#pular').matches('.subir') !== acabou) {   // na página, vira só uma seta, para não cobrir o texto
      Object.assign($('#pular'), { textContent: acabou ? '' : 'Pular', href: acabou ? '#rosto' : '#projetos', ariaLabel: acabou ? 'Voltar ao topo' : null });
      $('#pular').classList.toggle('subir', acabou);
    }
    $('#topo').classList.toggle('solido', scrollY > innerHeight - 90);
    if (coberto) return;
    if (!toque && leve) { mira.x = Math.sin(agora / 3000) * .5; mira.y = Math.cos(agora / 4000) * .3; }
    if (toque || leve) { forca *= Math.exp(-1.2 * dt); if (forca < .02) { forca = 0; toque = false; } }
    ponteiro.x = mix(ponteiro.x, mira.x, 1 - Math.exp(-5 * dt));
    ponteiro.y = mix(ponteiro.y, mira.y, 1 - Math.exp(-5 * dt));
    avancar(dt);
    desenhar(calm ? 0 : dt);
  }

  // para conferir: ver('rosto', .5) congela o momento, seguir() retoma, ritmo() diz onde a história está
  window.ver = (id, local) => { renderer.setAnimationLoop(null); ficar(IDS.indexOf(id), local); for (let i = 0; i < 20; i++) desenhar(1 / 30); };
  window.seguir = () => { antes = performance.now(); renderer.setAnimationLoop(laco); };
  window.ritmo = () => ({ cena: IDS[indice], local: +cabeca.toFixed(3), vivo: +vivo.toFixed(2), deNovo, passagem: passagem && +passagem.t.toFixed(3), nitidez, quadros: renderer.info.render.frame, rolagem: scrollY });
}
