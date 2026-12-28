import { sorteador } from '../particulas.js';
export const clima = { fundo: '#0B0607' };

// duas fitas em dupla hélice: vermelha (tom .45) e clara (tom .95), as cores das duas faculdades no texto
export async function formas({ n }) {
  const r = sorteador(31), pos = new Float32Array(n * 3), tom = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const fita = i & 1, borda = r() < .4;
    const t = r(), a = t * Math.PI * 2 * 1.5 + fita * Math.PI + .4;
    const ponta = Math.min(1, t / .08, (1 - t) / .08);   // as pontas afinam
    const w = (borda ? (r() < .5 ? -.5 : .5) + (r() - .5) * .05 : r() - .5) * .5 * (.25 + .75 * ponta);
    const R = 1.35 + (r() - .5) * .05;
    pos.set([Math.cos(a) * R, (t - .5) * 3.55 + w, Math.sin(a) * R], i * 3);
    // o trecho de trás escurece um pouco, para o cruzamento ter profundidade
    tom[i] = (fita ? .95 : .45) - (1 - Math.sin(a)) * (fita ? .06 : .08) + (borda ? .04 : -.02);
  }
  return [{ de: 0, leva: 1.6, pos, tom }];
}

export function camera(local, vivo = 0) {
  const a = (local - .5) * .87 + Math.sin(vivo * .316) * .5;   // depois segue balançando, na mesma velocidade
  // ~50 graus ao longo da cena
  const emPe = innerWidth < innerHeight, d = emPe ? 10.6 : 8.2, y = emPe ? -.2 : 0;   // em pé: afasta e sobe, para não cobrir o texto
  return { pos: [Math.sin(a) * d, y, Math.cos(a) * d], alvo: [0, y, 0] };
}
