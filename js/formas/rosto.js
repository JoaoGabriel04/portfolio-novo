import * as THREE from 'three';
import { sorteador } from '../particulas.js';

const LADO = 4.4;         // tamanho da foto no mundo; as partículas usam a mesma medida e por isso alinham
const FOTO = [0.58, 0.72], LUZ = 0.74;   // momentos da cena
let placa, halo;

export const clima = { fundo: '#0B0607' };

export async function formas({ n, grupo, carregar }) {
  const [foto, luz] = await Promise.all([carregar.textura('img/rosto.webp'), carregar.textura('img/rosto-luz.webp')]);

  halo = new THREE.Mesh(new THREE.PlaneGeometry(11, 9), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, uniforms: { forca: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // o ruído evita faixas no degradê escuro
    fragmentShader: `varying vec2 v; uniform float forca; void main(){ float d = length((v - .5) * 2.); float g = pow(max(1. - d, 0.), 2.2);
      float r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      gl_FragColor = vec4(.52, .04, .07, g * forca + r / 255.); }`,
  }));
  halo.position.set(0.5, 0.35, -0.6);
  placa = new THREE.Mesh(new THREE.PlaneGeometry(LADO, LADO), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false,
    uniforms: { foto: { value: foto }, luz: { value: luz }, forca: { value: 0 }, surge: { value: 0 } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform sampler2D foto, luz; uniform float forca, surge;
      float acaso(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec4 c = mix(texture2D(foto, v), texture2D(luz, v), forca);
        float grao = acaso(floor(v * 260.));
        float a = smoothstep(grao * .7, grao * .7 + .3, surge);
        a *= smoothstep(.0, .22, v.y) * smoothstep(0., .10, v.x) * smoothstep(1., .90, v.x);
        gl_FragColor = vec4(c.rgb, c.a * a);
      }`,
  }));
  placa.renderOrder = 1;
  grupo.add(halo, placa);

  return [
    { de: 0, ...espalhada(n) },
    { de: 0.16, leva: 2.6, ...retrato(n, luz.image) },
  ];
}

function espalhada(n) {
  const r = sorteador(11), pos = new Float32Array(n * 3), tom = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.2832, d = 1.2 + 5.5 * Math.sqrt(r());
    pos.set([Math.cos(a) * d, Math.sin(a) * d * .7, (r() - .5) * 5], i * 3);
    tom[i] = r() * .35;
  }
  return { pos, tom };
}

// sorteia pontos onde a foto tem luz e traço; o brilho vira cor e relevo
function retrato(n, imagem) {
  const L = 512, tela = Object.assign(document.createElement('canvas'), { width: L, height: L });
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imagem, 0, 0, L, L);
  const px = ctx.getImageData(0, 0, L, L).data, Y = new Float32Array(L * L), soma = new Float32Array(L * L), beira = new Float32Array(L * L);
  for (let i = 0; i < L * L; i++) Y[i] = px[i * 4 + 3] < 128 ? 0 : Math.min(1, (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 168);   // 168: o ponto mais claro da pele, já que a foto é escura
  let total = 0;
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) {
    const i = y * L + x;
    if (px[i * 4 + 3] >= 128 && x > 2 && y > 2 && x < L - 3 && y < L - 2) {
      const traco = Math.abs(Y[i + 2] - Y[i - 2]) + Math.abs(Y[i + 2 * L] - Y[i - 2 * L]);
      const u = x / L, v = y / L;
      // silhueta: cabelo e camisa são pretos e só aparecem pelo contorno
      beira[i] = Math.min(1, (4 * px[i * 4 + 3] - px[(i + 3) * 4 + 3] - px[(i - 3) * 4 + 3] - px[(i - 3 * L) * 4 + 3] - (y < L - 3 ? px[(i + 3 * L) * 4 + 3] : 255)) / 255);
      const camisa = v > .57 && Math.max(px[i * 4], 1) - px[i * 4 + 2] < 34;   // quase sem cor: tecido
      const borda = Math.min(1, u / .1, (1 - u) / .1, (1 - v) / .22);
      total += borda * (camisa ? .05 + traco * 1.6 + beira[i] * .9 : .04 + Math.pow(Y[i], 3) * 2.2 + traco * 1.1 + beira[i] * .5);
    }
    soma[i] = total;
  }
  const r = sorteador(23), pos = new Float32Array(n * 3), tom = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const alvo = r() * total;
    let a = 0, b = L * L - 1;
    while (a < b) { const m = a + b >> 1; if (soma[m] < alvo) a = m + 1; else b = m; }
    const x = a % L, y = a / L | 0, claro = Y[a];
    pos.set([((x + r()) / L - .5) * LADO, (.5 - (y + r()) / L) * LADO, (claro - .5) * .35 + (r() - .5) * .05], k * 3);
    tom[k] = Math.pow(Math.max(0, Math.min(1, (claro - .18) / (y / L > .6 ? .82 : .62))), 1.7) + beira[a] * .45;   // mais contraste no rosto que na camisa
  }
  return { pos, tom };
}

const degrau = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// presenca: 1 dentro da cena, cai a 0 na passagem para outra
export function update({ local, presenca, pointer, tempo, calm }) {
  const surge = degrau(...FOTO, local) * degrau(0, .8, presenca);
  const s = (local - LUZ) * 8;   // segundos desde que o refletor liga
  const acende = calm ? 1 : s < 0 ? 0 : s < .09 ? .8 : s < .24 ? .1 : .1 + .9 * degrau(.24, .9, s);
  const pulso = calm ? 1 : .82 + .18 * Math.sin(tempo * .7 + pointer.x * 2.2);
  placa.material.uniforms.surge.value = surge;
  placa.material.uniforms.forca.value = acende * pulso;
  halo.material.uniforms.forca.value = surge * (.12 + .36 * acende * pulso);
  placa.visible = halo.visible = surge > .002;
  return { nuvem: 1 - surge };   // a nuvem dá lugar à foto
}

export function camera() { return { pos: [0, 0, 8.2], alvo: [0, 0, 0] }; }
