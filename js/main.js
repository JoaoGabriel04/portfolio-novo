import * as THREE from 'three';
import { criarNuvem } from './particulas.js';
import { convidar, aoEntrar } from './entrada.js';

const IDS = ['rosto', 'origem', 'formacao', 'projetos', 'proximo'];
const DURACAO = { rosto: 8, origem: 5, formacao: 5.5, projetos: 13, proximo: 3.5 };   // segundos, sem contar as passagens
const PASSAGEM = 2.4;            // o texto antigo sai, o prompt novo se escreve e só então a nuvem obedece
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

  /* ritmo: um gesto só diz "avance" ou "volte"; o site toca cada cena inteira.
     A história ocupa o topo da página; a página comum rola normalmente abaixo dela. */
  let indice = 0, cabeca = 0, vel = 0, sentido = 0, passagem = null, ate = FIM, escrito = false, chegou = 0, ultimo = 0, tempo = 0;
  const noTopo = () => scrollY < 2, contada = () => indice === FIM && cabeca === 1 && !sentido && !passagem;
  let dono = null;   // cada toque pertence inteiro à história ou à página

  function passar(para, dir) { passagem = { de: indice, para, em: dir > 0 ? 0 : 1, t: 0 }; }
  function avancar(dt) {
    if (calm) { indice = limitar(Math.round(scrollY / innerHeight), 0, FIM); cabeca = 1; escrito = true; return; }
    if (passagem) {
      passagem.t += dt / PASSAGEM * (sentido < 0 ? 2 : 1);
      if (passagem.t >= 1) {
        ({ para: indice, em: cabeca } = passagem);
        passagem = null; vel = 0; escrito = cabeca === 1;
        if (escrito && !indice) sentido = 0;   // a volta termina na foto, sem desfazê-la
      }
    } else if (sentido) {
      vel = mix(vel, sentido * (sentido < 0 ? 3 : 1) / DURACAO[IDS[indice]], 1 - Math.exp(-5 * dt));
      cabeca = limitar(cabeca + vel * dt, 0, 1);
      if (sentido > 0 && cabeca === 1) {
        if (indice < ate) passar(indice + 1, 1);
        else { sentido = vel = 0; chegou = performance.now(); }
      } else if (sentido < 0 && cabeca === 0) {
        if (indice) passar(indice - 1, -1); else sentido = vel = 0;
      }
    }
  }
  // devolve true quando a rolagem é da história, e não da página
  function gesto(dir) {
    const agora = performance.now(), novo = agora - ultimo > 250;
    ultimo = agora;
    if (!noTopo() || (dir < 0 && !indice && !passagem)) return false;
    if (dir > 0 && indice === FIM && cabeca === 1 && !passagem && !sentido)
      return !(agora - chegou > 2500 || (novo && agora - chegou > 500));   // a roda que já vinha girando não pula o fim
    if (passagem) { sentido = dir; ate = FIM; return true; }   // termina a passagem e só então muda de rumo
    if (dir > 0) { ate = FIM; if (cabeca < .02) escrito = false; }
    else if (!sentido) escrito = true;
    sentido = dir;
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
    destino = dono = null;
    const alvo = $(hash), i = cenas.findIndex(c => c.secao === alvo);
    if (!alvo) return;
    history.replaceState(null, '', hash);
    if (i < 0) { sentido = 0; passagem = null; indice = FIM; cabeca = 1; escrito = true; alvo.scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); alvo.tabIndex = -1; alvo.focus({ preventScroll: true }); return; }
    scrollTo({ top: 0, behavior: 'smooth' });
    if (calm) return;
    ate = i; sentido = 1;
    if (i === indice) { cabeca = 0; escrito = false; } else passar(i, 1);
  }

  function ouvir() {
    addEventListener('wheel', e => {
      if (e.ctrlKey) return;
      if (!destino) {   // enquanto a página desliza, a roda é dela
        if (Math.abs(e.deltaY) > 3) { if (gesto(Math.sign(e.deltaY))) return e.preventDefault(); }
        else if (noTopo()) return;
      }
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (destino === null) destino = lugar = scrollY;
      destino = limitar(destino + e.deltaY * [1, 40, innerHeight][e.deltaMode], 0, raiz.scrollHeight - innerHeight);
    }, { passive: false });
    for (const tipo of ['keydown', 'pointerdown', 'touchstart']) addEventListener(tipo, () => { destino = dono = null; }, { passive: true });
    let y0 = 0;
    addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dono = !noTopo() ? 'pagina' : contada() ? null : 'historia'; }, { passive: true });
    addEventListener('touchmove', e => {
      if (e.touches.length > 1 || dono === 'pagina') return;
      const d = y0 - e.touches[0].clientY;
      if (!dono) {
        if (!d) return;
        dono = d > 0 ? 'pagina' : 'historia';   // decide já no primeiro movimento: depois dele o navegador não devolve a rolagem
        if (dono === 'pagina') return;
      }
      if (e.cancelable) e.preventDefault();
      if (Math.abs(d) > 28) { y0 = e.touches[0].clientY; gesto(Math.sign(d)); }
    }, { passive: false });
    addEventListener('keydown', e => {
      if (e.target.closest('input, textarea') || (e.key === ' ' && e.target.closest('a, button'))) return;
      const dir = { ArrowDown: 1, PageDown: 1, ' ': e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (dir && gesto(dir)) e.preventDefault();
    });
    $('#dica').onclick = () => { if (contada()) irPara('#projetos'); else { scrollTo(0, 0); gesto(1); } };
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    irPara(a.hash);
  });

  /* que formas estão em cena agora */
  function formasAgora() {
    if (passagem) {
      const { de, para, em, t } = passagem, a = cenas[de].formas, b = cenas[para].formas;
      return [a[em ? 0 : a.length - 1], b[em ? b.length - 1 : 0], suave(t, .42, 1)];
    }
    const { formas, id } = cenas[indice], k = formas.findLastIndex(f => f.de <= cabeca), f = formas[k];
    return k ? [formas[k - 1], f, limitar((cabeca - f.de) * DURACAO[id] / (f.leva ?? 1.6), 0, 1)] : [f, f, 1];
  }

  function desenhar(dt) {
    tempo += dt;
    const [a, b, m] = formasAgora();
    nuvem.mostrar(a, b, m);
    const t = passagem?.t ?? 0, meio = passagem && t >= TROCA, atual = meio ? passagem.para : indice, local = meio ? passagem.em : passagem ? (passagem.em ? 0 : 1) : cabeca;
    const presenca = !passagem ? 1 : meio ? suave(t, TROCA, TROCA + .1) : 1 - suave(t, 0, TROCA - .02);
    let densidade = 1;
    cenas.forEach((c, i) => {
      const aqui = i === atual;
      c.grupo.visible = aqui;
      c.secao.style.visibility = calm || aqui ? 'visible' : 'hidden';
      if (!aqui) return;
      densidade = c.mod.update?.({ local, presenca, pointer: ponteiro, dt, tempo, calm })?.nuvem ?? 1;
      if (calm) return;
      const s = local * DURACAO[c.id];
      const escrita = i === 0 ? (escrito ? 1 : s / DIGITAR) : passagem && meio && !passagem.em ? (t - TROCA - .04) / .42 : 1;
      c.letras.style.setProperty('--letras', Math.floor(limitar(escrita, 0, 1) * c.total));
      c.secao.style.opacity = presenca;
      c.resto.forEach((el, k) => {
        const inicio = (i ? .1 : 2.2) + k * .25, op = escrito && sentido <= 0 && local > .02 ? 1 : suave(s, inicio, inicio + .7);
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
    const PADRAO = { pos: [0, 0, 8.2], alvo: [0, 0, 0] }, ver = (i, l) => {
      const c = cenas[i].mod.camera?.(l) ?? PADRAO;
      if (!i || innerWidth > 760 || innerHeight > 680 || innerWidth > innerHeight) return c;
      const [x, y, z] = c.pos, [ax, ay, az] = c.alvo;   // celular baixo: forma menor e mais alta, para não ficar atrás do texto
      return { pos: [x * 1.6, y - 1.4, z * 1.6], alvo: [ax, ay - 1.4, az] };
    };
    let cam = ver(atual, local);
    if (passagem) {   // a câmera viaja junto com a nuvem
      const de = ver(passagem.de, passagem.em ? 0 : 1), para = ver(passagem.para, passagem.em), k = suave(t, .3, 1), meioTermo = p => de[p].map((v, j) => mix(v, para[p][j], k));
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
  indice = 0; cabeca = calm ? 1 : 0;
  desenhar(0);

  let antes = 0, espera = 0;
  comecar = () => {
    antes = performance.now();
    if (!calm) ouvir();
    if (!calm) { ate = 0; sentido = 1; }   // a primeira cena toca sozinha e espera o gesto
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
    raiz.classList.toggle('contando', !calm && noTopo() && !contada());
    const coberto = scrollY >= $('#depois').offsetTop;
    renderer.domElement.style.visibility = coberto ? 'hidden' : '';
    raiz.style.setProperty('--saindo', limitar(scrollY / 200, 0, 1));
    const parado = !sentido && !passagem && noTopo();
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
  window.ver = (id, local) => { renderer.setAnimationLoop(null); indice = IDS.indexOf(id); cabeca = local; passagem = null; for (let i = 0; i < 20; i++) desenhar(1 / 30); };
  window.seguir = () => { antes = performance.now(); renderer.setAnimationLoop(laco); };
  window.ritmo = () => ({ cena: IDS[indice], local: +cabeca.toFixed(3), sentido, passagem: passagem?.t ?? null, nitidez, quadros: renderer.info.render.frame, rolagem: scrollY });
}
