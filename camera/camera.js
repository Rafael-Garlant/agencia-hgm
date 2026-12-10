// Câmera fotográfica 3D da área de Fotografia da Agência HGM.
// Script comum (sem import), como o globo: abre por file:// e no GitHub Pages.
// Uso: <div data-camera></div>, camera/camera.css e <script src="camera/camera.js" defer></script>.
// As fotos vêm de dados/portfolio.js (área fotografia). O Three.js é o do globo (globo/lib/three.min.js),
// baixado só perto de a câmera aparecer; sem WebGL fica a versão leve, em SVG.
(function () {
  'use strict';

  const PASTA = (function () {
    const src = document.currentScript && document.currentScript.src;
    return src ? src.slice(0, src.lastIndexOf('/') + 1) : '';
  })();

  const TEXTO = {
    rotuloPalco: 'Câmera fotográfica em 3D. Use as setas para girar e Enter ou espaço para fotografar.',
    descricao: 'Cada foto sai da galeria de Fotografia da Agência HGM e leva à galeria da categoria dela.',
    fotografar: 'Fotografar',
    dicaMouse: 'Arraste para girar · clique na câmera para fotografar',
    dicaToque: 'Arraste para o lado para girar · toque na câmera para fotografar',
    modo: 'Modo',
    todas: 'Todas',
    verGaleria: 'ver a galeria',
    partes: { lente: 'Lente', flash: 'Flash', obturador: 'Obturador', seletor: 'Seletor de modo', visor: 'Visor', alca: 'Alça' },
    revelada: (cat, i, n) => 'Foto revelada: ' + cat + ', ' + i + ' de ' + n + '.',
    modoAnunciado: (nome) => 'Modo: ' + nome + '.',
  };

  const GRAU = Math.PI / 180;
  const FOV = 30;
  const RAIO = 2.35; // raio que cabe na cena: corpo, lente esticada e alça
  const OCUPA = 0.8; // fração da meia altura ocupada pelo RAIO
  const DESLOCA = 0.2; // com foto na mesa, a câmera vai para 30% da largura
  const YAW_BASE = 0.42; // vista de três quartos, com o lado do obturador
  const PITCH_BASE = 0.12;
  const PITCH_MIN = -0.55;
  const PITCH_MAX = 0.75;
  const SENS = 0.0085; // radianos por pixel arrastado
  const VEL_TECLA = 2.2;
  const ESPERA_GIRO = 3500;
  const GIRO = 0.2; // radianos por segundo, girando sozinha
  const DURACAO_ENTRADA = 1700;
  const MAX_FOTOS = 3;

  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  // No toque a resolução é menor, para o celular aguentar.
  const fino = matchMedia('(pointer: fine)').matches;

  const SETA = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 10h12M11 5l5 5-5 5"/></svg>';
  const ICONE_CAMERA = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.5h3l1.5-2h6l1.5 2h3v9h-15z"/><circle cx="10" cy="11" r="3"/></svg>';

  // ---------- carregamento ----------

  let promessaThree = null;
  function carregarThree() {
    if (window.THREE) return Promise.resolve();
    if (!promessaThree) {
      promessaThree = new Promise((ok, falha) => {
        // Se o globo já está baixando o mesmo arquivo, espera por ele em vez de baixar de novo.
        let s = document.querySelector('script[src$="lib/three.min.js"]');
        if (!s) {
          s = document.createElement('script');
          s.src = PASTA + '../globo/lib/three.min.js';
          s.async = false;
          document.head.appendChild(s);
        }
        s.addEventListener('load', () => (window.THREE ? ok() : falha(new Error('Câmera HGM: o Three.js não abriu'))));
        s.addEventListener('error', () => falha(new Error('Câmera HGM: não carregou o Three.js')));
      });
    }
    return promessaThree;
  }

  function temWebgl() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }

  // ---------- fotos ----------

  function lerCategorias() {
    const dados = window.HGM_PORTFOLIO;
    const area = dados && (dados.areas || []).find((a) => a.id === 'fotografia');
    if (!area) return [];
    return area.categorias
      .filter((c) => c.imagens && c.imagens.length)
      .map((c) => ({ id: c.id, nome: c.nome, imagens: c.imagens, ordem: [], link: 'projetos.html?area=fotografia&categoria=' + encodeURIComponent(c.id) }));
  }

  function embaralhar(n) {
    const a = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ---------- utilidades ----------

  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  // Trabalho em fatias: tarefa de mais de 50 ms trava o toque no celular. A montagem da cena devolve a vez ao navegador
  // a cada ~8 ms (await fatiar()). O mesmo bloco está em capa-3d/nucleo.js, globo/globo.js e js/logo-3d.js.
  const canal = new MessageChannel();
  const fila = [];
  let fatiaDesde = 0;
  canal.port1.onmessage = () => {
    fatiaDesde = performance.now();
    fila.shift()();
  };
  function fatiar() {
    if (performance.now() - fatiaDesde < 8) return Promise.resolve();
    return new Promise((ok) => {
      fila.push(ok);
      canal.port2.postMessage(0);
    });
  }

  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // O Three.js (r149) espera cada shader terminar de compilar antes de criar o seguinte, e na primeira visita cada um deixa
  // a thread parada por centenas de ms. Aqui o compile() só dispara todos (a placa compila em paralelo), a espera é em
  // pausas curtas e só depois o Three.js lê os resultados: sem os uniformes na hora, ele guarda a lista vazia, que se refaz abaixo.
  async function compilar(renderer, cena, camera) {
    const gl = renderer.getContext();
    const paralelo = gl.getExtension('KHR_parallel_shader_compile');
    if (!paralelo || !renderer.properties || !renderer.info.programs) return;
    const proto = Object.getPrototypeOf(gl);
    const checar = renderer.debug.checkShaderErrors;
    const antes = new Set(renderer.info.programs);
    renderer.debug.checkShaderErrors = false;
    gl.getProgramParameter = (p, n) => (n === gl.ACTIVE_UNIFORMS ? 0 : proto.getProgramParameter.call(gl, p, n));
    try {
      renderer.compile(cena, camera);
    } finally {
      delete gl.getProgramParameter;
      renderer.debug.checkShaderErrors = checar;
    }
    const novos = renderer.info.programs.filter((p) => !antes.has(p));
    const prontos = () => novos.every((p) => gl.getProgramParameter(p.program, paralelo.COMPLETION_STATUS_KHR));
    for (let i = 0; i < 2000 && !prontos(); i++) await esperar(4);
    novos.forEach((p) => {
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('THREE.WebGLProgram: ' + gl.getProgramInfoLog(p.program));
      const u = p.getUniforms();
      const lido = new u.constructor(gl, p.program);
      u.seq = lido.seq;
      u.map = lido.map;
    });
    cena.traverse((o) => [].concat(o.material || []).forEach((m) => renderer.properties.remove(m)));
  }

  // Deixa a cena pronta antes do primeiro quadro, um material por vez: cada desenho de teste compila o shader e sobe a geometria
  // e as texturas só do que acabou de aparecer, com a vez devolvida ao navegador entre eles. O canvas ainda está invisível.
  async function aquecer(renderer, cena, camera) {
    await compilar(renderer, cena, camera);
    const antes = new Map();
    const grupos = new Map();
    cena.traverse((o) => {
      if (!o.isMesh && !o.isPoints && !o.isLine) return;
      antes.set(o, { material: o.material, visible: o.visible, frustumCulled: o.frustumCulled });
      if (o.visible) [].concat(o.material).forEach((m) => grupos.set(m, (grupos.get(m) || []).concat(o)));
      o.visible = false;
      o.frustumCulled = false; // a câmera ainda não está no lugar: sem isto, o que ficou fora do quadro não compilaria
    });
    for (const [material, objetos] of grupos) {
      objetos.forEach((o) => {
        o.material = material;
        o.visible = true;
      });
      renderer.render(cena, camera);
      objetos.forEach((o) => (o.visible = false));
      await fatiar();
    }
    antes.forEach((e, o) => Object.assign(o, e));
  }

  // Espera a página terminar de abrir e o navegador ficar livre, para o 3D não disputar o primeiro desenho.
  function quandoLivre() {
    return new Promise((ok) => {
      const livre = () => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 1500 }) : setTimeout(ok, 200));
      if (document.readyState === 'complete') livre();
      else addEventListener('load', livre, { once: true });
    });
  }
  const sai = (t) => 1 - Math.pow(1 - t, 3);
  const entraSai = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const envolver = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

  function criar(tag, classe, pai, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    if (pai) pai.appendChild(e);
    return e;
  }

  function tela(l, a, desenhar) {
    const c = document.createElement('canvas');
    c.width = l;
    c.height = a;
    desenhar(c.getContext('2d'), l, a);
    return c;
  }

  let contador = 0;

  // ---------- versão leve (celular, tablet, sem WebGL) ----------

  function svgLeve(id) {
    const couro = id + '-couro', vidro = id + '-vidro', metal = id + '-metal';
    return '<svg class="camera-leve-svg" viewBox="0 0 400 280" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<pattern id="' + couro + '" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r=".9" fill="#fff" opacity=".06"/><circle cx="3.7" cy="3.6" r="1.1" fill="#000" opacity=".55"/></pattern>' +
      '<radialGradient id="' + vidro + '" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#454a52"/><stop offset=".5" stop-color="#0c0e12"/><stop offset="1" stop-color="#000"/></radialGradient>' +
      '<linearGradient id="' + metal + '" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6a6d72"/><stop offset=".45" stop-color="#3c3e42"/><stop offset="1" stop-color="#26282b"/></linearGradient>' +
      '</defs>' +
      '<path class="camera-leve-alca" d="M24 120c-16 30-18 90-6 160M376 120c16 30 18 90 6 160"/>' +
      '<rect x="18" y="108" width="12" height="20" rx="3" fill="#8b8e92"/><rect x="370" y="108" width="12" height="20" rx="3" fill="#8b8e92"/>' +
      '<g class="camera-leve-obturador"><rect x="70" y="52" width="44" height="12" rx="3" fill="url(#' + metal + ')"/><rect x="80" y="42" width="24" height="12" rx="4" fill="#cfd2d6"/></g>' +
      '<g class="camera-leve-seletor"><rect x="128" y="48" width="60" height="16" rx="3" fill="url(#' + metal + ')"/><path d="M136 50v12M144 50v12M152 50v12M160 50v12M168 50v12M176 50v12M184 50v12" stroke="#1a1a1a" stroke-width="2"/></g>' +
      '<rect x="230" y="56" width="58" height="8" rx="2" fill="#2b2d30"/>' +
      '<clipPath id="' + id + '-corpo"><rect x="30" y="62" width="340" height="196" rx="26"/></clipPath>' +
      '<rect x="30" y="62" width="340" height="196" rx="26" fill="#111"/>' +
      '<g clip-path="url(#' + id + '-corpo)"><rect x="30" y="112" width="340" height="128" fill="url(#' + couro + ')"/>' +
      '<rect x="30" y="62" width="340" height="50" fill="url(#' + metal + ')"/><rect x="30" y="240" width="340" height="18" fill="#2a2c2f"/></g>' +
      '<rect x="30" y="62" width="340" height="196" rx="26" fill="none" stroke="rgba(255,255,255,.3)"/>' +
      '<text class="camera-leve-marca" x="128" y="96">HGM</text>' +
      '<g class="camera-leve-flash"><rect x="228" y="74" width="52" height="26" rx="3" fill="#cfcfcf"/><path d="M236 76v22M244 76v22M252 76v22M260 76v22M268 76v22" stroke="rgba(0,0,0,.18)" stroke-width="1.5"/></g>' +
      '<rect x="296" y="72" width="58" height="30" rx="5" fill="#8b8e92"/><rect x="302" y="77" width="46" height="20" rx="3" fill="url(#' + vidro + ')"/>' +
      '<rect x="42" y="118" width="58" height="124" rx="20" fill="#0a0a0a" stroke="rgba(255,255,255,.1)"/>' +
      '<circle cx="222" cy="176" r="72" fill="#1b1b1b" stroke="#8b8e92" stroke-width="3"/>' +
      '<circle cx="222" cy="176" r="61" fill="#0c0c0c" stroke="#2c2c2c" stroke-width="10" stroke-dasharray="2 3"/>' +
      '<circle cx="222" cy="176" r="50" fill="#141414" stroke="#9a9da1" stroke-width="2"/>' +
      '<circle cx="222" cy="176" r="40" fill="url(#' + vidro + ')" stroke="#000" stroke-width="4"/>' +
      '<path d="M196 162a30 30 0 0 1 24-20" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".38"/>' +
      '<circle cx="238" cy="190" r="7" fill="#fff" opacity=".1"/>' +
      '</svg>';
  }

  // ---------- componente ----------

  class Camera {
    constructor(el) {
      this.el = el;
      this.id = 'camera-' + ++contador;
      this.categorias = lerCategorias();
      if (!this.categorias.length) {
        el.hidden = true;
        return;
      }
      this.modo = -1; // -1: todas as categorias
      this.vez = 0;
      this.fotos = [];
      this.ultimoDisparo = -Infinity;
      this.visivel = false;
      this.razao = 0;
      this.raf = 0;
      el.classList.add('camera');
      this.montarDom();
      this.leve = !temWebgl();
      if (this.leve) this.montarLeve();
      this.observar();
    }

    montarDom() {
      const el = this.el;
      el.textContent = '';
      const desc = criar('p', 'camera-vh', el, TEXTO.descricao);
      desc.id = this.id + '-descricao';

      const cena = (this.cena = criar('div', 'camera-cena', el));
      const palco = (this.palco = criar('div', 'camera-palco', cena));
      palco.tabIndex = 0;
      palco.setAttribute('role', 'application');
      palco.setAttribute('aria-label', TEXTO.rotuloPalco);
      palco.setAttribute('aria-describedby', desc.id);
      const marcas = criar('div', 'camera-marcas', cena);
      marcas.setAttribute('aria-hidden', 'true');
      this.rotulo = criar('div', 'camera-rotulo', marcas);
      this.rotuloTexto = criar('span', '', this.rotulo);
      this.bandeja = criar('div', 'camera-bandeja', cena);
      this.clarao = criar('div', 'camera-clarao', cena);
      this.clarao.setAttribute('aria-hidden', 'true');

      const rodape = criar('div', 'objeto-rodape', el);
      const botao = (this.botao = criar('button', 'botao objeto-botao camera-fotografar', rodape));
      botao.type = 'button';
      botao.innerHTML = ICONE_CAMERA + '<span>' + TEXTO.fotografar + '</span>';
      botao.addEventListener('click', () => this.fotografar());

      const modos = criar('div', 'objeto-modos', rodape);
      modos.setAttribute('role', 'group');
      const tituloModos = criar('span', 'objeto-modos-titulo', modos, TEXTO.modo);
      tituloModos.id = this.id + '-modo';
      modos.setAttribute('aria-labelledby', tituloModos.id);
      this.botoesModo = [TEXTO.todas].concat(this.categorias.map((c) => c.nome)).map((nome, i) => {
        const b = criar('button', 'objeto-modo', modos, nome);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(i === 0));
        b.addEventListener('click', () => this.definirModo(i - 1));
        return b;
      });

      this.dica = criar('p', 'objeto-dica', rodape, fino ? TEXTO.dicaMouse : TEXTO.dicaToque);
      this.dica.hidden = true;
      this.anuncio = criar('p', 'camera-vh', el);
      this.anuncio.setAttribute('aria-live', 'polite');
    }

    montarLeve() {
      this.leve = true;
      this.el.classList.add('camera--leve');
      this.dica.hidden = true;
      // O botão Fotografar é o controle; a figura só repete o clique.
      const figura = document.createElement('div');
      figura.className = 'camera-leve';
      figura.setAttribute('aria-hidden', 'true');
      figura.innerHTML = '<div class="camera-leve-figura">' + svgLeve(this.id) + '</div>';
      figura.addEventListener('click', () => this.fotografar());
      this.palco.replaceWith(figura);
      this.palco = figura;
      this.svg = figura.querySelector('svg');
    }

    observar() {
      if (!('IntersectionObserver' in window)) {
        this.visivel = true;
        this.razao = 1;
        this.aoAparecer();
        if (!this.leve) this.iniciar();
        return;
      }
      if (!this.leve) {
        // Carrega o pesado um pouco antes de aparecer; desenha só enquanto está na tela.
        const perto = new IntersectionObserver(
          (e) => {
            if (e.some((x) => x.isIntersecting)) {
              perto.disconnect();
              this.iniciar();
            }
          },
          { rootMargin: '400px 0px' }
        );
        perto.observe(this.el);
      }
      new IntersectionObserver(
        (e) => {
          const x = e[e.length - 1];
          this.visivel = x.isIntersecting;
          this.razao = x.intersectionRatio;
          if (this.razao >= 0.2) this.aoAparecer();
          this.ajustarLaco();
        },
        { threshold: [0, 0.2] }
      ).observe(this.cena);
      document.addEventListener('visibilitychange', () => this.ajustarLaco());
    }

    aoAparecer() {
      if (!this.seguinte) this.prepararSeguinte();
      this.el.classList.add('camera--visivel');
      this.comecarEntrada();
    }

    iniciar() {
      if (this.iniciado) return;
      this.iniciado = true;
      quandoLivre()
        .then(carregarThree)
        .then(() =>
          this.montarTresD().then(
            () => this.ajustarLaco(),
            (e) => {
              console.warn('Câmera HGM: ' + e.message);
              this.semTresD();
            }
          )
        )
        .catch((e) => {
          console.warn(e.message);
          this.semTresD();
        });
    }

    semTresD() {
      if (this.renderer) {
        this.renderer.dispose();
        this.renderer = null;
      }
      this.modelo = null;
      this.montarLeve();
      this.el.classList.add('camera--pronta');
    }

    // ---------- fotos ----------

    sortear() {
      const cats = this.modo < 0 ? this.categorias : [this.categorias[this.modo]];
      // Em "Todas", alterna as categorias; dentro de cada uma, percorre as fotos embaralhadas sem repetir.
      const cat = cats[this.vez++ % cats.length];
      if (!cat.ordem.length) cat.ordem = embaralhar(cat.imagens.length);
      const i = cat.ordem.pop();
      return { cat, i, im: cat.imagens[i] };
    }

    prepararSeguinte() {
      const f = (this.seguinte = this.sortear());
      const pre = new Image();
      pre.decoding = 'async';
      pre.src = f.im.m || f.im.src;
    }

    definirModo(m) {
      if (m === this.modo) return;
      // A foto já sorteada volta para a fila da categoria dela.
      if (this.seguinte) this.seguinte.cat.ordem.push(this.seguinte.i);
      const passos = ((m - this.modo) % (this.categorias.length + 1) + this.categorias.length + 1) % (this.categorias.length + 1);
      this.modo = m;
      this.vez = 0;
      this.prepararSeguinte();
      this.botoesModo.forEach((b, i) => b.setAttribute('aria-pressed', String(i - 1 === m)));
      const nome = m < 0 ? TEXTO.todas : this.categorias[m].nome;
      this.anuncio.textContent = TEXTO.modoAnunciado(nome);
      if (this.modelo) {
        this.seletorAlvo -= passos * (Math.PI / 4);
        if (movimentoReduzido.matches) this.seletorAng = this.seletorAlvo;
        if (this.hover && this.hover.nome === 'seletor') this.rotuloTexto.textContent = this.textoDaParte(this.hover);
        this.sujo = true;
      }
    }

    fotografar() {
      const agora = performance.now();
      if (agora - this.ultimoDisparo < 650) return;
      this.ultimoDisparo = agora;
      if (!this.seguinte) this.prepararSeguinte();
      const foto = this.seguinte;
      this.seguinte = null;
      const mov = !movimentoReduzido.matches;
      this.el.classList.add('camera--com-foto');

      if (!mov) {
        this.revelar(foto, null);
        if (this.modelo) this.sujo = true;
        return;
      }
      if (this.modelo) {
        this.interagiu();
        this.disparo = agora;
        // De costas ou muito de lado, ela vira para a frente antes de a foto sair.
        if (Math.abs(envolver(this.yaw)) > 0.9 || Math.abs(this.pitch) > 0.45) {
          this.vYaw = this.vPitch = 0;
          this.volta = { t0: agora, de: { yaw: this.yaw, pitch: this.pitch }, para: { yaw: this.yaw - envolver(this.yaw), pitch: 0 } };
        }
      } else if (this.svg) {
        this.svg.classList.remove('camera-leve--disparo');
        void this.svg.getBoundingClientRect();
        this.svg.classList.add('camera-leve--disparo');
      }
      setTimeout(() => this.piscar(), 70);
      setTimeout(() => this.revelar(foto, this.origemDaFoto()), 300);
    }

    // Ponto da cena (em px) de onde sai a foto e onde fica o flash.
    pontoDaCamera(qual) {
      if (this.modelo && this.ancoras) {
        const v = this.vTemp.copy(this.ancoras[qual]);
        this.modelo.localToWorld(v);
        v.project(this.camera);
        return { x: (v.x * 0.5 + 0.5) * this.largura, y: (-v.y * 0.5 + 0.5) * this.altura };
      }
      const c = this.cena.getBoundingClientRect();
      if (this.svg) {
        const r = this.svg.getBoundingClientRect();
        const p = qual === 'flash' ? [254 / 400, 87 / 280] : [210 / 400, 62 / 280];
        return { x: r.left - c.left + r.width * p[0], y: r.top - c.top + r.height * p[1] };
      }
      return { x: c.width / 2, y: c.height / 2 };
    }

    origemDaFoto() {
      return this.pontoDaCamera('saida');
    }

    piscar() {
      const p = this.pontoDaCamera('flash');
      this.clarao.style.setProperty('--fx', p.x.toFixed(0) + 'px');
      this.clarao.style.setProperty('--fy', p.y.toFixed(0) + 'px');
      if (this.clarao.animate) {
        this.clarao.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.1 }, { opacity: 0 }], { duration: 560, easing: 'ease-out' });
      }
    }

    revelar(foto, origem) {
      const mov = !movimentoReduzido.matches;
      const n = foto.cat.imagens.length;

      // As anteriores vão para trás; a mais antiga sai.
      this.fotos.forEach((f) => {
        f.n++;
        f.el.style.setProperty('--n', f.n);
        if (f.n >= MAX_FOTOS) {
          f.el.classList.add('camera-foto--sai');
          f.el.tabIndex = -1;
          setTimeout(() => f.el.remove(), mov ? 600 : 0);
        }
      });
      this.fotos = this.fotos.filter((f) => f.n < MAX_FOTOS);

      const a = criar('a', 'camera-foto', this.bandeja);
      a.href = foto.cat.link;
      const giro = (Math.random() * 9 - 5.5).toFixed(1);
      a.style.setProperty('--giro', giro + 'deg');
      a.style.setProperty('--n', 0);
      const moldura = criar('span', 'camera-foto-imagem', a);
      const img = criar('img', '', moldura);
      img.alt = '';
      img.width = foto.im.l;
      img.height = foto.im.a;
      img.decoding = 'async';
      img.src = foto.im.m || foto.im.src; // a foto revelada é pequena; 800 px basta
      const legenda = criar('span', 'camera-foto-legenda', a);
      criar('span', 'camera-foto-categoria', legenda, foto.cat.nome);
      criar('span', 'camera-vh', legenda, ', foto ' + (foto.i + 1) + ' de ' + n + ', ' + TEXTO.verGaleria);
      const ir = criar('span', 'camera-foto-ir', a);
      ir.setAttribute('aria-hidden', 'true');
      ir.innerHTML = SETA;
      this.fotos.unshift({ el: a, n: 0 });

      if (mov && origem && a.animate) {
        a.classList.add('camera-foto--revela');
        const dx = origem.x - a.offsetLeft, dy = origem.y - a.offsetTop;
        const t = (x, y, r, s) => 'translate(-50%, -50%) translate(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px) rotate(' + r + 'deg) scale(' + s + ')';
        a.animate(
          [
            { transform: t(dx, dy, 0, 0.18), opacity: 0 },
            { transform: t(dx * 0.92, dy - 90, -giro * 0.6, 0.5), opacity: 1, offset: 0.28 },
            { transform: t(0, 0, giro, 1), opacity: 1 },
          ],
          { duration: 1100, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
      }
      this.anuncio.textContent = TEXTO.revelada(foto.cat.nome, foto.i + 1, n);
      this.prepararSeguinte();
    }

    // ---------- cena 3D ----------

    async montarTresD() {
      const THREE = window.THREE;
      this.THREE = THREE;
      const canvas = criar('canvas', 'camera-canvas', this.palco);
      canvas.setAttribute('aria-hidden', 'true');
      const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
      renderer.setClearColor(0x000000, 0);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1;
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, fino ? 2 : 1.5);
      renderer.setPixelRatio(this.pixelRatio);

      const cena = (this.cena3d = new THREE.Scene());
      await fatiar();
      cena.environment = await this.ambienteDeEstudio();
      await fatiar();
      this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);

      const chave = new THREE.DirectionalLight(0xffffff, 1.3);
      chave.position.set(-3, 5, 4);
      const recorte = new THREE.DirectionalLight(0xffffff, 0.9);
      recorte.position.set(4, 2, -4);
      cena.add(chave, recorte, new THREE.AmbientLight(0xffffff, 0.12));

      this.raiz = new THREE.Group();
      this.mira = new THREE.Group();
      this.giro = new THREE.Group();
      this.raiz.add(this.mira);
      this.mira.add(this.giro);
      cena.add(this.raiz);

      this.modelo = await this.montarModelo();
      this.giro.add(this.modelo);
      await aquecer(renderer, cena, this.camera);

      this.raycaster = new THREE.Raycaster();
      this.vTemp = new THREE.Vector3();
      this.prepararEstado();
      this.ligarEventos();
      this.redimensionar();
      this.dica.hidden = false;
      if (movimentoReduzido.matches || this.razao >= 0.2) this.comecarEntrada();
    }

    // Luz de estúdio refletida nos metais e no vidro: caixas de luz numa sala escura, gerada uma vez.
    async ambienteDeEstudio() {
      const THREE = this.THREE;
      const sala = new THREE.Scene();
      const geos = [], mats = [];
      const malha = (geo, mat) => {
        geos.push(geo);
        mats.push(mat);
        return new THREE.Mesh(geo, mat);
      };
      sala.add(malha(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a0a, side: THREE.BackSide })));
      const caixa = (l, a, x, y, z, forca) => {
        const m = malha(new THREE.PlaneGeometry(l, a), new THREE.MeshBasicMaterial({ color: new THREE.Color(forca, forca, forca), side: THREE.DoubleSide }));
        m.position.set(x, y, z);
        m.lookAt(0, 0, 0);
        sala.add(m);
      };
      caixa(8, 4, -5, 7, 5, 7); // principal, acima à esquerda
      caixa(1.6, 9, 8, 1, -2, 4); // recorte à direita
      caixa(1.6, 9, -8, 1, -4, 2.5); // recorte à esquerda
      caixa(12, 2.5, 0, -7, 3, 0.7); // rebatedor de baixo
      caixa(3, 3, 6, 4, 7, 2); // preenchimento
      // O PMREM desenha a sala sem tom nem sRGB: compila assim antes, para o desenho dele achar os shaders prontos.
      const renderer = this.renderer;
      const { toneMapping, outputEncoding } = renderer;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.outputEncoding = THREE.LinearEncoding;
      await compilar(renderer, sala, new THREE.PerspectiveCamera());
      renderer.toneMapping = toneMapping;
      renderer.outputEncoding = outputEncoding;
      const pmrem = new THREE.PMREMGenerator(renderer);
      const alvo = pmrem.fromScene(sala, 0.03);
      pmrem.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      return alvo.texture;
    }

    async texturas() {
      const THREE = this.THREE;
      const tex = (canvas, rx, ry, cor) => {
        const t = new THREE.CanvasTexture(canvas);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.anisotropy = 4;
        if (cor) t.encoding = THREE.sRGBEncoding;
        return t;
      };
      // Couro granulado: relevo de pontos claros e escuros, contínuo nas bordas.
      const couro = tela(256, 256, (g, l, a) => {
        g.fillStyle = '#808080';
        g.fillRect(0, 0, l, a);
        for (let i = 0; i < 2600; i++) {
          const x = Math.random() * l, y = Math.random() * a, r = 0.8 + Math.random() * 2;
          g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)';
          for (let dx = -l; dx <= l; dx += l) {
            for (let dy = -a; dy <= a; dy += a) {
              if (Math.abs(x + dx - l / 2) > l / 2 + 4 || Math.abs(y + dy - a / 2) > a / 2 + 4) continue;
              g.beginPath();
              g.arc(x + dx, y + dy, r, 0, 7);
              g.fill();
            }
          }
        }
      });
      await fatiar();
      const escovado = tela(512, 128, (g, l, a) => {
        g.fillStyle = '#c8c8c8';
        g.fillRect(0, 0, l, a);
        for (let i = 0; i < 1400; i++) {
          const y = Math.floor(Math.random() * a), x = Math.random() * l, c = 40 + Math.random() * l * 0.5;
          g.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.1)';
          g.fillRect(x, y, c, 1);
          g.fillRect(x - l, y, c, 1);
        }
      });
      await fatiar();
      const serrilhado = tela(512, 4, (g, l, a) => {
        for (let x = 0; x < l; x++) {
          const v = Math.round(128 + 127 * Math.sin((x / l) * Math.PI * 2 * 90));
          g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
          g.fillRect(x, 0, 1, a);
        }
      });
      await fatiar();
      const fresnel = tela(128, 64, (g, l, a) => {
        const gr = g.createLinearGradient(0, 0, 0, a);
        gr.addColorStop(0, '#f2f2f2');
        gr.addColorStop(1, '#b8b8b8');
        g.fillStyle = gr;
        g.fillRect(0, 0, l, a);
        g.fillStyle = 'rgba(0,0,0,0.16)';
        for (let x = 3; x < l; x += 7) g.fillRect(x, 0, 2, a);
      });
      await fatiar();
      const mostrador = tela(256, 256, (g, l) => {
        const c = l / 2;
        g.fillStyle = '#b9bcc0';
        g.fillRect(0, 0, l, l);
        g.strokeStyle = '#151515';
        g.lineWidth = 6;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          g.beginPath();
          g.moveTo(c + Math.cos(ang) * 80, c + Math.sin(ang) * 80);
          g.lineTo(c + Math.cos(ang) * 116, c + Math.sin(ang) * 116);
          g.stroke();
        }
        g.fillStyle = '#151515';
        g.beginPath();
        g.arc(c, c, 52, 0, 7);
        g.fill();
        g.fillStyle = '#f4f4f4';
        g.beginPath();
        g.arc(c, c - 98, 9, 0, 7);
        g.fill();
      });
      await fatiar();
      const escala = tela(1024, 32, (g, l, a) => {
        g.fillStyle = '#c3c6ca';
        g.fillRect(0, 0, l, a);
        g.fillStyle = '#121212';
        for (let i = 0; i < 64; i++) g.fillRect((i * l) / 64, 0, 3, i % 4 === 0 ? a * 0.7 : a * 0.38);
      });
      return {
        couro: tex(couro, 2.4, 2.4),
        couroCor: tex(couro, 2.4, 2.4, true),
        escovado: tex(escovado, 0.6, 3),
        escovadoCor: tex(escovado, 0.6, 3, true),
        serrilhado: tex(serrilhado, 1, 1),
        fresnel: tex(fresnel, 1, 1, true),
        mostrador: tex(mostrador, 1, 1, true),
        escala: tex(escala, 1, 1, true),
      };
    }

    async montarModelo() {
      const THREE = this.THREE;
      const T = (this.tex = await this.texturas());
      const M = {
        // Couro sem relevo: o grão vem da cor e do brilho, que não cintilam de longe como o relevo.
        couro: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, map: T.couroCor, roughness: 1, roughnessMap: T.couro, metalness: 0 }),
        grafite: new THREE.MeshStandardMaterial({ color: 0x45474b, map: T.escovadoCor, metalness: 0.9, roughness: 0.48, roughnessMap: T.escovado }),
        prata: new THREE.MeshStandardMaterial({ color: 0xc9ccd0, map: T.escovadoCor, metalness: 1, roughness: 0.36, roughnessMap: T.escovado }),
        prataSerrilhada: new THREE.MeshStandardMaterial({ color: 0xc2c5c9, metalness: 1, roughness: 0.34, bumpMap: T.serrilhado, bumpScale: 0.4 }),
        preto: new THREE.MeshStandardMaterial({ color: 0x0f0f0f, roughness: 0.5, metalness: 0.25 }),
        borracha: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.88, metalness: 0, bumpMap: T.serrilhado, bumpScale: 0.5 }),
        escala: new THREE.MeshStandardMaterial({ map: T.escala, metalness: 0.85, roughness: 0.38 }),
        tunel: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9, side: THREE.BackSide }),
        // Standard no lugar do verniz (clearcoat) do Physical: no vidro já liso, o mesmo reflexo, com o sombreamento mais barato.
        vidro: new THREE.MeshStandardMaterial({ color: 0x07090c, metalness: 0, roughness: 0.03, envMapIntensity: 4 }),
        vidroInterno: new THREE.MeshStandardMaterial({ color: 0x10161c, metalness: 1, roughness: 0.12, envMapIntensity: 1.4 }),
        tela: new THREE.MeshStandardMaterial({ color: 0x060708, metalness: 0.3, roughness: 0.08, envMapIntensity: 1.6 }),
        janela: new THREE.MeshStandardMaterial({ map: T.fresnel, roughness: 0.3, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0 }),
        alca: new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.92, metalness: 0 }),
      };

      const modelo = new THREE.Group();
      const malha = (geo, mat, pai, x, y, z) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x || 0, y || 0, z || 0);
        (pai || modelo).add(m);
        return m;
      };
      // Retângulo de cantos arredondados, com raio próprio em cima e embaixo.
      const forma = (l, a, rCima, rBaixo) => {
        const s = new THREE.Shape();
        const x = -l / 2, y = -a / 2;
        s.moveTo(x + rBaixo, y);
        s.lineTo(x + l - rBaixo, y);
        if (rBaixo) s.quadraticCurveTo(x + l, y, x + l, y + rBaixo);
        s.lineTo(x + l, y + a - rCima);
        if (rCima) s.quadraticCurveTo(x + l, y + a, x + l - rCima, y + a);
        s.lineTo(x + rCima, y + a);
        if (rCima) s.quadraticCurveTo(x, y + a, x, y + a - rCima);
        s.lineTo(x, y + rBaixo);
        if (rBaixo) s.quadraticCurveTo(x, y, x + rBaixo, y);
        return s;
      };
      // Bloco com cantos arredondados de frente e bordas chanfradas de lado.
      const bloco = (l, a, p, rCima, rBaixo, bisel) => {
        const b = bisel;
        const g = new THREE.ExtrudeGeometry(forma(l - 2 * b, a - 2 * b, Math.max(0, rCima - b), Math.max(0, rBaixo - b)), {
          depth: p - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 4, curveSegments: 10,
        });
        g.translate(0, 0, -(p - 2 * b) / 2);
        return g;
      };
      const cilindro = (r1, r2, h, seg, aberto) => {
        const g = new THREE.CylinderGeometry(r1, r2, h, seg || 64, 1, !!aberto);
        g.rotateX(Math.PI / 2);
        return g;
      };

      // Corpo de couro, placas de metal em cima e embaixo, e a empunhadura.
      malha(bloco(3.4, 2.0, 1.0, 0.3, 0.3, 0.07), M.couro);
      malha(bloco(3.46, 0.58, 1.06, 0.32, 0, 0.05), M.grafite, null, 0, 0.74);
      malha(bloco(3.46, 0.16, 1.06, 0, 0.32, 0.04), M.grafite, null, 0, -0.95);
      malha(bloco(0.58, 1.28, 0.3, 0.22, 0.22, 0.1), M.couro, null, -1.27, -0.22, 0.58);
      await fatiar();
      // Sapata do flash externo e a fenda por onde sai a foto.
      malha(bloco(0.56, 0.07, 0.46, 0.02, 0.02, 0.015), M.grafite, null, 0.62, 1.06, -0.05);
      malha(bloco(1.0, 0.025, 0.08, 0.01, 0.01, 0.008), M.preto, null, 0.25, 1.035, 0.32);

      await fatiar();
      // Tela de trás e botões.
      malha(bloco(2.06, 1.36, 0.05, 0.08, 0.08, 0.015), M.preto, null, -0.2, -0.1, -0.52);
      malha(new THREE.PlaneGeometry(1.9, 1.2), M.tela, null, -0.2, -0.1, -0.547).rotation.y = Math.PI;
      [-0.05, -0.35, -0.65].forEach((y) => malha(cilindro(0.075, 0.075, 0.05, 24), M.preto, null, 1.25, y, -0.53));
      malha(cilindro(0.15, 0.15, 0.06, 32), M.prataSerrilhada, null, 1.25, 0.28, -0.53);

      await fatiar();
      // Marca gravada na placa de cima, na letra do site.
      const marcaCanvas = tela(512, 128, () => {});
      const marcaTex = new THREE.CanvasTexture(marcaCanvas);
      marcaTex.encoding = THREE.sRGBEncoding;
      const desenharMarca = () => {
        const g = marcaCanvas.getContext('2d');
        g.clearRect(0, 0, 512, 128);
        g.fillStyle = '#e6e6e6';
        g.font = '760 104px "Saira", sans-serif';
        g.textBaseline = 'middle';
        g.fillText('HGM', 10, 68);
        marcaTex.needsUpdate = true;
        this.sujo = true;
      };
      desenharMarca();
      if (document.fonts && document.fonts.load) document.fonts.load('760 104px "Saira"').then(desenharMarca, () => {});
      malha(new THREE.PlaneGeometry(0.72, 0.18), new THREE.MeshBasicMaterial({ map: marcaTex, transparent: true, opacity: 0.85, depthWrite: false }), null, -0.58, 0.75, 0.532);

      await fatiar();
      // ---------- partes que acendem ----------
      this.partes = [];
      this.alvos = [];
      const parte = (nome, objeto, ancora) => {
        const p = { nome, objeto, ancora, mats: [], brilho: 0 };
        const copias = new Map();
        objeto.traverse((m) => {
          if (!m.isMesh) return;
          if (!copias.has(m.material)) copias.set(m.material, m.material.clone());
          m.material = copias.get(m.material);
          m.userData.parte = p;
        });
        p.mats = Array.from(copias.values()).filter((m) => m.emissive);
        this.partes.push(p);
        return p;
      };

      await fatiar();
      // Lente: base fixa e o tubo que avança com a rolagem.
      const lente = new THREE.Group();
      lente.position.set(0.25, -0.22, 0.5);
      modelo.add(lente);
      malha(cilindro(0.78, 0.78, 0.1), M.prata, lente, 0, 0, 0.05);
      malha(cilindro(0.7, 0.72, 0.3), M.preto, lente, 0, 0, 0.25);
      const tubo = (this.tubo = new THREE.Group());
      tubo.position.z = 0.4;
      lente.add(tubo);
      this.foco = malha(cilindro(0.73, 0.73, 0.32), M.borracha, tubo, 0, 0, 0.16);
      this.abertura = malha(cilindro(0.68, 0.68, 0.13), M.escala, tubo, 0, 0, 0.385);
      malha(cilindro(0.64, 0.66, 0.12), M.preto, tubo, 0, 0, 0.51);
      malha(new THREE.RingGeometry(0.47, 0.64, 64), M.preto, tubo, 0, 0, 0.571);
      malha(cilindro(0.47, 0.47, 0.22, 48, true), M.tunel, tubo, 0, 0, 0.46);
      const capa = (R, raioBase) => {
        const th = Math.asin(raioBase / R);
        const g = new THREE.SphereGeometry(R, 48, 12, 0, Math.PI * 2, 0, th);
        g.rotateX(Math.PI / 2);
        g.translate(0, 0, -R * Math.cos(th));
        return g;
      };
      malha(capa(0.75, 0.36), M.vidroInterno, tubo, 0, 0, 0.4);
      malha(capa(1.0, 0.47), M.vidro, tubo, 0, 0, 0.5);
      parte('lente', lente, new THREE.Vector3(0.45, 0.45, 1.05));

      await fatiar();
      // Flash e visor, na frente da placa de cima; o visor tem a ocular atrás.
      const flash = new THREE.Group();
      flash.position.set(0.66, 0.76, 0.53);
      modelo.add(flash);
      malha(bloco(0.48, 0.28, 0.05, 0.04, 0.04, 0.015), M.prata, flash);
      this.janela = malha(new THREE.PlaneGeometry(0.4, 0.2), M.janela, flash, 0, 0, 0.027);
      const pFlash = parte('flash', flash, new THREE.Vector3(0.1, 0.1, 0.05));
      this.janelaMat = this.janela.material;
      this.luzFlash = new THREE.PointLight(0xffffff, 0, 9, 1.6);
      this.luzFlash.position.set(0, 0, 0.4);
      flash.add(this.luzFlash);
      pFlash.mats = pFlash.mats.filter((m) => m !== this.janelaMat);

      const visor = new THREE.Group();
      visor.position.set(1.3, 0.76, 0);
      modelo.add(visor);
      malha(bloco(0.54, 0.3, 0.06, 0.05, 0.05, 0.015), M.prata, visor, 0, 0, 0.535);
      malha(new THREE.PlaneGeometry(0.44, 0.2), M.vidro, visor, 0, 0, 0.567);
      malha(bloco(0.5, 0.36, 0.14, 0.12, 0.12, 0.04), M.borracha, visor, 0, 0, -0.58);
      parte('visor', visor, new THREE.Vector3(0.12, 0.1, 0.56));

      await fatiar();
      // Obturador sobre a empunhadura, com colar serrilhado.
      const obturador = new THREE.Group();
      obturador.position.set(-1.27, 1.03, 0.12);
      modelo.add(obturador);
      const colar = malha(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 64), M.prataSerrilhada, obturador, 0, 0.04, 0);
      colar.rotation.y = 0.3;
      const botao = (this.botaoObturador = new THREE.Group());
      botao.position.y = 0.08;
      obturador.add(botao);
      malha(new THREE.CylinderGeometry(0.12, 0.13, 0.08, 48), M.prata, botao, 0, 0.04, 0);
      const cupula = new THREE.SphereGeometry(0.12, 32, 8, 0, Math.PI * 2, 0, 0.5);
      malha(cupula, M.preto, botao, 0, 0.08 - 0.12 * Math.cos(0.5), 0);
      parte('obturador', obturador, new THREE.Vector3(0, 0.2, 0));
      this.ancoras = { saida: new THREE.Vector3(0.25, 1.1, 0.32), flash: new THREE.Vector3(0.66, 0.76, 0.6) };

      await fatiar();
      // Seletor de modo: gira um passo a cada modo.
      const seletor = (this.seletor = new THREE.Group());
      seletor.position.set(-0.52, 1.03, 0.08);
      modelo.add(seletor);
      malha(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 64), M.prataSerrilhada, seletor, 0, 0.08, 0);
      const topo = malha(new THREE.CircleGeometry(0.3, 64), new THREE.MeshStandardMaterial({ map: T.mostrador, metalness: 0.8, roughness: 0.35 }), seletor, 0, 0.161, 0);
      topo.rotation.x = -Math.PI / 2;
      parte('seletor', seletor, new THREE.Vector3(0, 0.18, 0.1));

      await fatiar();
      // Ilhoses e alça de cordão, presa num eixo que balança.
      [-1.76, 1.76].forEach((x) => malha(new THREE.TorusGeometry(0.08, 0.024, 12, 28), M.prata, null, x, 0.7, 0));
      const alca = (this.alca = new THREE.Group());
      alca.position.set(0, 0.7, 0);
      modelo.add(alca);
      const lado = [[-1.8, 0, 0], [-2.02, -0.22, -0.06], [-2.04, -1.0, -0.3], [-1.5, -1.95, -0.52], [-0.6, -2.35, -0.62]];
      const pontos = lado.concat([[0, -2.42, -0.64]], lado.slice().reverse().map((p) => [-p[0], p[1], p[2]])).map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      malha(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos, false, 'centripetal'), 220, 0.042, 10, false), M.alca, alca);
      parte('alca', alca, new THREE.Vector3(-2.02, -0.9, -0.28));

      modelo.traverse((m) => m.isMesh && this.alvos.push(m));
      // Gira em torno do centro do conjunto, não do corpo.
      modelo.position.set(-0.1, 0.25, -0.4);
      return modelo;
    }

    prepararEstado() {
      this.yaw = 0;
      this.pitch = 0;
      this.vYaw = this.vPitch = 0;
      this.ultimaInteracao = performance.now();
      this.giroAuto = 0;
      this.volta = null;
      this.arrasto = null;
      this.teclas = new Set();
      this.mouse = null;
      this.hover = null;
      this.precisaEscolher = false;
      this.aim = { x: 0, y: 0 };
      this.desloca = 0;
      this.disparo = null;
      this.pressao = 0;
      this.flash = 0;
      this.coice = 0;
      this.seletorAng = this.seletorAlvo = 0;
      this.alcaAng = { x: 0, z: 0, vx: 0, vz: 0 };
      this.yawAnterior = 0;
      this.pitchAnterior = 0;
      this.rolagem = this.lerRolagem();
      this.entrada = movimentoReduzido.matches ? 1 : 0;
      this.inicioEntrada = null;
      this.tempo = 0;
      this.ultimo = 0;
      this.quadros = [];
      this.espera = 0;
      this.sujo = true;
    }

    comecarEntrada() {
      if (!this.modelo || this.inicioEntrada !== null) return;
      this.inicioEntrada = performance.now();
      if (movimentoReduzido.matches) this.entrada = 1;
      this.sujo = true;
    }

    // ---------- eventos ----------

    ligarEventos() {
      const p = this.palco;
      p.addEventListener('pointerdown', (e) => this.aoApertar(e));
      p.addEventListener('pointermove', (e) => this.aoMover(e));
      p.addEventListener('pointerup', (e) => this.aoSoltar(e, false));
      p.addEventListener('pointercancel', (e) => this.aoSoltar(e, true));
      p.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'mouse') return;
        this.mouse = null;
        this.definirHover(null);
        this.sujo = true;
      });
      p.addEventListener('keydown', (e) => this.aoTeclar(e, true));
      p.addEventListener('keyup', (e) => this.aoTeclar(e, false));
      p.addEventListener('blur', () => this.teclas.clear());
      addEventListener('scroll', () => (this.rolou = true), { passive: true });
      new ResizeObserver(() => this.redimensionar()).observe(this.cena);
      const aoMudarMovimento = () => {
        if (movimentoReduzido.matches) this.entrada = 1;
        this.sujo = true;
      };
      movimentoReduzido.addEventListener ? movimentoReduzido.addEventListener('change', aoMudarMovimento) : movimentoReduzido.addListener(aoMudarMovimento);
    }

    local(e) {
      const r = this.cena.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    interagiu() {
      this.ultimaInteracao = performance.now();
      this.giroAuto = 0;
      this.sujo = true;
    }

    aoApertar(e) {
      if (e.button !== undefined && e.button > 0) return;
      const pt = this.local(e);
      const agora = performance.now();
      this.arrasto = { id: e.pointerId, x: pt.x, y: pt.y, x0: pt.x, y0: pt.y, t0: agora, t: agora, moveu: false };
      this.vYaw = this.vPitch = 0;
      this.volta = null;
      try {
        this.palco.setPointerCapture(e.pointerId);
      } catch (x) {}
      this.interagiu();
    }

    aoMover(e) {
      const pt = this.local(e);
      if (e.pointerType === 'mouse') {
        this.mouse = pt;
        this.precisaEscolher = true;
        this.sujo = true;
      }
      const ar = this.arrasto;
      if (!ar || ar.id !== e.pointerId) return;
      if (!ar.moveu && Math.hypot(pt.x - ar.x0, pt.y - ar.y0) > 5) {
        ar.moveu = true;
        this.palco.classList.add('camera-palco--arrastando');
        this.definirHover(null);
      }
      if (!ar.moveu) return;
      const agora = performance.now();
      const dt = Math.max(1, agora - ar.t) / 1000;
      const dYaw = (pt.x - ar.x) * SENS, dPitch = (pt.y - ar.y) * SENS;
      this.yaw += dYaw;
      this.pitch = limitar(this.pitch + dPitch, PITCH_MIN, PITCH_MAX);
      this.vYaw = this.vYaw * 0.5 + (dYaw / dt) * 0.5;
      this.vPitch = this.vPitch * 0.5 + (dPitch / dt) * 0.5;
      ar.x = pt.x;
      ar.y = pt.y;
      ar.t = agora;
      this.interagiu();
    }

    aoSoltar(e, cancelado) {
      const ar = this.arrasto;
      if (!ar || ar.id !== e.pointerId) return;
      this.arrasto = null;
      this.palco.classList.remove('camera-palco--arrastando');
      // Parado antes de soltar: sem inércia.
      if (cancelado || performance.now() - ar.t > 90) this.vYaw = this.vPitch = 0;
      if (!cancelado && !ar.moveu && performance.now() - ar.t0 < 600) this.clicar(this.local(e));
      this.interagiu();
    }

    aoTeclar(e, apertou) {
      const setas = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1 };
      if (setas[e.key]) {
        e.preventDefault();
        if (apertou) this.teclas.add(e.key);
        else this.teclas.delete(e.key);
        this.volta = null;
        this.interagiu();
        return;
      }
      if (apertou && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        if (!e.repeat) this.fotografar();
      }
    }

    parteNoPonto(pt) {
      const ndc = new this.THREE.Vector2((pt.x / this.largura) * 2 - 1, -(pt.y / this.altura) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      const hit = this.raycaster.intersectObjects(this.alvos, false)[0];
      if (!hit) return undefined; // fora da câmera
      return hit.object.userData.parte || null; // null: corpo, sem rótulo
    }

    clicar(pt) {
      const p = this.parteNoPonto(pt);
      if (p === undefined) return;
      if (p && p.nome === 'seletor') return this.definirModo(this.modo + 1 >= this.categorias.length ? -1 : this.modo + 1);
      if (p && p.nome === 'alca') {
        if (!movimentoReduzido.matches) this.alcaAng.vx += 3.2;
        return;
      }
      this.fotografar();
    }

    textoDaParte(p) {
      const t = TEXTO.partes[p.nome];
      if (p.nome !== 'seletor') return t;
      return t + ' · ' + (this.modo < 0 ? TEXTO.todas : this.categorias[this.modo].nome);
    }

    definirHover(p) {
      if (p === this.hover) return;
      this.hover = p;
      this.rotulo.classList.toggle('camera-rotulo--visivel', !!p);
      if (p) this.rotuloTexto.textContent = this.textoDaParte(p);
      this.sujo = true;
    }

    lerRolagem() {
      const r = this.cena.getBoundingClientRect();
      const vh = innerHeight || 1;
      return limitar((vh - r.top) / (vh + r.height), 0, 1);
    }

    // ---------- tamanho e laço ----------

    redimensionar() {
      if (!this.renderer) return;
      const w = this.cena.clientWidth, h = this.cena.clientHeight;
      if (!w || !h) return;
      this.largura = w;
      this.altura = h;
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.sujo = true;
    }

    ajustarLaco() {
      const rodar = this.renderer && this.visivel && !document.hidden;
      if (rodar && !this.raf) {
        this.ultimo = performance.now();
        this.raf = requestAnimationFrame((t) => this.quadro(t));
      } else if (!rodar && this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    quadro(agora) {
      this.raf = requestAnimationFrame((t) => this.quadro(t));
      const dt = Math.min(0.05, Math.max(0, (agora - this.ultimo) / 1000));
      this.ultimo = agora;
      if (!this.largura) return;
      const mov = !movimentoReduzido.matches;
      let mudou = this.sujo;
      this.sujo = false;
      let girou = false;

      // Entrada
      if (this.inicioEntrada !== null && this.entrada < 1) {
        this.entrada = mov ? Math.min(1, (agora - this.inicioEntrada) / DURACAO_ENTRADA) : 1;
        mudou = true;
      }
      if (this.entrada >= 1 && !this.el.classList.contains('camera--pronta')) this.el.classList.add('camera--pronta');

      // Giro: volta à frente, setas, inércia e giro sozinho.
      if (this.volta) {
        const v = this.volta;
        const t = Math.min(1, (agora - v.t0) / 520);
        const e = entraSai(t);
        this.yaw = v.de.yaw + (v.para.yaw - v.de.yaw) * e;
        this.pitch = v.de.pitch + (v.para.pitch - v.de.pitch) * e;
        if (t >= 1) this.volta = null;
        mudou = true;
      } else if (!this.arrasto) {
        if (this.teclas.size) {
          this.vYaw = (this.teclas.has('ArrowRight') ? VEL_TECLA : 0) - (this.teclas.has('ArrowLeft') ? VEL_TECLA : 0);
          this.vPitch = (this.teclas.has('ArrowDown') ? VEL_TECLA * 0.6 : 0) - (this.teclas.has('ArrowUp') ? VEL_TECLA * 0.6 : 0);
          this.ultimaInteracao = agora;
        }
        if (Math.abs(this.vYaw) > 0.002 || Math.abs(this.vPitch) > 0.002) {
          this.yaw += this.vYaw * dt;
          this.pitch = limitar(this.pitch + this.vPitch * dt, PITCH_MIN, PITCH_MAX);
          if (!this.teclas.size) {
            const amortece = Math.exp(-dt * (mov ? 2.8 : 14));
            this.vYaw *= amortece;
            this.vPitch *= amortece;
          }
          mudou = true;
        } else {
          this.vYaw = this.vPitch = 0;
        }
        if (mov && this.entrada >= 1 && !this.hover && agora - this.ultimaInteracao > ESPERA_GIRO) {
          this.giroAuto = Math.min(1, this.giroAuto + dt * 0.4);
          this.yaw += GIRO * this.giroAuto * dt;
          // A inclinação volta devagar ao normal.
          this.pitch += (0 - this.pitch) * (1 - Math.exp(-dt * 0.8));
          girou = true;
        }
      }

      // Mira: a lente procura o mouse, de leve.
      if (mov) {
        const centroX = this.largura * (0.5 - DESLOCA * this.desloca);
        const alvoY = this.mouse && !this.arrasto ? limitar((this.mouse.x - centroX) / this.largura, -0.6, 0.6) * 0.75 : 0;
        const alvoX = this.mouse && !this.arrasto ? limitar(this.mouse.y / this.altura - 0.5, -0.6, 0.6) * 0.5 : 0;
        const f = 1 - Math.exp(-dt * 3.5);
        this.aim.x += (alvoX - this.aim.x) * f;
        this.aim.y += (alvoY - this.aim.y) * f;
        if (Math.abs(alvoX - this.aim.x) > 1e-4 || Math.abs(alvoY - this.aim.y) > 1e-4) mudou = true;
      } else {
        this.aim.x = this.aim.y = 0;
      }

      // Com foto na mesa, a câmera abre espaço à esquerda.
      const deslocaAlvo = this.el.classList.contains('camera--com-foto') ? 1 : 0;
      if (Math.abs(deslocaAlvo - this.desloca) > 1e-4) {
        this.desloca += (deslocaAlvo - this.desloca) * (mov ? 1 - Math.exp(-dt * 4) : 1);
        mudou = true;
      }

      // Rolagem: a lente avança e o anel de foco gira.
      if (this.rolou) {
        this.rolou = false;
        const r = this.lerRolagem();
        if (Math.abs(r - this.rolagem) > 1e-4) {
          this.rolagem = r;
          mudou = true;
        }
      }

      // Disparo: obturador desce, o flash acende e a câmera dá um leve tranco.
      if (this.disparo !== null) {
        const t = (agora - this.disparo) / 1000;
        this.pressao = t < 0.07 ? t / 0.07 : t < 0.22 ? 1 : Math.max(0, 1 - (t - 0.22) / 0.16);
        this.flash = t < 0.07 ? 0 : Math.exp(-(t - 0.07) * 11);
        this.coice = Math.exp(-t * 6) * Math.sin(t * 24) * 0.04;
        if (t > 1.1) {
          this.disparo = null;
          this.pressao = this.flash = this.coice = 0;
        }
        mudou = true;
      }

      // Seletor gira até o passo do modo.
      if (Math.abs(this.seletorAlvo - this.seletorAng) > 1e-4) {
        this.seletorAng += (this.seletorAlvo - this.seletorAng) * (mov ? 1 - Math.exp(-dt * 12) : 1);
        mudou = true;
      }

      // Alça: mola que balança com o giro e o flutuar.
      if (mov) {
        const a = this.alcaAng;
        const dYaw = dt ? (this.yaw - this.yawAnterior) / dt : 0;
        const dPitch = dt ? (this.pitch - this.pitchAnterior) / dt : 0;
        a.vx += (-60 * a.x - 4.5 * a.vx - dPitch * 6) * dt;
        a.vz += (-60 * a.z - 4.5 * a.vz + dYaw * 2.5) * dt;
        a.x = limitar(a.x + a.vx * dt, -0.7, 0.7);
        a.z = limitar(a.z + a.vz * dt, -0.35, 0.35);
      } else {
        this.alcaAng.x = this.alcaAng.z = 0;
      }
      this.yawAnterior = this.yaw;
      this.pitchAnterior = this.pitch;

      // Passar o mouse sobre as partes.
      if (this.mouse && (this.precisaEscolher || mudou || girou) && !this.arrasto) {
        this.precisaEscolher = false;
        const p = this.parteNoPonto(this.mouse);
        this.definirHover(p || null);
        this.palco.classList.toggle('camera-palco--clicavel', p !== undefined);
      }
      this.partes.forEach((p) => {
        const alvo = p === this.hover ? 1 : 0;
        if (Math.abs(alvo - p.brilho) > 1e-3) {
          p.brilho += (alvo - p.brilho) * (mov ? 1 - Math.exp(-dt * 12) : 1);
          mudou = true;
        }
      });

      if (mov) this.tempo += dt; // flutuar

      // Só flutuando e girando sozinha, ninguém vê diferença entre 60 e 30 quadros por segundo: desenha a metade.
      this.espera += dt;
      if (mudou || (mov && this.espera >= 1 / 30 - 0.004)) {
        this.espera = 0;
        this.desenhar();
      }
      this.medir(dt);
    }

    desenhar() {
      const mov = !movimentoReduzido.matches;
      const e = sai(this.entrada);
      const t = this.tempo;
      const flutua = mov ? Math.sin(t * 1.1) * 0.07 : 0;

      this.raiz.position.y = flutua - (1 - e) * 1.4;
      this.raiz.rotation.z = mov ? Math.sin(t * 0.7) * 0.025 : 0;
      this.raiz.scale.setScalar(0.82 + 0.18 * e);
      this.mira.rotation.set(this.aim.x + this.coice, this.aim.y, 0);
      this.giro.rotation.set(PITCH_BASE + this.pitch, YAW_BASE + this.yaw - (1 - e) * 2.6, 0);

      // Lente: avança com a rolagem, foca ao passar o mouse e estica um instante na entrada.
      const foco = this.partes[0].brilho;
      const rolagem = mov ? this.rolagem : 0.5;
      this.tubo.position.z = 0.4 + 0.42 * rolagem * rolagem + 0.06 * foco + Math.sin(e * Math.PI) * 0.3;
      this.foco.rotation.z = rolagem * Math.PI * 1.4 + foco * 0.5;
      this.abertura.rotation.z = -rolagem * Math.PI * 0.5;
      this.botaoObturador.position.y = 0.08 - 0.05 * this.pressao;
      this.seletor.rotation.y = this.seletorAng;
      this.alca.rotation.set(this.alcaAng.x, 0, this.alcaAng.z);

      // Flash: luz no estúdio, janela acesa e exposição mais alta por um instante.
      this.luzFlash.intensity = 7 * this.flash;
      this.janelaMat.emissiveIntensity = Math.max(3 * this.flash, 0.25 * this.partes[1].brilho);
      this.renderer.toneMappingExposure = 1 + 0.9 * this.flash;
      this.partes.forEach((p) => p.mats.forEach((m) => {
        m.emissive.setRGB(1, 1, 1);
        m.emissiveIntensity = 0.16 * p.brilho;
      }));

      // Distância para o RAIO caber na altura e na metade da largura.
      const tanH = Math.tan((FOV / 2) * GRAU);
      const D = Math.max(RAIO / (OCUPA * tanH), RAIO / (0.5 * tanH * this.camera.aspect));
      this.camera.position.set(0, D * 0.14, D);
      this.camera.lookAt(0, -0.1, 0);
      this.camera.setViewOffset(this.largura, this.altura, this.desloca * DESLOCA * this.largura, 0, this.largura, this.altura);

      this.renderer.render(this.cena3d, this.camera);
      this.posicionarRotulo();
    }

    posicionarRotulo() {
      if (!this.hover) return;
      const v = this.vTemp.copy(this.hover.ancora);
      this.hover.objeto.localToWorld(v);
      v.project(this.camera);
      const x = (v.x * 0.5 + 0.5) * this.largura;
      const y = (-v.y * 0.5 + 0.5) * this.altura;
      this.rotulo.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    }

    // Computador fraco: se os quadros demoram, baixa a resolução para 1.
    medir(dt) {
      if (this.pixelRatio <= 1 || !dt) return;
      this.quadros.push(dt);
      if (this.quadros.length < 90) return;
      const media = this.quadros.reduce((a, b) => a + b, 0) / this.quadros.length;
      this.quadros.length = 0;
      if (media > 0.045) {
        this.pixelRatio = 1;
        this.redimensionar();
      }
    }
  }

  function montar(el) {
    if (!el.__cameraHGM) el.__cameraHGM = new Camera(el);
    return el.__cameraHGM;
  }

  function montarTodos() {
    document.querySelectorAll('[data-camera]').forEach(montar);
  }

  window.CameraHGM = { montar, montarTodos };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarTodos);
  else montarTodos();
})();
