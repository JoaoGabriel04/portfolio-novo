import { sorteador } from '../particulas.js';
export const clima = { fundo: '#0B0607' };
export const ciclo = true;   // depois do último projeto, volta ao primeiro

export async function formas({ n }) {
  return [
    { de: 0, leva: 1.6, ...amostrar(n, 41, colmeia()) },
    { de: .45, leva: 1.6, ...amostrar(n, 42, torre()) },
    { de: .72, leva: 1.6, ...amostrar(n, 43, banco()) },
  ];
}

export function camera(local) {
  const a = Math.sin(local * Math.PI * 4) * .16;   // duas voltas inteiras: o fim emenda no começo
  // balanço de ~18 graus para mostrar volume
  const emPe = innerWidth < innerHeight, d = emPe ? 10.2 : 9, y = emPe ? -.2 : -.12;   // em pé: afasta e sobe, para caber acima do texto
  return { pos: [Math.sin(a) * d, y, Math.cos(a) * d], alvo: [0, y, 0] };
}

/* cada símbolo é uma lista de peças { peso, ponto(r) -> [x, y, z, tom] }; o peso divide as partículas */
function amostrar(n, semente, pecas) {
  const r = sorteador(semente), pos = new Float32Array(n * 3), tom = new Float32Array(n);
  const total = pecas.reduce((s, p) => s + p.peso, 0);
  let k = 0, soma = pecas[0].peso;
  for (let i = 0; i < n; i++) {
    while ((i + .5) / n * total > soma) soma += pecas[++k].peso;
    const [x, y, z, t] = pecas[k].ponto(r);
    pos.set([x, y, z], i * 3);
    tom[i] = Math.min(1, Math.max(0, t));
  }
  return { pos, tom };
}

const soma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const menos = (a, b) => soma(a, b, -1);
const escalar = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const d = Math.hypot(...a) || 1; return [a[0] / d, a[1] / d, a[2] / d]; };
const LUZ = unit([-.7, .5, .55]);
const luz = normal => Math.max(0, escalar(normal, LUZ));

// barra com espessura entre dois pontos; o peso é comprimento × densidade
function barra(a, b, grossura, tom, densidade = 1) {
  return { peso: Math.hypot(...menos(b, a)) * densidade, ponto: r => {
    const p = soma(a, menos(b, a), r());
    return [p[0] + (r() - .5) * grossura, p[1] + (r() - .5) * grossura, p[2] + (r() - .5) * grossura, tom];
  } };
}

// paralelogramo o + u·a + v·b; "vazio" recorta portas e janelas
function plano(o, u, v, tom, densidade, vazio) {
  return { peso: Math.hypot(...cruz(u, v)) * densidade, ponto: r => {
    let a, b;
    do { a = r(); b = r(); } while (vazio?.(a, b));
    return [...soma(soma(o, u, a), v, b), tom];
  } };
}

/* SkillHub: colmeia de 7 hexágonos */
function colmeia() {
  const R = .66, pecas = [];
  const centros = [[0, 0], ...[0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * Math.PI / 3) * R * Math.sqrt(3), Math.sin(i * Math.PI / 3) * R * Math.sqrt(3)])];
  centros.forEach(([cx, cy], c) => {
    const meio = !c, z = meio ? .22 : .06, rh = R * .88;
    const v = i => [cx + Math.sin(i * Math.PI / 3) * rh, cy + Math.cos(i * Math.PI / 3) * rh];
    for (let i = 0; i < 6; i++) {
      const [ax, ay] = v(i), [bx, by] = v(i + 1);
      const sombra = luz(unit([ax + bx - 2 * cx, ay + by - 2 * cy, .5]));
      const tom = meio ? .98 : .42 + .3 * sombra;
      pecas.push(barra([ax, ay, z], [bx, by, z], .065, tom, 5));
      pecas.push(barra([ax, ay, z - .3], [bx, by, z - .3], .035, .18, 1));   // fundo do prisma
      pecas.push(barra([ax, ay, z], [ax, ay, z - .3], .035, .3, 1.2));
      // preenchimento esparso (denso no central)
      pecas.push({ peso: rh * rh * .433 * (meio ? 2.4 : .45), ponto: r => {
        let a = r(), b = r();
        if (a + b > 1) { a = 1 - a; b = 1 - b; }
        return [cx + (ax - cx) * a + (bx - cx) * b, cy + (ay - cy) * a + (by - cy) * b, z - .04, meio ? .7 : .16 + .2 * sombra];
      } });
    }
  });
  return pecas;
}

