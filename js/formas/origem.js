import * as THREE from 'three';
import { sorteador } from '../particulas.js';

const GRAJAU = [-46.14, -5.82];
let aneis, alvo = [0, 0];

export const clima = { fundo: '#0B0607' };

const degrau = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// relevo suave do interior
const relevo = (x, y) => .11 * Math.sin(x * 4.1 + y * 1.7) * Math.cos(y * 3.3 - x * 1.2) + .05 * Math.sin(x * 9.3 - y * 7.9);

export async function formas({ n, grupo, carregar }) {
  const geo = await carregar.json('dados/maranhao.json');   // [anel][ponto][lon, lat]

  // projeção com cos(latitude), centrada, 4 unidades de altura
  const lons = geo.flat().map(p => p[0]), lats = geo.flat().map(p => p[1]);
  const oeste = Math.min(...lons), leste = Math.max(...lons), sul = Math.min(...lats), norte = Math.max(...lats);
  const k = 4 / (norte - sul), kx = k * Math.cos((sul + norte) / 2 * Math.PI / 180);
  const projetar = ([lon, lat]) => [(lon - (oeste + leste) / 2) * kx, (lat - (sul + norte) / 2) * k];
  const mapa = geo.map(anel => anel.map(projetar));
  alvo = projetar(GRAJAU);

  const lados = [];
  let perimetro = 0;
  for (const anel of mapa) for (let i = 0; i < anel.length; i++) {
    const a = anel[i], b = anel[(i + 1) % anel.length], c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lados.push([a, b, c]);
    perimetro += c;
  }
  const dentro = (x, y) => {
    let sim = false;
    for (const [a, b] of lados) if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) sim = !sim;
    return sim;
  };

  const r = sorteador(30), pos = new Float32Array(n * 3), tom = new Float32Array(n);
  const linha = Math.round(n * .56), ponto = Math.round(n * .025), meio = .5 * (leste - oeste) * kx;
  let i = 0, lado = 0, andado = 0;
  for (; i < linha; i++) {   // contorno: espaçamento regular pelo comprimento, para a linha sair contínua
    const s = (i + r()) / linha * perimetro;
    while (lado < lados.length - 1 && andado + lados[lado][2] < s) andado += lados[lado++][2];
    const [a, b, c] = lados[lado], t = c ? Math.min(1, (s - andado) / c) : 0;
    const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
    pos.set([x + (r() - .5) * .012, y + (r() - .5) * .012, .04 + (r() - .5) * .03], i * 3);
    tom[i] = .6 + r() * .32;
  }
  for (; i < linha + ponto; i++) {
    const a = r() * 6.2832, d = .07 * r() * r();
    pos.set([alvo[0] + Math.cos(a) * d, alvo[1] + Math.sin(a) * d, .05], i * 3);
    tom[i] = .8 + r() * .2;
  }
  while (i < n) {
    const x = (r() * 2 - 1) * meio, y = r() * 4 - 2;
    if (!dentro(x, y)) continue;
    const z = relevo(x, y);
    pos.set([x, y, z - .08], i * 3);
    tom[i++] = Math.max(0, .1 + z * 1.1 + r() * .1);
  }

  aneis = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { forca: { value: 0 }, fase: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float forca, fase;
      void main(){
        float d = length(v) * 2., px = fwidth(d), a = 0.;
        for (int i = 0; i < 3; i++) {
          float f = fract(fase + float(i) / 3.);
          a = max(a, (1. - smoothstep(px * .4, px * 1.5, abs(d - mix(.12, .95, f)))) * (1. - f) * .75);
        }
        float nucleo = 1. - smoothstep(.07, .07 + px * 1.5, d);
        vec3 c = mix(vec3(1., .22, .26), vec3(1., .80, .72), nucleo);
        gl_FragColor = vec4(c, max(a, nucleo) * forca);
      }`,
  }));
  aneis.position.set(alvo[0], alvo[1], .06);
  aneis.scale.setScalar(.8);
  aneis.renderOrder = 3;
  grupo.add(aneis);

  return [{ de: 0, pos, tom }];
}

export function update({ local, presenca, tempo, calm }) {
  const u = aneis.material.uniforms;
  u.forca.value = presenca * (calm ? 1 : degrau(.02, .16, local));
  u.fase.value = calm ? .15 : tempo * .38 % 1;
  aneis.visible = u.forca.value > .002;
}

export function camera(local) {
  const k = degrau(0, 1, local);
  const pe = innerHeight > innerWidth;   // em pé o estado quase enche a largura: aproxima e desvia menos
  const perto = pe ? 8.0 : 7.1, foco = pe ? .15 : .7;   // mais perto que isso corta o contorno
  const x = alvo[0] * foco * k, y = alvo[1] * foco * k;
  return { pos: [x + .35 * k, y - 1 * k, 8.2 + (perto - 8.2) * k], alvo: [x, y, 0] };
}
