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

  // Cartão: no celular a imagem aparece com ~370 px; o tamanho declarado é menor de propósito, para a versão de 800 px bastar até em tela 3x (iPhone).
  const TAMANHO_CARTAO = '(min-width: 700px) 400px, 260px';

  // src fica na original (o visualizador lê dele); srcset deixa o navegador pegar a versão de 800 px (campo m) quando ela serve.
  function img(i, alt, extra) {
    const e = extra || {};
    const srcset = i.m ? ' srcset="' + i.m + ' 800w, ' + i.src + ' ' + i.l + 'w" sizes="' + (e.tamanhos || TAMANHO_CARTAO) + '"' : '';
    return '<img src="' + i.src + '"' + srcset + ' alt="' + esc(alt) + '" width="' + i.l + '" height="' + i.a + '"' +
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
    if (cat.capa) return cat.capa;
    if (cat.modo === 'galeria') return cat.imagens[0];
    if (cat.modo === 'videos') return cat.projetos.length ? cat.projetos[0].capa : null;
    const p = cat.projetos.find((x) => x.imagens.length);
    return p ? p.imagens[0] : null;
  }

  // Três quadros oblíquos, como as faixas do logo, com capas de vídeo; a primeira vai no do meio, o maior.
  function quadros(capas) {
    return [capas[1], capas[0], capas[2]].map((c) => '<i>' + (c ? img(c, '') : '') + '</i>').join('');
  }

  // Cartão do vídeo: só a capa. O MP4 fica em data-previa e só baixa na prévia do computador (site.js).
  function visor(area, cat, video, extra) {
    const e = extra || {};
    return '<a class="visor' + (e.classe ? ' ' + e.classe : '') + '" href="' + link(area, cat, video) + '" data-previa="' + video.video + '"' + (e.atributos ? ' ' + e.atributos : '') + '>' +
      img(video.capa, '', { atributos: 'class="visor-capa"' }) +
      '<span class="visor-topo"><span>' + esc(cat.nome) + '</span></span>' +
      '<span class="visor-play" aria-hidden="true">' + I.play + '</span>' +
      '<span class="visor-nome"><strong>' + esc(video.nome) + '</strong></span>' +
      '</a>';
  }

  // Player da página do vídeo: com preload="none", só a capa baixa antes do play.
  function player(video) {
    return '<div class="palco revela"><video class="player" controls playsinline preload="none" src="' + video.video + '" poster="' + video.capa.src + '"' +
      ' width="' + video.capa.l + '" height="' + video.capa.a + '" aria-label="' + esc('Vídeo: ' + video.nome) + '"></video></div>';
  }

  function achar(lista, id) {
    return (lista || []).find((x) => x.id === id) || null;
  }

  window.HGM_P = { dados, esc, link, img, contar, capaDaCategoria, quadros, visor, player, achar };
})();