/* Cronarca: torre redonda de pedra com ameias, porta, janela e bandeira */
function torre() {
  const pecas = [], R = .92, Rt = 1.12, base = -2, topo = .4, FIADA = .3;
  const cil = (a, raio, y) => [Math.sin(a) * raio, y, Math.cos(a) * raio];
  const tomEm = (a, k = 0) => .1 + .62 * luz([Math.sin(a), 0, Math.cos(a)]) + k;
  const arco = (x, y, meia, pe, alto) => Math.abs(x) < meia && y > pe && (y < alto || x * x + (y - alto) ** 2 < meia * meia);
  const porta = [.34, base, -1.4], janela = [.2, -.55, -.2];
  const buraco = (a, y) => Math.abs(a) < 1.2 && (arco(Math.sin(a) * R, y, ...porta) || arco(Math.sin(a) * R, y, ...janela));

  const parede = (raio, y0, y1, densidade, k) => pecas.push({ peso: 3.6 * raio * (y1 - y0) * densidade, ponto: r => {
    let a, y;
    do { a = (r() - .5) * 3.6; y = y0 + r() * (y1 - y0); } while (raio === R && buraco(a, y));
    return [...cil(a, raio, y), tomEm(a, k)];
  } });
  parede(R, base, topo, 1, 0);
  parede(Rt, topo, topo + .32, 1.3, .04);

  const anel = (raio, y, grossura, mais, densidade) => pecas.push({ peso: 3.4 * raio * densidade, ponto: r => {
    let a;
    do { a = (r() - .5) * 3.4; } while (raio === R && buraco(a, y));
    const p = cil(a, raio, y + (r() - .5) * grossura);
    return [...p, tomEm(a, mais)];
  } });
  // fiadas e juntas desencontradas
  for (let f = 0, y = base; y < topo; f++, y += FIADA) {
    anel(R, y, .025, .24, 1.6);
    for (let j = -5; j <= 5; j++) {
      const a = (j + (f % 2) * .5) * .42, y1 = Math.min(topo, y + FIADA);
      if (Math.abs(a) < 1.7 && !buraco(a, y + FIADA / 2)) pecas.push(barra(cil(a, R, y), cil(a, R, y1), .02, tomEm(a, .22), 1.3));
    }
  }
  anel(R, base, .05, .35, 3);
  anel(Rt, topo, .045, .4, 4);
  anel(Rt, topo + .32, .045, .4, 4);
  for (const s of [-1, 1]) {   // silhueta
    pecas.push(barra([s * R, base, 0], [s * R, topo, 0], .045, s < 0 ? .85 : .42, 4));
    pecas.push(barra([s * Rt, topo, 0], [s * Rt, topo + .32, 0], .045, s < 0 ? .85 : .42, 4));
  }
  // ameias
  for (let m = -3; m <= 3; m++) {
    const c = m * .71, meia = .2, y0 = topo + .32, y1 = y0 + .4;
    if (Math.abs(c) > 1.9) continue;
    const a0 = c - meia, a1 = c + meia, t = tomEm(c);
    pecas.push({ peso: meia * 2 * Rt * .4 * 1.5, ponto: r => { const a = a0 + r() * meia * 2; return [...cil(a, Rt, y0 + r() * .4), t]; } });
    for (const [p, q] of [[cil(a0, Rt, y0), cil(a0, Rt, y1)], [cil(a1, Rt, y0), cil(a1, Rt, y1)], [cil(a0, Rt, y1), cil(a1, Rt, y1)]])
      pecas.push(barra(p, q, .04, t + .3, 3.5));
  }
  // molduras em arco da porta e da janela
  for (const [meia, pe, alto] of [porta, janela]) {
    const p = (x, y) => [x, y, Math.sqrt(R * R - x * x) + .02];
    pecas.push(barra(p(-meia, pe), p(-meia, alto), .06, .95, 7), barra(p(meia, pe), p(meia, alto), .06, .8, 7));
    for (let i = 0; i < 8; i++) {
      const q = k => p(-Math.cos(k * Math.PI / 8) * meia, alto + Math.sin(k * Math.PI / 8) * meia);
      pecas.push(barra(q(i), q(i + 1), .06, .9, 7));
    }
  }
  pecas.push(barra([-.2, -.55, R], [.2, -.55, R], .06, .9, 7), barra([0, -.55, R], [0, .0, R], .03, .5, 3));
  // bandeira
  pecas.push(barra([0, .72, 0], [0, 2, 0], .045, .85, 9));
  pecas.push({ peso: 1.3, ponto: r => {
    let a = r(), b = r();
    if (a + b > 1) { a = 1 - a; b = 1 - b; }
    const x = a * .95 + b * 0, y = 1.96 - b * .56 - a * .28;
    return [x, y, Math.sin(x * 6) * .07, .6 + .25 * Math.cos(x * 6)];
  } });
  pecas.push(barra([0, 1.96, 0], [.95, 1.68, -.04], .035, .95, 5), barra([.95, 1.68, -.04], [0, 1.4, 0], .035, .9, 5));
  return pecas;
}

