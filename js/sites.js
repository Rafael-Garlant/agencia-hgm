/* Agência HGM: página Sites, montada de dados/sites.js. */
(function () {
  'use strict';

  const P = window.HGM_P;
  const esc = P.esc;
  const sites = window.HGM_SITES || [];
  const externo = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7"/></svg>';

  // A página inteira numa janela do tamanho de uma tela, descendo sozinha, e o print do celular por cima; os dois levam ao site,
  // mas só o botão entra no Tab.
  document.querySelector('[data-sites]').innerHTML = sites.map((s, i) =>
    '<article class="site revela" id="' + s.id + '" style="--atraso:' + (i ? 80 : 0) + 'ms" aria-labelledby="site-' + s.id + '">' +
      '<a class="site-telas" href="' + s.url + '" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">' +
        '<span class="site-janela"><span class="site-barra"><i></i><i></i><i></i><span>' + esc(s.dominio) + '</span></span>' +
        '<span class="site-tela">' + P.img(s.pagina, '', { tamanhos: '(min-width: 1100px) 720px, 92vw' }) + '<span class="site-rolagem"><i></i></span></span></span>' +
        '<span class="site-celular">' + P.img(s.celular, '') + '</span>' +
      '</a>' +
      '<div class="site-texto">' +
        '<p class="rotulo">' + esc(s.tipo) + '</p>' +
        '<h2 class="titulo t-medio" id="site-' + s.id + '">' + esc(s.nome) + '</h2>' +
        '<p class="apoio">' + esc(s.texto) + '</p>' +
        '<a class="botao" href="' + s.url + '" target="_blank" rel="noopener">' + externo + 'Visitar o site<span class="vh"> (abre em outra aba)</span></a>' +
        '<p class="site-endereco">' + esc(s.dominio) + '</p>' +
      '</div>' +
    '</article>'
  ).join('');
  window.HGM.ligar(document);

  // A página desce devagar até o fim, para um pouco, volta ao topo e recomeça, como no portfólio do Rafael. É uma animação
  // do próprio navegador, que pausa fora da tela e com a aba escondida; com movimento reduzido, a página fica no topo.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) document.querySelectorAll('.site-tela').forEach((tela) => {
    const img = tela.querySelector('img');
    const polegar = tela.querySelector('.site-rolagem i');
    let curso = 0, fatia = 1, ciclo = null, visivel = false;
    const em = (pos) => ({ transform: 'translate3d(0,' + (-pos).toFixed(1) + 'px,0)' });
    // A barrinha anda na própria altura: no fim da página, encosta no pé do trilho.
    const polegarEm = (pos) => ({ transform: 'translate3d(0,' + (curso ? (pos / curso) * ((1 - fatia) / fatia) * 100 : 0).toFixed(2) + '%,0)' });
    function comecar() {
      // Acelera até a velocidade máxima em 2/3 de segundo (a curva t² é a do movimento acelerado) e segue nela.
      const c = curso, maxima = Math.max(150, c / 12), acel = maxima * 1.5;
      const dAcel = Math.min(c, (maxima * maxima) / acel / 2), tAcel = Math.sqrt((2 * dAcel) / acel), tReta = (c - dAcel) / maxima;
      const espera = 0.8, fim = 1.6, volta = 1.4, total = espera + tAcel + tReta + fim + volta;
      const quadros = (f) => [
        Object.assign({ offset: 0 }, f(0)),
        Object.assign({ offset: espera / total, easing: 'cubic-bezier(.333,0,.667,.333)' }, f(0)),
        Object.assign({ offset: (espera + tAcel) / total }, f(dAcel)),
        Object.assign({ offset: (espera + tAcel + tReta) / total }, f(c)),
        Object.assign({ offset: (espera + tAcel + tReta + fim) / total, easing: 'cubic-bezier(.16,1,.3,1)' }, f(c)),
        Object.assign({ offset: 1 }, f(0)),
      ];
      const opc = { duration: total * 1000, iterations: Infinity };
      ciclo = [img.animate(quadros(em), opc), polegar.animate(quadros(polegarEm), opc)];
    }
    function ligar() {
      if (!curso) return;
      if (visivel && !document.hidden) ciclo ? ciclo.forEach((a) => a.play()) : comecar();
      else if (ciclo) ciclo.forEach((a) => a.pause());
    }
    // A altura vem da proporção da imagem, já antes de ela baixar; mudou (outra largura de tela), recomeça do topo.
    function medir() {
      const c = Math.max(0, img.offsetHeight - tela.clientHeight);
      fatia = Math.min(1, tela.clientHeight / Math.max(1, img.offsetHeight));
      polegar.style.height = (fatia * 100).toFixed(2) + '%';
      if (Math.abs(c - curso) < 1) return;
      curso = c;
      if (ciclo) ciclo.forEach((a) => a.cancel());
      ciclo = null;
      ligar();
    }
    new ResizeObserver(medir).observe(tela);
    new IntersectionObserver((e) => {
      visivel = e[e.length - 1].isIntersecting;
      ligar();
    }, { threshold: 0.3 }).observe(tela);
    document.addEventListener('visibilitychange', ligar);
  });

  // O notebook 3D da capa (capa-3d/), como os objetos das áreas em js/projetos.js: o estilo já, os scripts depois da tela de carregamento.
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'capa-3d/capa-3d.css';
  document.head.appendChild(css);
  const baixar = () => ['capa-3d/nucleo.js', 'capa-3d/notebook.js'].forEach((src) => {
    const js = document.createElement('script');
    js.src = src;
    js.async = false; // na ordem: o núcleo antes do objeto
    document.body.appendChild(js);
  });
  if (document.documentElement.classList.contains('carregando')) document.addEventListener('hgm:carregado', baixar, { once: true });
  else baixar();

  // O cartão de Projetos leva a sites.html#<id>: o navegador procura a âncora antes de o site existir na página.
  const alvo = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (alvo) alvo.scrollIntoView();
})();
