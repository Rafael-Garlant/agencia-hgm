/* Agência HGM: página Sites, montada de dados/sites.js. */
(function () {
  'use strict';

  const P = window.HGM_P;
  const esc = P.esc;
  const sites = window.HGM_SITES || [];
  const externo = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 14L14 6M7 6h7v7"/></svg>';

  // O print do computador numa janela e o do celular por cima; os dois levam ao site, mas só o botão entra no Tab.
  document.querySelector('[data-sites]').innerHTML = sites.map((s, i) =>
    '<article class="site revela" id="' + s.id + '" style="--atraso:' + (i ? 80 : 0) + 'ms" aria-labelledby="site-' + s.id + '">' +
      '<a class="site-telas" href="' + s.url + '" target="_blank" rel="noopener" tabindex="-1" aria-hidden="true">' +
        '<span class="site-janela"><span class="site-barra"><i></i><i></i><i></i><span>' + esc(s.dominio) + '</span></span>' +
        P.img(s.pc, '', { tamanhos: '(min-width: 1100px) 720px, 92vw' }) + '</span>' +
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
