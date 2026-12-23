// O convite para entrar: as letras se montam, pulsam e, no clique, explodem nas partículas da primeira cena.
const caixa = document.querySelector('#entrada'), botao = document.querySelector('#entrar');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

for (const linha of botao.children) {
  linha.innerHTML = [...linha.textContent].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('');
}
const visivel = () => [...botao.children].find(l => l.offsetParent);
botao.setAttribute('aria-label', visivel()?.textContent ?? 'Entrar');

export function convidar() {
  caixa.classList.add('pronta');
  botao.disabled = false;
  botao.focus({ preventScroll: true });
}

export function aoEntrar(comecar) {
  caixa.addEventListener('click', e => {
    if (!caixa.matches('.pronta:not(.fora)')) return;
    const r = botao.getBoundingClientRect();
    const teclado = !e.detail;   // Enter e espaço não têm posição: a onda sai do próprio texto
    const x = teclado ? r.left + r.width / 2 : e.clientX, y = teclado ? r.top + r.height / 2 : e.clientY;
    if (!calm) explodir(x, y);
    caixa.classList.add('fora');
    botao.blur();
    setTimeout(comecar, calm ? 0 : 450);
  });
}

function explodir(cx, cy) {
  const W = innerWidth, H = innerHeight, k = Math.min(devicePixelRatio, 2);
  const tela = Object.assign(document.createElement('canvas'), { width: W * k, height: H * k, className: 'explosao' });
  const ctx = tela.getContext('2d', { willReadFrequently: true });
  // desenha cada letra onde ela está na página e troca os pixels por partículas
  ctx.scale(k, k);
  const e = getComputedStyle(botao), area = botao.getBoundingClientRect();
  ctx.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  for (const letra of visivel().children) { const l = letra.getBoundingClientRect(); ctx.fillText(letra.textContent, l.left, l.top + l.height / 2); }
  const x0 = Math.max(0, area.left * k | 0), y0 = Math.max(0, area.top * k | 0), w = Math.ceil(area.width * k), h = Math.ceil(area.height * k);
  const px = ctx.getImageData(x0, y0, w, h).data, pontos = [];
  for (let y = 0; y < h; y += k) for (let x = 0; x < w; x += k) {
    if (px[((y | 0) * w + (x | 0)) * 4 + 3] < 110) continue;
    const X = (x0 + x) / k, Y = (y0 + y) / k, dx = X - cx, dy = Y - cy, d = Math.hypot(dx, dy) || 1;
    const giro = (Math.random() - .5) * 1.7, forca = 140 + Math.random() * Math.max(W, H) * .75;
    const c = Math.cos(giro), s = Math.sin(giro), ux = dx / d, uy = dy / d;
    // a onda chega antes nas letras mais perto do clique
    pontos.push({ X, Y, vx: (ux * c - uy * s) * forca, vy: (ux * s + uy * c) * forca, atraso: Math.min(d / 2600, .22), claro: Math.random() < .3, r: .8 + Math.random() * 1.1 });
  }
  document.body.append(tela);
  const inicio = performance.now();
  (function quadro(agora) {
    const t = Math.max(0, agora - inicio) / 1000;
    ctx.clearRect(0, 0, W, H);
    const onda = Math.min(t / .7, 1), raio = (1 - (1 - onda) ** 3) * Math.max(W, H) * .6;
    ctx.globalAlpha = (1 - onda) * .7;
    ctx.strokeStyle = '#FF2E3B';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, raio, 0, 7); ctx.stroke();
    for (const p of pontos) {
      const v = Math.min(Math.max(t - p.atraso, 0) / 1.15, 1), anda = 1 - (1 - v) ** 3;
      ctx.globalAlpha = 1 - v * v;
      ctx.fillStyle = p.claro && v < .5 ? '#F6ECEA' : '#FF2E3B';
      ctx.fillRect(p.X + p.vx * anda, p.Y + p.vy * anda, p.r, p.r);
    }
    if (t < 1.4) requestAnimationFrame(quadro); else tela.remove();
  })(inicio);
}
