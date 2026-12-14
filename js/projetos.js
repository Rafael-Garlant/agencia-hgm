/* Agência HGM: Projetos. Uma página só, que mostra o nível pedido no endereço:
   projetos.html                                    todas as áreas
   projetos.html?area=design                        uma área e as categorias
   projetos.html?area=design&categoria=...          os projetos da categoria (ou a galeria, em fotografia)
   projetos.html?area=design&categoria=...&projeto=... um projeto */
(function () {
  'use strict';

  const P = window.HGM_P;
  const I = window.HGM.ICONES;
  const esc = P.esc;
  const main = document.querySelector('[data-projetos]');
  const q = new URLSearchParams(location.search);
  const areas = P.dados.areas;

  const area = P.achar(areas, q.get('area'));
  const cat = area && P.achar(area.categorias, q.get('categoria'));
  const projeto = cat && P.achar(cat.projetos, q.get('projeto'));

  // ---------- peças ----------

  function trilha(itens) {
    return '<nav aria-label="Você está em"><ol class="trilha">' + itens.map((x, i) =>
      i === itens.length - 1 ? '<li><span aria-current="page">' + esc(x[0]) + '</span></li>' : '<li><a href="' + x[1] + '">' + esc(x[0]) + '</a></li>'
    ).join('') + '</ol></nav>';
  }

  function titulo(texto, classe) {
    // Quebra o título em linhas de até ~22 letras para a máscara de cada linha.
    const palavras = texto.split(' ');
    const linhas = [];
    let atual = '';
    palavras.forEach((p) => {
      if (atual && (atual + ' ' + p).length > 22) { linhas.push(atual); atual = p; }
      else atual = atual ? atual + ' ' + p : p;
    });
    linhas.push(atual);
    return '<h1 class="titulo ' + (classe || 't-gigante') + ' titulo-revela">' + linhas.map((l) => '<span class="linha"><span>' + esc(l) + '</span></span>').join('') + '</h1>';
  }

  // objeto: o 3D da área, na coluna da direita; com ele, a trilha e os dados vão para a coluna do título.
  function capa(itensTrilha, h1, apoio, dados, objeto) {
    const t = itensTrilha ? trilha(itensTrilha) : '';
    const texto = h1 + (apoio ? '<p class="apoio revela">' + apoio + '</p>' : '');
    const d = dados ? '<p class="capa-dados revela">' + esc(dados) + '</p>' : '';
    if (objeto) return '<section class="capa capa--objeto"><div class="moldura"><div class="capa-linha"><div>' + t + texto + d + '</div>' + objeto + '</div></div></section>';
    return '<section class="capa"><div class="moldura">' + t + '<div class="capa-linha"><div>' + texto + '</div>' + d + '</div></div></section>';
  }

  const ir = '<span class="ir-mini" aria-hidden="true">' + I.seta + '</span>';

  function cartaoCategoria(a, c, i) {
    // A capa da HGM já é uma cena inteira: sem o fundo e a margem que a camisa solta recebe.
    const camisa = c.modo === 'camisas' && !c.capa;
    let imagem;
    if (c.capa) {
      imagem = '<div class="item-imagem">' + P.img(c.capa, '') + '</div>';
    } else if (c.modo === 'videos') {
      imagem = '<div class="item-imagem item-imagem--video" aria-hidden="true">' + P.quadros(c.projetos.map((v) => v.capa)) + '</div>';
    } else if (c.modo === 'galeria' && c.imagens.length >= 3) {
      imagem = '<div class="item-imagem"><div class="mosaico-capa">' + c.imagens.slice(0, 3).map((im) => P.img(im, '')).join('') + '</div></div>';
    } else {
      const im = P.capaDaCategoria(c);
      imagem = '<div class="item-imagem' + (camisa ? ' item-imagem--camisa' : '') + '">' + (im ? P.img(im, '') : '') + '</div>';
    }
    return '<a class="item revela' + (camisa ? ' item--camisa' : '') + '" style="--atraso:' + i * 70 + 'ms" href="' + P.link(a, c) + '">' + ir +
      '<div class="faixa-revela">' + imagem + '</div><div class="item-texto"><strong>' + esc(c.nome) + '</strong><span>' + P.contar(c).texto + '</span></div></a>';
  }

  function cartaoProjeto(a, c, p, i) {
    const im = p.capa || p.imagens[0];
    const rotulo = c.modo === 'apresentacao' ? (p.forma === 'paginas' ? p.imagens.length + ' páginas' : 'Apresentação') : p.imagens.length + (p.imagens.length === 1 ? ' imagem' : ' imagens');
    return '<a class="item revela' + (c.modo === 'camisas' ? ' item--camisa' : '') + (c.modo === 'apresentacao' ? ' item--apresentacao' : '') + (p.forma === 'paginas' ? ' item--paginas' : '') + '" style="--atraso:' + (i % 3) * 70 + 'ms" href="' + P.link(a, c, p) + '">' + ir +
      '<div class="faixa-revela"><div class="item-imagem">' + (im ? P.img(im, p.nome) : '') + '</div></div>' +
      '<div class="item-texto"><strong>' + esc(p.nome) + '</strong><span>' + rotulo + '</span></div></a>';
  }

  function vizinhos(anterior, proximo) {
    return '<nav class="vizinhos" aria-label="Outros projetos">' +
      (anterior ? '<a class="vizinho" href="' + anterior[1] + '"><span>' + I.voltar + 'Anterior</span><strong>' + esc(anterior[0]) + '</strong></a>' : '<span></span>') +
      (proximo ? '<a class="vizinho vizinho--proximo" href="' + proximo[1] + '"><span>Próximo' + I.seta + '</span><strong>' + esc(proximo[0]) + '</strong></a>' : '') +
      '</nav>';
  }

  function miniaturas(lista, grupo, alt, classe) {
    return '<div class="colunas' + (classe ? ' ' + classe : '') + '">' + lista.map((im, i) =>
      '<button type="button" class="miniatura faixa-revela" style="--atraso:' + (i % 4) * 60 + 'ms" data-vis="' + grupo + '" data-legenda="' + esc(alt(im, i)) + '" aria-label="Ampliar: ' + esc(alt(im, i)) + '">' +
      P.img(im, alt(im, i), { tamanhos: '(min-width: 700px) 450px, 260px' }) + '</button>'
    ).join('') + '</div>';
  }

  // ---------- níveis ----------

  const T = 'Projetos';
  const raiz = [T, 'projetos.html'];

  function geral() {
    definir('Projetos', 'Projetos da Agência HGM em design, audiovisual e fotografia.');
    return capa(null, titulo('Criando o extraordinário a partir do comum.'), 'Aqui está algumas das empresas que foram completamente transformadas pela excelência e qualidade de nossos serviços.') +
      areas.map((a) =>
        '<section class="bloco-area" aria-labelledby="area-' + a.id + '"><div class="moldura">' +
        '<div class="cabeca cabeca--lado"><h2 class="titulo t-grande titulo-revela" id="area-' + a.id + '"><span class="linha"><span>' + esc(a.nome) + '</span></span></h2>' +
        '<div class="revela"><a class="link-seta" href="' + P.link(a) + '">Ver tudo em ' + esc(a.nome) + I.seta + '</a></div></div>' +
        '<div class="grade">' + a.categorias.map((c, i) => cartaoCategoria(a, c, i)).join('') + '</div></div></section>'
      ).join('') + blocoSites();
  }

  // Os sites (dados/sites.js) têm página própria; aqui, um cartão para cada, que leva ao site na página Sites.
  function blocoSites() {
    const sites = window.HGM_SITES || [];
    if (!sites.length) return '';
    return '<section class="bloco-area" aria-labelledby="area-sites"><div class="moldura">' +
      '<div class="cabeca cabeca--lado"><h2 class="titulo t-grande titulo-revela" id="area-sites"><span class="linha"><span>Sites</span></span></h2>' +
      '<div class="revela"><a class="link-seta" href="sites.html">Ver tudo em Sites' + I.seta + '</a></div></div>' +
      '<div class="grade">' + sites.map((s, i) =>
        '<a class="item item--site revela" style="--atraso:' + i * 70 + 'ms" href="sites.html#' + s.id + '">' + ir +
        '<div class="faixa-revela"><div class="item-imagem">' + P.img(s.pc, s.nome) + '</div></div>' +
        '<div class="item-texto"><strong>' + esc(s.nome) + '</strong><span>' + esc(s.tipo) + '</span></div></a>'
      ).join('') + '</div></div></section>';
  }

  // O 3D da capa de cada área: a câmera (camera/), a caneta e a linha do tempo (capa-3d/).
  const OBJETOS = { fotografia: 'data-camera', design: 'data-capa3d="caneta"', audiovisual: 'data-capa3d="linha"' };

  function nivelArea() {
    const total = area.categorias.reduce((s, c) => s + P.contar(c).n, 0);
    const unidade = area.id === 'fotografia' ? ' fotos' : area.id === 'audiovisual' ? ' vídeos' : ' projetos';
    definir(area.nome, area.nome + ' na Agência HGM: ' + area.categorias.map((c) => c.nome.toLowerCase()).join(', ') + '.');
    const objeto = OBJETOS[area.id] ? '<div class="capa-objeto" ' + OBJETOS[area.id] + '></div>' : null;
    return capa([raiz, [area.nome]], titulo(area.nome), null, area.categorias.length + ' categorias, ' + total + unidade, objeto) +
      '<section class="bloco-area" aria-label="Categorias"><div class="moldura"><div class="grade">' +
      area.categorias.map((c, i) => cartaoCategoria(area, c, i)).join('') + '</div></div></section>';
  }

  function nivelCategoria() {
    definir(cat.nome + ' | ' + area.nome, cat.nome + ', em ' + area.nome.toLowerCase() + ', pela Agência HGM.');
    const t = [raiz, [area.nome, P.link(area)], [cat.nome]];
    let corpo;
    if (cat.modo === 'galeria') {
      corpo = miniaturas(cat.imagens, 'galeria', (im, i) => cat.nome + ', foto ' + (i + 1) + ' de ' + cat.imagens.length);
    } else if (cat.modo === 'videos') {
      corpo = '<div class="visores">' + cat.projetos.map((v, i) => P.visor(area, cat, v, { classe: 'revela', atributos: 'style="--atraso:' + i * 70 + 'ms" data-inclina="6"' })).join('') + '</div>';
    } else {
      corpo = '<div class="grade">' + cat.projetos.map((p, i) => cartaoProjeto(area, cat, p, i)).join('') + '</div>';
    }
    const irmas = area.categorias;
    const k = irmas.indexOf(cat);
    const ant = irmas[k - 1], prox = irmas[k + 1];
    return capa(t, titulo(cat.nome), null, P.contar(cat).texto) +
      '<section class="bloco-area" aria-label="' + esc(cat.nome) + '"><div class="moldura">' + corpo +
      vizinhos(ant && [ant.nome, P.link(area, ant)], prox && [prox.nome, P.link(area, prox)]) + '</div></section>';
  }

  function nivelProjeto() {
    definir(projeto.nome + ' | ' + cat.nome, projeto.nome + ': ' + cat.nome.toLowerCase() + ' pela Agência HGM.');
    const t = [raiz, [area.nome, P.link(area)], [cat.nome, P.link(area, cat)], [projeto.nome]];
    const n = projeto.imagens.length;
    let corpo, dados = '';
    if (cat.modo === 'videos') {
      corpo = P.player(projeto);
    } else if (cat.modo === 'apresentacao' && projeto.forma === 'continua') {
      // As fatias são uma imagem só, cortada para carregar aos poucos: emendadas, sem espaço.
      corpo = '<div class="continua revela">' + projeto.imagens.map((im, i) =>
        P.img(im, i === 0 ? 'Apresentação da identidade visual de ' + projeto.nome : '', { cedo: i === 0, tamanhos: '(min-width: 1160px) 1120px, (min-width: 700px) 100vw, 260px' })).join('') + '</div>';
      dados = 'Criação de identidade visual';
    } else if (cat.modo === 'apresentacao') {
      corpo = '<div class="paginas">' + projeto.imagens.map((im, i) =>
        '<button type="button" class="faixa-revela" data-vis="paginas" data-legenda="Página ' + (i + 1) + ' de ' + n + '" aria-label="Ampliar a página ' + (i + 1) + ' de ' + n + '">' +
        P.img(im, projeto.nome + ', página ' + (i + 1) + ' de ' + n + ' da apresentação', { cedo: i === 0, tamanhos: '(min-width: 1320px) 1280px, (min-width: 700px) 100vw, 260px' }) + '</button>').join('') + '</div>';
      dados = n + ' páginas';
    } else if (cat.modo === 'camisas') {
      const cores = [];
      projeto.imagens.forEach((im) => { if (!cores.includes(im.cor)) cores.push(im.cor); });
      corpo = '<div class="vitrines">' + cores.map((cor) =>
        '<div class="vitrine revela" data-luz>' + projeto.imagens.filter((im) => im.cor === cor).map((im) =>
          '<button type="button" data-vis="camisas" data-legenda="' + esc(projeto.nome + ', ' + im.nome.toLowerCase()) + '" aria-label="Ampliar: ' + esc(im.nome) + '">' +
          '<span class="vitrine-rotulo">' + esc(im.lado ? im.lado.charAt(0).toUpperCase() + im.lado.slice(1) : im.nome) + '</span>' +
          P.img(im, 'Camisa ' + projeto.nome + ', ' + im.nome.toLowerCase(), { tamanhos: '(min-width: 900px) 450px, 45vw' }) + '</button>').join('') +
        '<p class="vitrine-legenda"><span>' + (cor ? 'Camisa ' + cor : 'Camisa') + '</span><span>' + esc(projeto.nome) + '</span></p></div>'
      ).join('') + '</div>';
      dados = n + (n === 1 ? ' imagem' : ' imagens');
    } else {
      corpo = miniaturas(projeto.imagens, 'artes', (im) => im.nome, 'colunas--artes');
      dados = n + ' artes';
    }
    const lista = cat.projetos;
    const k = lista.indexOf(projeto);
    const ant = lista[(k - 1 + lista.length) % lista.length];
    const prox = lista[(k + 1) % lista.length];
    const mostrarVizinhos = lista.length > 1;
    return capa(t, titulo(projeto.nome), null, dados || null) +
      '<section class="bloco-area bloco-projeto" aria-label="' + esc(projeto.nome) + '"><div class="moldura">' + corpo +
      (mostrarVizinhos ? vizinhos([ant.nome, P.link(area, cat, ant)], [prox.nome, P.link(area, cat, prox)]) : '') +
      '</div></section>';
  }

  function naoAchou() {
    definir('Projeto não encontrado', 'Projeto não encontrado no site da Agência HGM.');
    return '<section class="capa"><div class="moldura"><div class="vazio"><h1 class="titulo t-grande">Não encontramos esta página</h1>' +
      '<p>O endereço pode ter mudado. Veja todos os projetos por área.</p>' +
      '<a class="botao" href="projetos.html">' + I.seta + 'Ver todos os projetos</a></div></div></section>';
  }

  function definir(nome, descricao) {
    document.title = nome + ' | Agência HGM';
    const d = document.querySelector('meta[name="description"]');
    if (d) d.setAttribute('content', descricao);
    if (area) {
      const atual = document.querySelector('.menu a[href="projetos.html?area=' + area.id + '"]');
      if (atual) atual.setAttribute('aria-current', 'page');
    }
  }

  // ---------- montagem ----------

  let html;
  const pediuArea = q.has('area');
  if (!pediuArea) html = geral();
  else if (!area || (q.has('categoria') && !cat) || (q.has('projeto') && !projeto)) html = naoAchou();
  else if (projeto) html = nivelProjeto();
  else if (cat) html = nivelCategoria();
  else html = nivelArea();

  main.innerHTML = html;
  window.HGM.ligar(main);

  // O 3D da capa só é baixado na página da área dele.
  const objeto = main.querySelector('[data-camera], [data-capa3d]');
  if (objeto) {
    const camera = objeto.hasAttribute('data-camera');
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = camera ? 'camera/camera.css' : 'capa-3d/capa-3d.css';
    document.head.appendChild(css);
    const baixar = () => {
      (camera ? ['camera/camera.js'] : ['capa-3d/nucleo.js', 'capa-3d/' + objeto.dataset.capa3d + '.js']).forEach((src) => {
        const js = document.createElement('script');
        js.src = src;
        js.async = false; // na ordem: o núcleo antes do objeto
        document.body.appendChild(js);
      });
    };
    // Montar o 3D trava o desenho da tela de carregamento (js/carregamento.js): com ela na frente, espera ela sair.
    if (document.documentElement.classList.contains('carregando')) document.addEventListener('hgm:carregado', baixar, { once: true });
    else baixar();
  }

  // As camisas de uniforme, nas vitrines e nos cartões, viram tecido (js/tecido.js), também depois da tela de carregamento. O núcleo dos 3D vem antes,
  // pela compilação do shader sem travar a tela.
  if (main.querySelector('.vitrine, .item--camisa')) {
    const tecido = () => ['capa-3d/nucleo.js', 'js/tecido.js'].forEach((src) => {
      const js = document.createElement('script');
      js.src = src;
      js.async = false;
      document.body.appendChild(js);
    });
    if (document.documentElement.classList.contains('carregando')) document.addEventListener('hgm:carregado', tecido, { once: true });
    else tecido();
  }
})();
