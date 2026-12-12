/* Agência HGM: tela de carregamento. O script em linha no <head> de cada página já escolheu a versão, por classe no <html>:
   carrega-completo no primeiro acesso em 24 h ou com ?intro (o ícone se desenha, o nome aparece e o progresso é o real)
   e carrega-rapido nas outras (o ícone pequeno e uma linha). Roda no começo do <body>, antes do conteúdo.
   A cortina de saída ao clicar num link fica em js/site.js e usa esta mesma tela. */
(function () {
  'use strict';

  const raiz = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const completa = raiz.classList.contains('carrega-completo');
  const ativa = completa || raiz.classList.contains('carrega-rapido');
  // No início (data-carrega-abertura no <body>), a tela completa vira a abertura enquanto carrega: mais tempo para a passagem.
  const abertura = completa && document.body.hasAttribute('data-carrega-abertura');
  const inicio = Date.now();
  // O mínimo é o tempo do desenho; o máximo vem antes do limite do CSS (4,5 s e 1,4 s), que tira a tela se este script quebrar.
  const MINIMO = completa ? (abertura ? 2300 : 1450) : 120;
  const MAXIMO = completa ? 3500 : 200;

  function laco(p) {
    let s = 'M' + p[0] + ' ' + p[1];
    for (let i = 2; i < p.length; i += 2) s += 'L' + p[i] + ' ' + p[i + 1];
    return s + 'Z';
  }
  // O contorno é o mesmo do logo 3D (dados/logo-3d.js): o ícone vira SVG aqui, sem baixar imagem.
  function icone() {
    const d = window.HGM_LOGO_3D;
    if (!d) return '';
    const caminhos = d.formas.map((f) => '<path d="' + [f.contorno].concat(f.buracos || []).map(laco).join('') + '"/>').join('');
    return '<svg class="carregamento-icone" viewBox="0 0 ' + d.largura + ' ' + d.altura + '" width="' + d.largura + '" height="' + d.altura + '" fill-rule="evenodd">' + caminhos + '</svg>';
  }

  const tela = document.createElement('div');
  tela.className = 'carregamento';
  tela.setAttribute('aria-hidden', 'true');
  tela.innerHTML = '<i class="carregamento-faixa"></i><i class="carregamento-faixa"></i>' +
    '<div class="carregamento-centro"><div class="carregamento-peca">' + icone() +
    (completa ? '<span class="carregamento-nome"><img src="web/LOGOTIPO%20HGM/Ag%C3%AAncia%20HGM%20Extenso.webp" alt="" width="1793" height="342"></span>' : '') +
    '</div><span class="carregamento-barra"><i></i></span>' +
    (completa ? '<span class="carregamento-numero">0%</span>' : '') + '</div>';
  document.body.appendChild(tela);
  if (!ativa) return;

  const peca = tela.querySelector('.carregamento-peca');
  const barra = tela.querySelector('.carregamento-barra i');
  const numero = tela.querySelector('.carregamento-numero');
  let saiu = false, passo = 0, mostrado = 0, limpar = null;

  function sair() {
    if (saiu) return;
    saiu = true;
    clearInterval(passo);
    if (completa) {
      barra.style.transform = 'none';
      numero.textContent = '100%';
    }
    raiz.classList.add('carregamento-sai');
    raiz.classList.remove('carregando');
    document.dispatchEvent(new Event('hgm:carregado'));
    ['pointerdown', 'keydown', 'wheel'].forEach((t) => removeEventListener(t, sair, true));
    setTimeout(() => {
      raiz.classList.remove('carrega-completo', 'carrega-rapido', 'carregamento-sai', 'carrega-abertura');
      barra.style.transform = '';
      if (limpar) limpar();
    }, completa ? 1050 : 520);
  }
  // Clique, toque, tecla (o Tab inclusive, que leva ao "Pular para o conteúdo") ou rolagem pulam a animação.
  ['pointerdown', 'keydown', 'wheel'].forEach((t) => addEventListener(t, sair, { capture: true, passive: true }));
  setTimeout(sair, MAXIMO);

  // ---------- etapas reais ----------

  let feitas = 0, total = 0;
  function tentarRapida() {
    if (feitas === total && Date.now() - inicio >= MINIMO) sair();
  }
  function etapa(promessa) {
    total++;
    const conta = () => { feitas++; if (!completa) tentarRapida(); };
    promessa.then(conta, conta);
  }
  const dom = new Promise((ok) => {
    if (document.readyState !== 'loading') ok();
    else document.addEventListener('DOMContentLoaded', ok, { once: true });
  });
  etapa(dom);
  etapa(document.fonts && document.fonts.load ? document.fonts.load('1em Saira') : Promise.resolve());

  if (!completa) {
    setTimeout(tentarRapida, MINIMO);
    return;
  }

  function esperarImagem(img) {
    return new Promise((ok) => {
      if (img.complete) return ok();
      img.addEventListener('load', ok, { once: true });
      img.addEventListener('error', ok, { once: true });
    });
  }
  const nome = tela.querySelector('.carregamento-nome img');
  etapa(dom.then(() => Promise.all(Array.prototype.map.call(document.querySelectorAll('.abertura img, .marca img'), esperarImagem).concat(esperarImagem(nome)))));
  etapa(new Promise((ok) => {
    if (document.readyState === 'complete') ok();
    else addEventListener('load', ok, { once: true });
  }));

  // ---------- desenho ----------

  const caminhos = Array.prototype.slice.call(tela.querySelectorAll('.carregamento-icone path'));
  caminhos.forEach((p, i) => {
    p.style.setProperty('--c', Math.ceil(p.getTotalLength()));
    const d = 40 + i * 60;
    p.style.animationDelay = d + 'ms, ' + (d + 550) + 'ms';
  });

  let nomeCarregado = false, nomeNaHora = false;
  function mostrarNome() {
    if (nomeCarregado && nomeNaHora) peca.classList.add('nome-visivel');
  }
  esperarImagem(nome).then(() => { nomeCarregado = nome.naturalWidth > 0; mostrarNome(); });
  setTimeout(() => { nomeNaHora = true; mostrarNome(); }, 620);

  // A barra segue o progresso real, sem passar do tempo mínimo, para encher junto com o desenho.
  // Por relógio, não por quadro: com a página montando atrás, os quadros atrasam e a barra não pode atrasar junto.
  passo = setInterval(() => {
    const alvo = Math.min(feitas / total, (Date.now() - inicio) / MINIMO);
    mostrado = alvo - mostrado < 0.01 ? alvo : mostrado + (alvo - mostrado) * 0.4;
    barra.style.transform = 'scaleX(' + mostrado.toFixed(3) + ')';
    numero.textContent = Math.round(mostrado * 100) + '%';
    if (mostrado >= 1) {
      clearInterval(passo);
      setTimeout(sair, 150);
    }
  }, 50);

  // ---------- passagem para a abertura (só no início) ----------

  // Enquanto carrega, o ícone, o nome e a barra andam para o lugar do logo, do título e da frase da abertura, que fica pronta
  // por baixo, sem a entrada: quando as faixas saem, a página já está igual ao fim da tela.
  if (abertura) dom.then(() => {
    const sec = document.querySelector('.abertura');
    const logo = sec && sec.querySelector('.abertura-logo img');
    const h1 = sec && sec.querySelector('h1');
    const apoio = sec && sec.querySelector('.apoio');
    if (!logo || !h1 || !apoio || saiu) return;

    const titulo = document.createElement('div');
    titulo.className = 'titulo carregamento-titulo';
    titulo.innerHTML = Array.prototype.map.call(h1.querySelectorAll('.linha'), (l) => l.outerHTML).join('');
    tela.querySelector('.carregamento-centro').appendChild(titulo);
    const svg = tela.querySelector('.carregamento-icone');
    const caixaNome = tela.querySelector('.carregamento-nome');
    const caixaBarra = tela.querySelector('.carregamento-barra');
    const pecas = [svg, caixaNome, titulo, caixaBarra, numero];
    sec.classList.add('sem-entrada');
    raiz.classList.add('carrega-abertura');

    let base = null, visto = 0, ligada = true;
    function medir() {
      pecas.forEach((el) => { el.style.transform = 'none'; });
      titulo.style.fontSize = getComputedStyle(h1).fontSize;
      base = pecas.map((el) => el.getBoundingClientRect());
    }
    addEventListener('resize', () => { base = null; });
    limpar = () => {
      ligada = false;
      pecas.forEach((el) => { el.style.transform = ''; el.style.opacity = ''; });
      titulo.remove();
    };
    // Com a página rolada para baixo (o navegador devolve a posição ao recarregar), a abertura não está na tela: volta ao normal.
    function desistir() {
      limpar();
      limpar = null;
      sec.classList.remove('sem-entrada');
      raiz.classList.remove('carrega-abertura');
    }

    const mistura = (a, b, t) => a + (b - a) * t;
    const suave = (a, b, v) => { const t = Math.min(Math.max((v - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
    const caixa = (a, b, t) => ({ left: mistura(a.left, b.left, t), top: mistura(a.top, b.top, t), width: mistura(a.width, b.width, t), height: mistura(a.height, b.height, t) });
    function por(el, a, x, y, sx, sy) {
      el.style.transform = 'translate(' + (x - a.left).toFixed(1) + 'px,' + (y - a.top).toFixed(1) + 'px) scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
    }
    // Cada peça é encaixada na caixa que vai de onde ela está até onde fica na abertura, centrada na altura.
    function encaixar(el, a, r) {
      const s = r.width / a.width;
      por(el, a, r.left, r.top + (r.height - a.height * s) / 2, s, s);
    }

    function quadro() {
      if (!ligada) return;
      if (!base) medir();
      const L = logo.getBoundingClientRect();
      if (L.bottom < 0 || L.top > innerHeight) return desistir();
      const H = h1.getBoundingClientRect(), P = apoio.getBoundingClientRect();
      const [I, N, T, B, M] = base;
      // Pulou (clique, tecla ou rolagem) ou acabou: termina a passagem depressa, junto com a saída das faixas.
      visto += ((saiu ? 1 : mostrado) - visto) * (saiu ? 0.25 : 0.14);
      const g = suave(0.32, 1, visto);

      encaixar(svg, I, caixa(I, L, g));
      // O h1 ocupa a coluna toda: o alvo é o texto, que a cópia já tem no tamanho certo.
      const texto = caixa(N, { left: H.left, top: H.top, width: T.width, height: T.height }, g);
      encaixar(caixaNome, N, texto);
      encaixar(titulo, T, texto);
      caixaNome.style.opacity = (1 - suave(0.3, 0.65, g)).toFixed(3);
      titulo.style.opacity = suave(0.4, 0.85, g).toFixed(3);
      // A barra vai para baixo da frase, que entra quando a tela sai.
      const r = caixa(B, { left: P.left, top: P.bottom + 10, width: P.width, height: B.height }, g);
      por(caixaBarra, B, r.left, r.top, r.width / B.width, 1);
      por(numero, M, M.left + r.left + r.width - M.right, M.top + r.top - B.top, 1, 1);

      if (!saiu || visto < 0.999) requestAnimationFrame(quadro);
    }
    requestAnimationFrame(quadro);
  });
})();
