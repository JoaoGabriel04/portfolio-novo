// A nuvem única. As cenas só entregam posições; a transformação acontece na placa de vídeo.
import * as THREE from 'three';

export function sorteador(semente) {   // mesma sequência em todo carregamento
  return () => {
    semente = semente + 0x6D2B79F5 | 0;
    let t = Math.imul(semente ^ semente >>> 15, 1 | semente);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

const vertice = /* glsl */`
  attribute vec3 posB; attribute float tomA, tomB; attribute vec4 sorte;
  uniform float mistura, tempo, tamanho, opacidade, forcaMouse; uniform vec3 mouse;
  varying float vTom, vOp;
  void main() {
    float m = clamp(mistura * 1.5 - sorte.x * .5, 0., 1.);
    m = m * m * (3. - 2. * m);
    vec3 p = mix(position, posB, m);
    float voo = sin(3.14159 * m), g = sorte.y * 6.2832;
    p += voo * (.25 + sorte.z * .7) * vec3(cos(g + m * 3.), sin(g + m * 3.), sin(g * 2.));
    p.xy += .010 * vec2(sin(tempo * .9 + sorte.y * 60.), cos(tempo * .8 + sorte.z * 60.));
    float poeira = step(sorte.w, .03);
    vec3 solta = (vec3(fract(sorte.w * 733. + tempo * .004), sorte.x, sorte.y) - .5) * vec3(15., 8., 5.);
    solta.y += sin(tempo * .15 + sorte.z * 20.) * .25;
    p = mix(p, solta, poeira);
    vec2 d = p.xy - mouse.xy;
    float f = exp(-dot(d, d) * 5.) * forcaMouse * (1. - poeira);
    p.xy += normalize(d + 1e-4) * f * .30;
    p.z += f * .5 * sorte.z;
    vec4 mv = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = tamanho * (.65 + .7 * sorte.z) / -mv.z;
    vTom = mix(mix(tomA, tomB, m) + voo * .12, .25, poeira);
    vOp = mix(opacidade, .55, poeira);
  }`;
const fragmento = /* glsl */`
  varying float vTom, vOp;
  void main() {
    float r = length(gl_PointCoord - .5);
    if (r > .5 || vOp < .01) discard;
    vec3 c = mix(vec3(.30, .035, .06), vec3(1., .18, .23), smoothstep(0., .55, vTom));
    c = mix(c, vec3(1., .62, .50), smoothstep(.6, 1., vTom));
    gl_FragColor = vec4(c, vOp * smoothstep(.5, .32, r));
  }`;

export function criarNuvem(n) {
  const rnd = sorteador(7), sorte = new Float32Array(n * 4).map(rnd);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('sorte', new THREE.BufferAttribute(sorte, 4));
  const u = { mistura: { value: 0 }, tempo: { value: 0 }, tamanho: { value: 1 }, opacidade: { value: 1 }, forcaMouse: { value: 0 }, mouse: { value: new THREE.Vector3(99, 99, 0) } };
  const pontos = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: vertice, fragmentShader: fragmento, transparent: true, depthTest: false, depthWrite: false }));
  pontos.frustumCulled = false;
  pontos.renderOrder = 2;

  return {
    pontos, u,
    // confere o contrato e deixa cada forma pronta para trocar sem reenviar dados
    preparar({ pos, tom, ...resto }) {
      if (pos.length !== n * 3 || tom.length !== n || pos.some(Number.isNaN)) throw new Error('forma fora do contrato');
      return { ...resto, pos: new THREE.BufferAttribute(pos, 3), tom: new THREE.BufferAttribute(tom, 1) };
    },
    mostrar(a, b, mistura) {
      geo.setAttribute('position', a.pos); geo.setAttribute('tomA', a.tom);
      geo.setAttribute('posB', b.pos); geo.setAttribute('tomB', b.tom);
      u.mistura.value = mistura;
    },
  };
}
