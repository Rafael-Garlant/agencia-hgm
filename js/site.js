/* Agência HGM: comportamento comum a todas as páginas (menu, transição, rolagem, mouse e visualizador de imagem). */
(function () {
  'use strict';

  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  const comMovimento = () => !reduzido.matches;

  const ICONES = {
    seta: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 10h12M11 5l5 5-5 5"/></svg>',
    voltar: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M16 10H4M9 5l-5 5 5 5"/></svg>',
    fechar: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>',
    play: '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 3.5v13l11-6.5z"/></svg>',
  };

  // ---------- menu do celular ----------

  const botaoMenu = $('.abrir-menu');
  function menu(abrir, devolverFoco) {
    document.body.classList.toggle('menu-aberto', abrir);
    botaoMenu.setAttribute('aria-expanded', String(abrir));
    $('span', botaoMenu).textContent = abrir ? 'Fechar' : 'Menu';
    if (abrir) $('.menu a').focus();
    else if (devolverFoco) botaoMenu.focus();
  }
  if (botaoMenu) {
    botaoMenu.addEventListener('click', () => menu(!document.body.classList.contains('menu-aberto')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('menu-aberto')) menu(false, true);
    });
    matchMedia('(min-width: 901px)').addEventListener('change', (e) => e.matches && menu(false));
  }

  // ---------- topo: some ao descer, volta ao subir ----------

  const topo = $('.topo');
  let ultimoY = scrollY;
  function topoNaRolagem() {
    const y = scrollY;
    topo.classList.toggle('com-fundo', y > 24);
    if (!document.body.classList.contains('menu-aberto')) topo.classList.toggle('escondido', y > 400 && y > ultimoY + 4);
    if (y < ultimoY - 4 || y < 400) topo.classList.remove('escondido');
    ultimoY = y;
  }
  topo.addEventListener('focusin', () => topo.classList.remove('escondido'));

  // ---------- transição entre páginas ----------

  // A chegada é da tela de carregamento (js/carregamento.js); aqui só a saída, que fecha a mesma tela antes de trocar.
  function linkInterno(a) {
    if (!a || a.target || a.hasAttribute('download') || a.dataset.semTransicao !== undefined) return false;
    const url = new URL(a.href, location.href);
    if (url.protocol !== location.protocol || url.host !== location.host) return false;
    // Só a âncora da mesma página não troca de página.
    return !(url.pathname === location.pathname && url.search === location.search && url.hash);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !linkInterno(a)) return;
    if (!comMovimento()) return;
    e.preventDefault();
    document.documentElement.classList.add('saindo');
    setTimeout(() => { location.href = a.href; }, 360);
  });
  // Voltar do navegador com a página guardada na memória: abre a tela que ficou fechada.
  addEventListener('pageshow', (e) => {
    if (e.persisted) document.documentElement.classList.remove('saindo', 'carregando', 'carrega-completo', 'carrega-rapido', 'carregamento-sai');
  });

  // ---------- revelar ao entrar na tela ----------

  function prepararTitulos(raiz) {
    $$('.titulo-revela', raiz).forEach((t) => $$('.linha', t).forEach((l, i) => l.style.setProperty('--i', i)));
  }
  const revelador = 'IntersectionObserver' in window
    ? new IntersectionObserver((itens) => {
        itens.forEach((x) => {
          if (x.isIntersecting) {
            x.target.classList.add('visivel');
            revelador.unobserve(x.target);
          }
        });
      }, { rootMargin: '0px 0px -12% 0px' })
    : null;
  // Com a tela de carregamento na frente, o que já está na tela só se revela quando ela sai.
  function quandoLivre(fn) {
    const html = document.documentElement;
    if (!html.classList.contains('carregando')) return fn();
    let feito = false;
    const uma = () => { if (!feito) { feito = true; fn(); } };
    document.addEventListener('hgm:carregado', uma, { once: true });
    // Se o js/carregamento.js falhar, o conteúdo aparece junto com o limite do CSS.
    setTimeout(uma, html.classList.contains('carrega-completo') ? 4600 : 1500);
  }
  function observarRevelar(raiz) {
    prepararTitulos(raiz);
    const els = $$('.revela, .titulo-revela, .faixa-revela', raiz);
    quandoLivre(() => els.forEach((el) => {
      if (revelador && comMovimento()) revelador.observe(el);
      else el.classList.add('visivel');
    }));
  }

  // ---------- frase que acende palavra por palavra com a rolagem ----------

  const frases = [];
  function prepararFrases(raiz) {
    $$('.frase-rolagem', raiz).forEach((bloco) => {
      const alvos = $$('p', bloco).length ? $$('p', bloco) : [bloco];
      const palavras = [];
      alvos.forEach((p) => {
        const texto = p.textContent;
        p.setAttribute('aria-label', texto.trim());
        p.textContent = '';
        texto.trim().split(/(\s+)/).forEach((pedaco) => {
          if (!pedaco.trim()) return p.appendChild(document.createTextNode(' '));
          const s = document.createElement('span');
          s.className = 'palavra';
          s.setAttribute('aria-hidden', 'true');
          s.textContent = pedaco;
          p.appendChild(s);
          palavras.push(s);
        });
      });
      frases.push({ bloco, palavras, acesas: -1 });
    });
  }
  function frasesNaRolagem() {
    const h = innerHeight;
    frases.forEach((f) => {
      const r = f.bloco.getBoundingClientRect();
      if (r.bottom < 0 || r.top > h) return;
      // Acende entre a entrada do bloco a 85% da tela e a saída a 35%.
      const p = Math.min(1, Math.max(0, (h * 0.85 - r.top) / (r.height + h * 0.5)));
      const n = comMovimento() ? Math.round(p * f.palavras.length) : f.palavras.length;
      if (n === f.acesas) return;
      f.palavras.forEach((w, i) => w.classList.toggle('acesa', i < n));
      f.acesas = n;
    });
  }

  // ---------- paralaxe ----------

  const paralaxes = [];
  function prepararParalaxe(raiz) {
    $$('[data-paralaxe]', raiz).forEach((el) => paralaxes.push({ el, f: parseFloat(el.dataset.paralaxe) || 0.1, ultimo: null }));
  }
  // Só no computador: no celular as colunas ficam uma embaixo da outra e o deslocamento cobriria o texto.
  const paralaxeLigada = matchMedia('(min-width: 900px) and (hover: hover)');
  function paralaxeNaRolagem() {
    if (!comMovimento() || !paralaxeLigada.matches) {
      paralaxes.forEach((p) => { if (p.ultimo !== null) { p.el.style.transform = ''; p.ultimo = null; } });
      return;
    }
    const h = innerHeight;
    paralaxes.forEach((p) => {
      const r = p.el.parentElement.getBoundingClientRect();
      if (r.bottom < -200 || r.top > h + 200) return;
      const y = Math.round(((r.top + r.height / 2 - h / 2) * -p.f) * 10) / 10;
      if (y !== p.ultimo) {
        p.el.style.transform = 'translate3d(0,' + y + 'px,0)';
        p.ultimo = y;
      }
    });
  }

  // ---------- galeria que corre de lado com a rolagem ----------

  const horizontais = [];
  function prepararHorizontal(raiz) {
    $$('.horizontal', raiz).forEach((secao) => {
      const trilho = $('.horizontal-trilho', secao);
      const barra = $('.progresso-trilho i', secao);
      const h = { secao, trilho, barra, distancia: 0, ultimo: null };
      horizontais.push(h);
      medirHorizontal(h);
      trilho.addEventListener('scroll', naRolagem, { passive: true });
    });
  }
  const horizontalLigado = () => comMovimento() && matchMedia('(min-width: 900px) and (hover: hover)').matches;
  function medirHorizontal(h) {
    if (!horizontalLigado()) {
      h.secao.classList.remove('ligada');
      h.secao.style.removeProperty('--altura');
      h.trilho.style.transform = '';
      return;
    }
    h.secao.classList.add('ligada');
    h.distancia = Math.max(0, h.trilho.scrollWidth - innerWidth);
    h.secao.style.setProperty('--altura', innerHeight + h.distancia + 'px');
    h.ultimo = null;
  }
  function horizontalNaRolagem() {
    horizontais.forEach((h) => {
      if (!h.secao.classList.contains('ligada')) {
        if (h.barra) {
          const t = h.trilho;
          h.barra.style.transform = 'scaleX(' + (t.scrollLeft / Math.max(1, t.scrollWidth - t.clientWidth)).toFixed(3) + ')';
        }
        return;
      }
      const r = h.secao.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      const x = Math.round(-p * h.distancia);
      if (x === h.ultimo) return;
      h.ultimo = x;
      h.trilho.style.transform = 'translate3d(' + x + 'px,0,0)';
      if (h.barra) h.barra.style.transform = 'scaleX(' + p.toFixed(3) + ')';
    });
  }

  // ---------- uma leitura da rolagem por quadro ----------

  let pedido = 0;
  function naRolagem() {
    if (pedido) return;
    pedido = requestAnimationFrame(() => {
      pedido = 0;
      topoNaRolagem();
      frasesNaRolagem();
      paralaxeNaRolagem();
      horizontalNaRolagem();
    });
  }
  addEventListener('scroll', naRolagem, { passive: true });
  addEventListener('resize', () => {
    horizontais.forEach(medirHorizontal);
    naRolagem();
  });

  // ---------- mouse: brilho, botão que puxa, cartão que inclina, luz ----------

  function ligarMouse(raiz) {
    if (!mouse.matches || !comMovimento()) return;

    $$('[data-ima]', raiz).forEach((el) => {
      const forca = parseFloat(el.dataset.ima) || 0.35;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * forca;
        const y = (e.clientY - r.top - r.height / 2) * forca;
        el.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });

    $$('[data-inclina]', raiz).forEach((el) => {
      const max = parseFloat(el.dataset.inclina) || 5;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        el.style.transform = 'perspective(900px) rotateX(' + ((0.5 - py) * max).toFixed(2) + 'deg) rotateY(' + ((px - 0.5) * max).toFixed(2) + 'deg)';
        el.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });

    $$('[data-luz]', raiz).forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
        el.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
      });
    });
  }

  // ---------- prévia do vídeo: só com mouse, depois de ~400 ms parado em cima, uma por vez e muda ----------

  let previa = null;
  function pararPrevia() {
    if (!previa) return;
    clearTimeout(previa.espera);
    const v = previa.video;
    if (v) {
      v.pause();
      // Sem o endereço e recarregado, o navegador para de baixar e solta o que já baixou.
      v.removeAttribute('src');
      v.load();
      v.remove();
    }
    previa.el.classList.remove('tocando');
    previa = null;
  }
  function tocarPrevia(el) {
    if (!comMovimento()) return;
    const v = document.createElement('video');
    v.className = 'previa';
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.setAttribute('aria-hidden', 'true');
    v.addEventListener('playing', () => el.classList.add('tocando'));
    v.src = el.dataset.previa;
    el.prepend(v);
    previa.video = v;
    v.play().catch(() => { /* saiu antes de começar: pararPrevia já limpou */ });
  }
  function ligarPrevias(raiz) {
    if (!mouse.matches || !comMovimento()) return;
    $$('[data-previa]', raiz).forEach((el) => {
      const esperar = (e) => {
        if (e.pointerType !== 'mouse' || (previa && previa.el === el && previa.video)) return;
        pararPrevia();
        previa = { el, video: null, espera: setTimeout(() => tocarPrevia(el), 400) };
      };
      el.addEventListener('pointerenter', esperar);
      el.addEventListener('pointermove', esperar);
      el.addEventListener('pointerleave', () => { if (previa && previa.el === el) pararPrevia(); });
    });
  }
  addEventListener('pagehide', pararPrevia);

  function ligarBrilho() {
    if (!mouse.matches || !comMovimento()) return;
    const b = document.createElement('div');
    b.className = 'brilho';
    b.setAttribute('aria-hidden', 'true');
    document.body.prepend(b);
    let x = innerWidth / 2, y = innerHeight / 3, ax = x, ay = y, raf = 0;
    function passo() {
      ax += (x - ax) * 0.14;
      ay += (y - ay) * 0.14;
      b.style.transform = 'translate3d(' + ax.toFixed(1) + 'px,' + ay.toFixed(1) + 'px,0)';
      raf = Math.abs(x - ax) + Math.abs(y - ay) > 0.5 ? requestAnimationFrame(passo) : 0;
    }
    addEventListener('pointermove', (e) => {
      x = e.clientX;
      y = e.clientY;
      b.classList.add('ativo');
      if (!raf) raf = requestAnimationFrame(passo);
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => b.classList.remove('ativo'));
  }

  // ---------- números que contam ----------

  function ligarContagem(raiz) {
    $$('[data-conta]', raiz).forEach((el) => {
      const fim = parseInt(el.dataset.conta, 10);
      const prefixo = el.dataset.prefixo || '';
      if (!comMovimento() || !('IntersectionObserver' in window)) return;
      el.textContent = prefixo + '0';
      const io = new IntersectionObserver((e) => {
        if (!e[0].isIntersecting) return;
        io.disconnect();
        const inicio = performance.now();
        const dur = 1400 + Math.min(800, fim * 2);
        let ultimo = -1;
        (function passo(t) {
          const p = Math.min(1, (t - inicio) / dur);
          const v = Math.round(fim * (1 - Math.pow(1 - p, 4)));
          if (v !== ultimo) { el.textContent = prefixo + v; ultimo = v; }
          if (p < 1) requestAnimationFrame(passo);
        })(inicio);
      }, { threshold: 0.6 });
      io.observe(el);
    });
  }

  // ---------- visualizador de imagem ----------

  let vis = null;
  function criarVisualizador() {
    const d = document.createElement('dialog');
    d.className = 'visualizador';
    d.setAttribute('aria-label', 'Visualizador de imagem');
    d.innerHTML =
      '<div class="vis-topo"><p class="vis-contagem" aria-live="polite"></p>' +
      '<button type="button" class="vis-botao" data-acao="fechar">' + ICONES.fechar + '<span>Fechar</span></button></div>' +
      '<div class="vis-palco"></div>' +
      '<div class="vis-base"><button type="button" class="vis-botao" data-acao="anterior">' + ICONES.voltar + '<span class="vh-celular">Anterior</span></button>' +
      '<p class="vis-legenda"></p>' +
      '<button type="button" class="vis-botao" data-acao="proxima"><span class="vh-celular">Próxima</span>' + ICONES.seta + '</button></div>';
    document.body.appendChild(d);
    const estado = { lista: [], i: 0, origem: null };
    const palco = $('.vis-palco', d);
    function mostrar(i) {
      const n = estado.lista.length;
      estado.i = (i + n) % n;
      const item = estado.lista[estado.i];
      palco.innerHTML = '';
      const img = new Image();
      img.src = item.src;
      img.alt = item.alt;
      img.width = item.l;
      img.height = item.a;
      img.decoding = 'async';
      palco.appendChild(img);
      $('.vis-contagem', d).textContent = (estado.i + 1) + ' de ' + n;
      $('.vis-legenda', d).textContent = item.legenda || '';
      $$('[data-acao="anterior"], [data-acao="proxima"]', d).forEach((b) => { b.hidden = n < 2; });
      // Carrega a próxima antes, para a troca não piscar.
      if (n > 1) new Image().src = estado.lista[(estado.i + 1) % n].src;
    }
    function fechar() { d.close(); }
    d.addEventListener('close', () => {
      palco.innerHTML = '';
      if (estado.origem) estado.origem.focus();
    });
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-acao]');
      if (b) {
        const a = b.dataset.acao;
        if (a === 'fechar') fechar();
        else mostrar(estado.i + (a === 'proxima' ? 1 : -1));
      } else if (e.target === palco || e.target === d) fechar();
    });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); mostrar(estado.i + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(estado.i - 1); }
    });
    // Arrastar para o lado troca a imagem no toque.
    let toqueX = null;
    palco.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') toqueX = e.clientX; });
    palco.addEventListener('pointerup', (e) => {
      if (toqueX === null) return;
      const dx = e.clientX - toqueX;
      toqueX = null;
      if (Math.abs(dx) > 50) mostrar(estado.i + (dx < 0 ? 1 : -1));
    });
    return {
      abrir(lista, i, origem) {
        estado.lista = lista;
        estado.origem = origem || document.activeElement;
        mostrar(i);
        d.showModal();
        $('[data-acao="fechar"]', d).focus();
      },
    };
  }
  function abrirVisualizador(lista, i, origem) {
    if (!vis) vis = criarVisualizador();
    vis.abrir(lista, i, origem);
  }
  // Botões com data-vis abrem o grupo inteiro a partir da imagem clicada.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-vis]');
    if (!b) return;
    const grupo = $$('[data-vis="' + b.dataset.vis + '"]');
    const lista = grupo.map((g) => {
      const img = $('img', g);
      // src é sempre a original; currentSrc seria a versão de 800 px do srcset.
      return { src: g.dataset.src || img.src, alt: img.alt, legenda: g.dataset.legenda || '', l: img.width, a: img.height };
    });
    abrirVisualizador(lista, grupo.indexOf(b), b);
  });

  // ---------- rodapé ----------

  $$('[data-ano]').forEach((el) => { el.textContent = new Date().getFullYear(); });

  // ---------- montagem ----------

  // As páginas que desenham conteúdo por dados chamam HGM.ligar(raiz) depois de montar.
  function ligar(raiz) {
    observarRevelar(raiz);
    prepararFrases(raiz);
    prepararParalaxe(raiz);
    prepararHorizontal(raiz);
    ligarMouse(raiz);
    ligarPrevias(raiz);
    ligarContagem(raiz);
    naRolagem();
  }
  window.HGM = { ligar, ICONES, abrirVisualizador, comMovimento, mouse };

  ligarBrilho();
  if (!document.body.hasAttribute('data-espera-dados')) ligar(document);
  topoNaRolagem();
})();
