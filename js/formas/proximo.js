import { sorteador } from '../particulas.js';
export const clima = { fundo: '#0B0607' };

const L = 1.3, A = 2.5, CICLO = 1.1;   // proporção do cursor do logo
let t = 0;

export async function formas({ n }) {
  const r = sorteador(33), pos = new Float32Array(n * 3), tom = new Float32Array(n);
  const cheio = Math.floor(n * .82), col = Math.round(Math.sqrt(cheio * L / A)), lin = Math.ceil(cheio / col);
  for (let i = 0; i < n; i++) {
    let x, y;
    if (i < cheio) {   // grade com leve desordem: preenchimento sem buracos
      x = ((i % col + r()) / col - .5) * L;
      y = ((Math.floor(i / col) + r()) / lin - .5) * A;
    } else {           // contorno nítido
      const p = r() * 2 * (L + A), j = (r() - .5) * .012;
      if (p < 2 * L) { x = p % L - L / 2; y = (p < L ? A / 2 : -A / 2) + j; }
      else { y = (p - 2 * L) % A - A / 2; x = (p - 2 * L < A ? L / 2 : -L / 2) + j; }
    }
    pos.set([x, y, 0], i * 3);
    tom[i] = .5;
  }
  return [{ de: 0, leva: 1.6, pos, tom }];
}

// pisca só depois que a passagem terminou (presenca 1); começa sempre aceso
export function update({ presenca, dt, calm }) {
  if (calm || presenca < 1) { t = 0; return { nuvem: 1 }; }
  t += dt;
  const s = (t % CICLO) / CICLO;
  const degrau = (a, v) => { const k = Math.min(1, Math.max(0, (v - a) / .1)); return k * k * (3 - 2 * k); };
  return { nuvem: 1 - .75 * (degrau(.5, s) - degrau(.9, s)) };
}

export function camera() {
  const emPe = innerWidth < innerHeight;   // em pé: cursor um pouco menor, acima do texto
  return { pos: [0, 0, emPe ? 9.6 : 8.2], alvo: [0, 0, 0] };
}