/* GameBank: casinha de tabuleiro sobre pilhas de moedas */
function banco() {
  const pecas = [], INC = .3, GIRO = -.55;
  // gira no eixo y e inclina o topo para a câmera
  const girar = ([x, y, z], g) => [x * Math.cos(g) + z * Math.sin(g), y, z * Math.cos(g) - x * Math.sin(g)];
  const vista = ([x, y, z]) => [x, y * Math.cos(INC) - z * Math.sin(INC), y * Math.sin(INC) + z * Math.cos(INC)];
  const P = p => vista(soma(girar(p, GIRO), [-.18, 0, 0]));

  // face convexa com contorno; só entra se estiver virada para a câmera
  const face = (v, mais = 0) => {
    const q = v.map(P), nor = unit(cruz(menos(q[1], q[0]), menos(q[2], q[0])));
    if (nor[2] <= .02) return;
    const tom = .1 + .66 * luz(nor) + mais;
    for (let i = 1; i < q.length - 1; i++) {
      const u = menos(q[i], q[0]), w = menos(q[i + 1], q[0]);
      pecas.push({ peso: Math.hypot(...cruz(u, w)) / 2 * 3, ponto: r => {
        let a = r(), b = r();
        if (a + b > 1) { a = 1 - a; b = 1 - b; }
        return [...soma(soma(q[0], u, a), w, b), tom];
      } });
    }
    q.forEach((p, i) => pecas.push(barra(p, q[(i + 1) % q.length], .04, tom + .3, 2.6)));
  };

  // casa: vértices anti-horários vistos de fora
  const casa = (x, y0, y1, yc, z) => {
    face([[-x, y0, z], [x, y0, z], [x, y1, z], [0, yc, z], [-x, y1, z]]);
    face([[x, y0, -z], [-x, y0, -z], [-x, y1, -z], [0, yc, -z], [x, y1, -z]]);
    face([[x, y0, z], [x, y0, -z], [x, y1, -z], [x, y1, z]]);
    face([[-x, y0, -z], [-x, y0, z], [-x, y1, z], [-x, y1, -z]]);
    face([[x, y1, z], [x, y1, -z], [0, yc, -z], [0, yc, z]], .1);
    face([[-x, y1, -z], [-x, y1, z], [0, yc, z], [0, yc, -z]], .1);
  };
  casa(.72, -.26, .76, 1.55, .66);
  // chaminé no telhado
  const cx0 = .26, cx1 = .52, cy0 = .95, cy1 = 1.75, cz = .16;
  face([[cx0, cy0 + .2, cz], [cx1, cy0, cz], [cx1, cy1, cz], [cx0, cy1, cz]]);
  face([[cx1, cy0, cz], [cx1, cy0, -cz], [cx1, cy1, -cz], [cx1, cy1, cz]]);
  face([[cx0, cy0, -cz], [cx0, cy0, cz], [cx0, cy1, cz], [cx0, cy1, -cz]]);
  face([[cx0, cy1, cz], [cx1, cy1, cz], [cx1, cy1, -cz], [cx0, cy1, -cz]], .1);
  // porta na fachada
  const porta = [[-.18, -.26], [-.18, .32], [.18, .32], [.18, -.26]].map(([x, y]) => P([x, y, .68]));
  for (let i = 0; i < 3; i++) pecas.push(barra(porta[i], porta[i + 1], .05, .98, 5));

  // some o que ficaria atrás da casa (a nuvem não tem profundidade)
  const atras = (cx, cz, a, d) => Math.cos(a) < 0 && Math.abs(cx + Math.sin(a) * d) < .85 && !cz;
  const moeda = (cx, cz, raio, y0, alto, deCima) => {
    const ponto = (a, d, y) => vista([cx + Math.sin(a) * d, y, cz + Math.cos(a) * d]);
    const y1 = y0 + alto, t = a => .16 + .7 * luz(vista([Math.sin(a), 0, Math.cos(a)]));
    // lateral cheia e serrilhada, como a borda de uma moeda
    pecas.push({ peso: 3.1 * raio * alto * 4, ponto: r => {
      const a = (r() - .5) * 3.1, estria = Math.sin(a * raio * 30) > 0 ? .08 : -.14;
      return [...ponto(a, raio, y0 + r() * alto), t(a) + estria];
    } });
    for (const [y, faixa, k] of [[y1, deCima ? 6.2832 : 3.1, .42], [y0, 3.1, .25]])
      pecas.push({ peso: faixa * raio * 3, ponto: r => {
        let a;
        do { a = (r() - .5) * faixa; } while (deCima && atras(cx, cz, a, raio));
        return [...ponto(a, raio + (r() - .5) * .025, y), t(a) + k];
      } });
    if (deCima) pecas.push({ peso: raio * raio * 1.2, ponto: r => {
      let a, d;
      do { a = r() * 6.2832; d = raio * Math.sqrt(r()); } while (atras(cx, cz, a, d));
      return [...ponto(a, d, y1), d > raio * .7 && d < raio * .78 ? .8 : .24];
    } });
    for (const s of [-1, 1]) pecas.push(barra(ponto(s * 1.55, raio, y0), ponto(s * 1.55, raio, y1), .035, s < 0 ? .95 : .5, 4));
  };
  [-.24, -.08, -.28, -.2].forEach((x, i) => moeda(x, 0, 1.18, -1.74 + i * .38, .23, i === 3));
  [1.2, 1.32, 1.17].forEach((x, i) => moeda(x, .95, .46, -1.74 + i * .3, .18, i === 2));
  return pecas;
}
