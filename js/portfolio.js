/* Agência HGM: leitura de dados/portfolio.js e as peças de HTML que o Início e os Projetos usam. */
(function () {
  'use strict';

  const dados = window.HGM_PORTFOLIO || { areas: [] };
  const I = window.HGM.ICONES;

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // Endereço de cada nível. Parâmetros, e não pastas, para abrir igual por file://, no Pages e no domínio.
  function link(area, categoria, projeto) {
    const p = ['area=' + encodeURIComponent(area.id)];
    if (categoria) p.push('categoria=' + encodeURIComponent(categoria.id));
    if (projeto) p.push('projeto=' + encodeURIComponent(projeto.id));
    return 'projetos.html?' + p.join('&');
  }

  function img(i, alt, extra) {
    const e = extra || {};
    return '<img src="' + i.src + '" alt="' + esc(alt) + '" width="' + i.l + '" height="' + i.a + '"' +
      (e.cedo ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async"' +
      (e.atributos ? ' ' + e.atributos : '') + '>';
  }

  // Projetos e imagens de uma categoria, contados para os rótulos.
  function contar(cat) {
    if (cat.modo === 'galeria') return { texto: cat.imagens.length + (cat.imagens.length === 1 ? ' foto' : ' fotos'), n: cat.imagens.length };
    const n = cat.projetos.length;
    if (cat.modo === 'videos') return { texto: n + (n === 1 ? ' vídeo' : ' vídeos'), n };
    return { texto: n + (n === 1 ? ' projeto' : ' projetos'), n };
  }

  function capaDaCategoria(cat) {
    if (cat.modo === 'galeria') return cat.imagens[0];
    const p = cat.projetos.find((x) => x.imagens.length);
    return p ? p.imagens[0] : null;
  }

  function visor(area, cat, video, extra) {
    const e = extra || {};
    const tag = e.semLink ? 'div' : 'a';
    return '<' + tag + ' class="visor' + (e.classe ? ' ' + e.classe : '') + '"' + (e.semLink ? '' : ' href="' + link(area, cat, video) + '"') + (e.atributos ? ' ' + e.atributos : '') + '>' +
      '<span class="visor-topo"><span>' + esc(cat.nome) + '</span><span class="formato">9:16</span></span>' +
      '<span class="visor-play" aria-hidden="true">' + I.play + '</span>' +
      '<span class="visor-nome"><strong>' + esc(video.nome) + '</strong><span>Vídeo em breve</span></span>' +
      '</' + tag + '>';
  }

  function achar(lista, id) {
    return (lista || []).find((x) => x.id === id) || null;
  }

  window.HGM_P = { dados, esc, link, img, contar, capaDaCategoria, visor, achar };
})();
