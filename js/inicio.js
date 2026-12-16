/* Agência HGM: Início. Monta as áreas e os destaques a partir dos dados, e anima a abertura. */
(function () {
  'use strict';

  const P = window.HGM_P;
  const I = window.HGM.ICONES;
  const $ = (s) => document.querySelector(s);
  const areas = P.dados.areas;
  const area = (id) => P.achar(areas, id);

  // ---------- áreas ----------

  // Capa de cada área: a da pasta CAPAS do Drive; sem ela, categoria e projeto preferidos; se sumirem, a primeira imagem que houver.
  const CAPAS = { design: ['criacao-de-identidade-visual', 'havoc-esports'], fotografia: ['ensaios-para-marcas'] };

  function capaDaArea(a) {
    if (a.capa) return a.capa;
    const pref = CAPAS[a.id];
    const cat = (pref && P.achar(a.categorias, pref[0])) || a.categorias[0];
    if (!cat) return null;
    if (pref && pref[1] && cat.projetos) {
      const p = P.achar(cat.projetos, pref[1]);
      if (p && p.imagens.length) return p.imagens[0];
    }
    return P.capaDaCategoria(cat);
  }

  function montarAreas() {
    const alvo = $('[data-areas]');
    alvo.innerHTML = areas.map((a, i) => {
      const capa = capaDaArea(a);
      // Audiovisual sem capa da HGM mostra os quadros dos vídeos, não a capa de um vídeo só.
      const quadros = a.id === 'audiovisual' && !a.capa;
      const capasDeVideo = quadros ? intercalar(a.categorias.map((c) => (c.projetos || []).map((v) => v.capa)), 3) : [];
      const fundo = quadros || !capa
        ? '<span class="area-fundo area-fundo--video" aria-hidden="true">' + P.quadros(capasDeVideo) + '</span>'
        : '<span class="area-fundo">' + P.img(capa, '') + '</span>';
      const n = a.categorias.length;
      return '<a class="area area--' + a.id + ' revela" style="--atraso:' + i * 90 + 'ms" href="' + P.link(a) + '" data-inclina="3">' + fundo +
        '<span class="ir" aria-hidden="true">' + I.seta + '</span>' +
        '<h3 class="titulo">' + P.esc(a.nome) + '</h3>' +
        '<span class="contagem">' + n + (n === 1 ? ' categoria' : ' categorias') + '</span>' +
        '<ul>' + a.categorias.map((c) => '<li>' + P.esc(c.nome) + '</li>').join('') + '</ul></a>';
    }).join('') + cartaoSites(areas.length);
  }

  // Sites (dados/sites.js) não são uma área do portfólio: cartão largo, depois das áreas, com a capa da HGM à direita.
  function cartaoSites(i) {
    const sites = window.HGM_SITES || [];
    if (!sites.length) return '';
    return '<a class="area area--sites revela" style="--atraso:' + i * 90 + 'ms" href="sites.html" data-inclina="3">' +
      (window.HGM_SITES_CAPA ? '<span class="area-fundo">' + P.img(window.HGM_SITES_CAPA, '') + '</span>' : '') +
      '<span class="ir" aria-hidden="true">' + I.seta + '</span>' +
      '<h3 class="titulo">Sites</h3>' +
      '<span class="contagem">' + sites.length + (sites.length === 1 ? ' site' : ' sites') + '</span>' +
      '<ul>' + sites.map((s) => '<li>' + P.esc(s.nome) + '</li>').join('') + '</ul></a>';
  }

  // ---------- destaques de design ----------

  const CAPA_ARTES = { esports: /gameday/i, empresarial: /nina/i };

  function montarDesign() {
    const d = area('design');
    if (!d) return;
    const pecas = [];
    // Os uniformes ficam fora dos destaques do início, a pedido do Rafael: aparecem só em Projetos.
    d.categorias.filter((cat) => cat.modo !== 'camisas').forEach((cat) => {
      (cat.projetos || []).slice(0, 8).forEach((p) => {
        if (!p.imagens.length) return;
        const preferida = CAPA_ARTES[p.id] && p.imagens.find((x) => CAPA_ARTES[p.id].test(x.nome));
        pecas.push({ cat, p, imagem: p.capa || preferida || p.imagens[0] });
      });
    });
    $('[data-destaque-design]').innerHTML = pecas.map((x) => {
      // Imagem deitada (as páginas da apresentação e as capas) vai num cartão largo com a proporção dela, para não perder os lados.
      const larga = x.imagem.l > x.imagem.a;
      return '<a class="peca' + (larga ? ' peca--larga" style="--proporcao:' + (x.imagem.l / x.imagem.a).toFixed(3) : '') + '" href="' + P.link(d, x.cat, x.p) + '"><figure>' +
        '<div class="peca-imagem faixa-revela">' + P.img(x.imagem, x.p.nome + ', ' + x.cat.nome) + '</div>' +
        '<figcaption><strong>' + P.esc(x.p.nome) + '</strong><span>' + P.esc(x.cat.nome) + '</span></figcaption></figure></a>';
    }).join('');
  }

  // ---------- destaques de audiovisual: um vídeo de cada categoria, depois o segundo de cada ----------

  function intercalar(listas, total) {
    const saida = [];
    for (let i = 0; saida.length < total && listas.some((l) => l.length > i); i++) {
      listas.forEach((l) => { if (l[i] && saida.length < total) saida.push(l[i]); });
    }
    return saida;
  }

  function montarVideos() {
    const a = area('audiovisual');
    if (!a) return;
    const listas = a.categorias.map((c) => (c.projetos || []).map((v) => ({ c, v })));
    $('[data-destaque-videos]').innerHTML = intercalar(listas, 5)
      .map((x, i) => P.visor(a, x.c, x.v, { classe: 'revela', atributos: 'style="--atraso:' + i * 70 + 'ms" data-inclina="6"' }))
      .join('');
  }

  // ---------- destaques de fotografia ----------

  // Uma coluna por categoria, cada uma com a sua velocidade na rolagem.
  function montarFotos() {
    const a = area('fotografia');
    if (!a) return;
    const fatores = [0.03, 0.09, 0.05];
    $('[data-destaque-fotos]').innerHTML = a.categorias.map((c, k) =>
      '<div class="fotos-coluna" data-paralaxe="' + fatores[k % 3] + '">' +
      '<a class="titulo-coluna" href="' + P.link(a, c) + '"><strong>' + P.esc(c.nome) + '</strong><span>' + P.contar(c).texto + '</span></a>' +
      (c.imagens || []).slice(0, 2).map((im, i) =>
        '<a class="foto faixa-revela" style="--atraso:' + i * 120 + 'ms" href="' + P.link(a, c) + '" tabindex="-1">' + P.img(im, c.nome + ', foto ' + (i + 1)) + '</a>'
      ).join('') + '</div>'
    ).join('');
  }

  // ---------- abertura: faixas oblíquas, como as do logo, que se afastam do mouse ----------

  function abertura() {
    const secao = $('.abertura');
    const canvas = $('canvas', secao);
    const ctx = canvas.getContext('2d');
    const logo = $('.abertura-logo img');
    const caixaLogo = logo.parentNode;
    const movimento = window.HGM.comMovimento();
    const fino = window.HGM.mouse.matches;
    const ANGULO = -4 * Math.PI / 180;
    let L = 0, A = 0, dpr = 1, linhas = [], espaco = 16;
    let mx = -9999, my = -9999, alvoX = -9999, alvoY = -9999;
    let visivel = true, raf = 0, inicio = 0, antes = 0, lentos = 0, quadros = 0, ultimo = 0, mexeu = 0;
    // forca: o quanto o mouse afasta as faixas agora; sobe ao entrar e desce ao sair, sem liga e desliga seco.
    let dentro = false, forca = 0;

    function gerar() {
      const r = secao.getBoundingClientRect();
      L = r.width;
      A = r.height;
      dpr = Math.min(fino ? 1.75 : 1.5, devicePixelRatio || 1);
      canvas.width = Math.round(L * dpr);
      canvas.height = Math.round(A * dpr);
      espaco = L < 700 ? 22 : espaco;
      // A diagonal cobre a tela inclinada.
      const diag = Math.hypot(L, A);
      const n = Math.ceil(diag / espaco);
      linhas = [];
      for (let i = 0; i < n; i++) {
        const segs = [];
        let x = -diag * 0.1 - Math.random() * 200;
        while (x < diag * 1.1) {
          const c = 20 + Math.random() * (Math.random() < 0.2 ? 260 : 90);
          segs.push([x, c]);
          x += c + 10 + Math.random() * 70;
        }
        linhas.push({
          y: -diag * 0.5 + i * espaco + A * 0.5,
          segs,
          vel: (0.008 + Math.random() * 0.02) * (i % 2 ? 1 : -1),
          esp: Math.random() < 0.12 ? 3 : Math.random() < 0.5 ? 1.5 : 1,
          largura: diag * 1.2 + 400,
        });
      }
    }

    function seguir() {
      raf = movimento && visivel && !document.hidden ? requestAnimationFrame(desenhar) : 0;
    }

    function desenhar(t) {
      if (!inicio) inicio = t;
      const dt = antes ? t - antes : 16;
      antes = t;
      // Sem mouse (ou parado há 1 s, já assentado) e com a entrada pronta, as faixas só deslizam, menos de 1 px por quadro: 30 quadros bastam.
      const assentado = t - mexeu > 1000 && Math.abs(forca - (dentro ? 1 : 0)) < 0.01;
      if (movimento && assentado && t - inicio > linhas.length * 9 + 1100 && t - ultimo < 30) return seguir();
      const passo = Math.min(100, t - ultimo);
      ultimo = t;
      forca = movimento ? forca + ((dentro ? 1 : 0) - forca) * (1 - Math.exp(-passo / 220)) : 0;
      if (!dentro && forca < 0.005) { forca = 0; mx = my = alvoX = alvoY = -9999; }
      // Computador fraco: se os quadros demoram, metade das linhas.
      if (movimento) {
        quadros++;
        if (dt > 28) lentos++;
        if (quadros === 120 && lentos > 40 && espaco < 30) { espaco *= 1.8; gerar(); }
      }
      mx += (alvoX - mx) * 0.12;
      my += (alvoY - my) * 0.12;
      const decorrido = movimento ? t - inicio : 99999;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, L, A);
      ctx.translate(L / 2, A / 2);
      ctx.rotate(ANGULO);
      ctx.translate(-L / 2, -A / 2);
      // Posição do mouse no mesmo sistema girado.
      const cx = L / 2, cy = A / 2, cos = Math.cos(-ANGULO), sin = Math.sin(-ANGULO);
      const rx = cos * (mx - cx) - sin * (my - cy) + cx;
      const ry = sin * (mx - cx) + cos * (my - cy) + cy;
      const R = Math.min(260, L * 0.25);
      ctx.fillStyle = '#fff';
      // Linhas longe do mouse vão juntas num caminho só, pintado uma vez; só as de perto se pintam uma a uma.
      const longe = new Path2D();
      const margemY = L * 0.08 + 20;
      for (let i = 0; i < linhas.length; i++) {
        const ln = linhas[i];
        if (ln.y < -margemY || ln.y > A + margemY) continue;
        const entrada = Math.min(1, Math.max(0, (decorrido - i * 9) / 1100));
        if (entrada <= 0) continue;
        const e = 1 - Math.pow(1 - entrada, 3);
        const desloc = (decorrido * ln.vel) % ln.largura;
        const dyBase = ln.y - ry;
        const linhaLonge = dyBase * dyBase > R * R * 4;
        const caminho = e === 1 ? longe : new Path2D();
        for (let k = 0; k < ln.segs.length; k++) {
          let x = ln.segs[k][0] + desloc;
          if (x > ln.largura - 400) x -= ln.largura;
          else if (x < -400) x += ln.largura;
          if (x > L + 200 || x < -L * 0.3) continue;
          const c = ln.segs[k][1] * e;
          let perto = 0;
          if (!linhaLonge) {
            const dx = x + c / 2 - rx;
            const d2 = dx * dx + dyBase * dyBase;
            perto = d2 < R * R * 4 ? forca * Math.exp(-d2 / (R * R)) : 0;
          }
          if (perto < 0.02) {
            caminho.rect(x, ln.y, c, ln.esp);
            continue;
          }
          // Afasta para cima ou para baixo e deixa o mouse sem nada; a faixa que ele cruza some antes de trocar de lado
          // e reaparece do outro, para a troca não aparecer como pulo.
          const s = Math.min(1, Math.abs(dyBase) / 10);
          ctx.globalAlpha = (0.09 + perto * 0.55) * (1 - perto * (1 - s * s * (3 - 2 * s)));
          ctx.fillRect(x, ln.y + perto * 26 * (dyBase < 0 ? -1 : 1), c, ln.esp + perto * 1.5);
        }
        if (caminho !== longe) {
          ctx.globalAlpha = 0.09 * e;
          ctx.fill(caminho);
        }
      }
      ctx.globalAlpha = 0.09;
      ctx.fill(longe);
      ctx.globalAlpha = 1;
      // Logo gira de leve para o mouse; com o logo 3D (js/logo-3d.js) quem gira é ele.
      if (fino && movimento && dentro && !caixaLogo.classList.contains('tem-3d')) {
        const px = mx / L - 0.5, py = my / A - 0.5;
        logo.style.transform = 'rotateY(' + (px * 16).toFixed(2) + 'deg) rotateX(' + (-py * 12).toFixed(2) + 'deg) translate3d(' + (px * 18).toFixed(1) + 'px,' + (py * 12).toFixed(1) + 'px,0)';
      }
      seguir();
    }

    function ligar() {
      if (movimento && visivel && !document.hidden && !raf) { antes = 0; raf = requestAnimationFrame(desenhar); }
    }

    gerar();
    if (!movimento) {
      requestAnimationFrame(desenhar);
    } else {
      ligar();
      new IntersectionObserver((e) => { visivel = e[0].isIntersecting; ligar(); }).observe(secao);
      document.addEventListener('visibilitychange', ligar);
      secao.addEventListener('pointermove', (e) => {
        const r = secao.getBoundingClientRect();
        alvoX = e.clientX - r.left;
        alvoY = e.clientY - r.top;
        mexeu = performance.now();
        dentro = true;
        if (mx < -999) { mx = alvoX; my = alvoY; }
      }, { passive: true });
      // Ao sair, as faixas voltam devagar ao lugar, a partir de onde o mouse estava.
      secao.addEventListener('pointerleave', () => { dentro = false; logo.style.transform = ''; });
    }
    let espera = 0;
    addEventListener('resize', () => {
      clearTimeout(espera);
      espera = setTimeout(() => { gerar(); if (!movimento) requestAnimationFrame(desenhar); }, 150);
    });
  }

  montarAreas();
  montarDesign();
  montarVideos();
  montarFotos();
  window.HGM.ligar(document);
  abertura();
})();
