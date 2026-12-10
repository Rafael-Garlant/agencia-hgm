// Globo 3D dos países com atuação da Agência HGM.
// Script comum (sem import): módulos ES não abrem por file:// no Chrome, e assim o globo abre com
// duplo clique e no GitHub Pages. Ele carrega sozinho, da própria pasta, paises.js, lib/ e dados/.
// Uso: <div data-globo data-tema="escuro"></div> e <script src="globo/globo.js" defer></script>.
(function () {
  'use strict';

  const PASTA = (function () {
    const src = document.currentScript && document.currentScript.src;
    return src ? src.slice(0, src.lastIndexOf('/') + 1) : '';
  })();

  const TEXTO = {
    titulo: 'Países com atuação da Agência HGM',
    rotuloPalco: 'Globo dos países com atuação da Agência HGM. Use as setas para girar, + e − para aproximar e Esc para fechar o cartão.',
    dicaMouse: 'Arraste para girar · clique num país destacado',
    dicaToque: 'Arraste para girar · dois dedos aproximam',
    avisoRoda: 'Clique no globo para aproximar com a roda do mouse',
    aproximar: 'Aproximar',
    afastar: 'Afastar',
    inicio: 'Voltar à vista inicial',
    cartaoRotulo: 'Atuação da Agência HGM',
    base: 'Base',
    baseDaAgencia: (cidade) => 'Base da agência em ' + cidade,
    fechar: 'Fechar',
    semWebgl: 'O globo em 3D não abriu neste navegador.',
  };

  // Recortes do Natural Earth sem código ISO numérico.
  const SEM_CODIGO = {
    'N. Cyprus': { codigo: '', nome: 'Chipre do Norte' },
    Somaliland: { codigo: '', nome: 'Somalilândia' },
    Kosovo: { codigo: 'XK', nome: 'Kosovo' },
  };

  const GRAU = Math.PI / 180;
  const FOV = 30;
  const OCUPA = 0.8; // fração do menor lado ocupada pelo globo, sem zoom
  const ZOOM_MIN = 0.8;
  const ZOOM_MAX = 2.8;
  const LAT_MAX = 75;
  const ESPERA_GIRO = 4000; // ms parado até voltar a girar sozinho
  const GIRO = 4.5; // graus por segundo
  const DURACAO_ENTRADA = 2600;

  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const mouseFino = matchMedia('(hover: hover) and (pointer: fine)');

  // ---------- carregamento ----------

  const promessas = {};
  function carregar(arquivo, global) {
    if (global && window[global]) return Promise.resolve();
    if (!promessas[arquivo]) {
      promessas[arquivo] = new Promise((ok, falha) => {
        // O logo 3D da abertura pode já estar baixando o Three: espera por ele em vez de baixar de novo.
        let s = document.querySelector('script[src$="globo/' + arquivo + '"]');
        if (!s) {
          s = document.createElement('script');
          s.src = PASTA + arquivo;
          s.async = false;
          document.head.appendChild(s);
        }
        s.addEventListener('load', ok);
        s.addEventListener('error', () => falha(new Error('Globo HGM: não carregou ' + arquivo)));
      });
    }
    return promessas[arquivo];
  }

  function carregarPesados() {
    return Promise.all([
      carregar('lib/three.min.js', 'THREE'),
      carregar('lib/topojson-client.min.js', 'topojson'),
      carregar('dados/mundo-110m.js', 'HGM_GLOBO_MUNDO'),
      carregar('dados/codigos-iso.js', 'HGM_GLOBO_CODIGOS'),
    ]);
  }

  // ---------- trabalho em fatias ----------
  // Tarefa de mais de 50 ms trava o toque no celular. A montagem da cena devolve a vez ao navegador a cada ~8 ms: await fatiar().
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

  function temWebgl() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }

  // ---------- geografia ----------

  function vetor(lat, lon, r) {
    const cl = Math.cos(lat * GRAU);
    return [r * cl * Math.sin(lon * GRAU), r * Math.sin(lat * GRAU), r * cl * Math.cos(lon * GRAU)];
  }

  function latLonDe(x, y, z) {
    const r = Math.hypot(x, y, z) || 1;
    return { lat: Math.asin(y / r) / GRAU, lon: Math.atan2(x, z) / GRAU };
  }

  function angulo(a, b) {
    const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return Math.acos(Math.max(-1, Math.min(1, d)));
  }

  function dentroDoAnel(lon, lat, anel) {
    let dentro = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const xi = anel[i][0], yi = anel[i][1], xj = anel[j][0], yj = anel[j][1];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  }

  async function prepararPaises() {
    const topo = window.HGM_GLOBO_MUNDO;
    const colecao = window.topojson.feature(topo, topo.objects.countries);
    const porNumero = {};
    window.HGM_GLOBO_CODIGOS.forEach((c) => (porNumero[c[2]] = c[0]));
    let nomes = null;
    try {
      nomes = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
    } catch (e) {}

    await fatiar();
    const paises = [];
    for (const [i, f] of colecao.features.entries()) {
      if (i % 4 === 0) await fatiar();
      const extra = SEM_CODIGO[f.properties.name];
      const codigo = f.id && porNumero[f.id] ? porNumero[f.id] : extra ? extra.codigo : '';
      let nome = extra ? extra.nome : f.properties.name;
      if (codigo && nomes && !extra) {
        try {
          nome = nomes.of(codigo) || nome;
        } catch (e) {}
      }
      const g = f.geometry || { type: 'MultiPolygon', coordinates: [] };
      const poligonos = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).map((aneis) => {
        const caixa = [180, 90, -180, -90];
        aneis[0].forEach((p) => {
          caixa[0] = Math.min(caixa[0], p[0]);
          caixa[1] = Math.min(caixa[1], p[1]);
          caixa[2] = Math.max(caixa[2], p[0]);
          caixa[3] = Math.max(caixa[3], p[1]);
        });
        return { aneis, caixa };
      });
      paises.push({ indice: i, codigo, nome, poligonos, pontos: 0, soma: [0, 0, 0], centro: null, alcance: 0 });
    }
    return paises;
  }

  function paisEm(paises, lat, lon) {
    for (let i = 0; i < paises.length; i++) {
      const ps = paises[i].poligonos;
      for (let k = 0; k < ps.length; k++) {
        const c = ps[k].caixa;
        if (lon < c[0] || lon > c[2] || lat < c[1] || lat > c[3]) continue;
        const aneis = ps[k].aneis;
        if (!dentroDoAnel(lon, lat, aneis[0])) continue;
        let buraco = false;
        for (let h = 1; h < aneis.length && !buraco; h++) buraco = dentroDoAnel(lon, lat, aneis[h]);
        if (!buraco) return paises[i].indice;
      }
    }
    return -1;
  }

  // ---------- shaders ----------

  const VERT_PONTOS = `
    attribute float pais;
    attribute float destaque;
    attribute float atraso;
    uniform float uIntro, uEscala, uTamanho, uHover, uHoverForca, uTempo, uMovimento, uAlfaPonto;
    uniform vec3 uCorPonto, uCorDestaque, uCorHover;
    varying vec3 vCor;
    varying float vAlfa;
    void main() {
      vec4 m = modelMatrix * vec4(position, 1.0);
      float frente = dot(normalize(m.xyz), normalize(cameraPosition - m.xyz));
      float surge = smoothstep(atraso, atraso + 0.12, uIntro);
      float h = abs(pais - uHover) < 0.5 ? uHoverForca : 0.0;
      float cintila = 0.82 + 0.18 * sin(uTempo * 1.7 + atraso * 41.0) * uMovimento;
      vCor = mix(mix(uCorPonto, uCorDestaque, destaque * cintila), uCorHover, h * (1.0 - destaque));
      vAlfa = surge * smoothstep(-0.02, 0.32, frente) * mix(uAlfaPonto, 1.0, max(destaque, h));
      vec4 mv = viewMatrix * m;
      gl_Position = projectionMatrix * mv;
      gl_PointSize = uTamanho * (1.0 + 0.3 * destaque + 0.45 * h) * (0.3 + 0.7 * surge) * uEscala / -mv.z;
    }`;

  const FRAG_PONTOS = `
    varying vec3 vCor;
    varying float vAlfa;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.32, d) * vAlfa;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vCor, a);
    }`;

  const VERT_LINHAS = `
    attribute float pais;
    attribute float destaque;
    attribute float atraso;
    uniform float uIntro, uHover, uHoverForca, uAlfaLinha;
    uniform vec3 uCorLinha, uCorDestaque, uCorHover;
    varying vec3 vCor;
    varying float vAlfa;
    void main() {
      float h = abs(pais - uHover) < 0.5 ? uHoverForca : 0.0;
      float d = max(destaque, h);
      vec4 m = modelMatrix * vec4(position * (1.0 + 0.002 * d), 1.0);
      float frente = dot(normalize(m.xyz), normalize(cameraPosition - m.xyz));
      float surge = smoothstep(atraso, atraso + 0.18, uIntro);
      vCor = mix(mix(uCorLinha, uCorDestaque, destaque), uCorHover, h * (1.0 - destaque));
      vAlfa = surge * smoothstep(-0.02, 0.3, frente) * mix(uAlfaLinha, 1.0, d);
      gl_Position = projectionMatrix * viewMatrix * m;
    }`;

  const FRAG_COR = `
    varying vec3 vCor;
    varying float vAlfa;
    void main() {
      if (vAlfa < 0.01) discard;
      gl_FragColor = vec4(vCor, vAlfa);
    }`;

  const VERT_CORPO = `
    varying vec3 vN;
    void main() {
      vN = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

  const FRAG_CORPO = `
    uniform vec3 uCorpo, uCorpoBorda;
    uniform float uAlfaCorpo;
    varying vec3 vN;
    void main() {
      float borda = pow(1.0 - abs(vN.z), 2.2);
      gl_FragColor = vec4(mix(uCorpo, uCorpoBorda, borda), uAlfaCorpo);
    }`;

  const VERT_BRILHO = `
    varying vec2 vP;
    void main() {
      vP = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;

  // Halo em volta do globo: plano na altura do centro, atrás da superfície visível.
  const FRAG_BRILHO = `
    uniform vec3 uCorBrilho;
    uniform float uForca, uRaio;
    varying vec2 vP;
    void main() {
      float d = max(length(vP) - uRaio, 0.0);
      float a = uForca * (0.65 * exp(-d / 0.025) + 0.35 * exp(-d / 0.07)) * (1.0 - smoothstep(0.08, 0.22, d));
      if (a < 0.004) discard;
      gl_FragColor = vec4(uCorBrilho, a);
    }`;

  const VERT_ARCO = `
    attribute float t;
    attribute float fase;
    uniform float uTempo, uEscala, uMovimento;
    varying float vT;
    varying float vCabeca;
    void main() {
      vT = t;
      vCabeca = fract(uTempo * 0.28 + fase);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float perto = (t - vCabeca) / 0.01;
      gl_PointSize = 0.034 * exp(-perto * perto) * uMovimento * uEscala / -mv.z;
    }`;

  const FRAG_ARCO = `
    uniform vec3 uCorArco;
    uniform float uDesenho, uMovimento, uAlfaArco;
    varying float vT;
    varying float vCabeca;
    void main() {
      if (vT > uDesenho) discard;
      float d = vCabeca - vT;
      float cauda = d >= 0.0 && d < 0.32 ? pow(1.0 - d / 0.32, 2.0) : 0.0;
      gl_FragColor = vec4(uCorArco, min(1.0, uAlfaArco + cauda * uMovimento));
    }`;

  const FRAG_CABECA = `
    uniform vec3 uCorArco;
    uniform float uDesenho;
    varying float vT;
    void main() {
      if (vT > uDesenho) discard;
      float d = length(gl_PointCoord - 0.5);
      float a = smoothstep(0.5, 0.0, d);
      if (a < 0.02) discard;
      gl_FragColor = vec4(uCorArco, a);
    }`;

  const VERT_PLANO = `
    varying vec2 vUv;
    varying float vFrente;
    void main() {
      vUv = uv;
      vec4 m = modelMatrix * vec4(position, 1.0);
      vFrente = dot(normalize(m.xyz), normalize(cameraPosition - m.xyz));
      gl_Position = projectionMatrix * viewMatrix * m;
    }`;

  // Base: ponto central e anéis que se expandem (um anel parado com movimento reduzido).
  const FRAG_BASE = `
    uniform vec3 uCorDestaque;
    uniform float uTempo, uMovimento, uSurgeBase;
    varying vec2 vUv;
    varying float vFrente;
    float anel(float r, float raio, float esp) { return smoothstep(esp, 0.0, abs(r - raio)); }
    void main() {
      float r = length(vUv - 0.5) * 2.0;
      float a = 0.0;
      if (uMovimento > 0.5) {
        for (int k = 0; k < 2; k++) {
          float f = fract(uTempo * 0.42 + float(k) * 0.5);
          a += anel(r, 0.12 + f * 0.85, 0.045) * pow(1.0 - f, 1.4);
        }
      } else {
        a += anel(r, 0.55, 0.04) * 0.6;
      }
      a += smoothstep(0.13, 0.09, r);
      a += smoothstep(0.3, 0.1, r) * 0.22;
      a *= uSurgeBase * smoothstep(0.0, 0.25, vFrente);
      if (a < 0.01) discard;
      gl_FragColor = vec4(uCorDestaque, min(a, 1.0));
    }`;

  const VERT_ALVO = `
    uniform float uEscala;
    varying float vFrente;
    void main() {
      vec4 m = modelMatrix * vec4(position, 1.0);
      vFrente = dot(normalize(m.xyz), normalize(cameraPosition - m.xyz));
      vec4 mv = viewMatrix * m;
      gl_Position = projectionMatrix * mv;
      gl_PointSize = 0.04 * uEscala / -mv.z;
    }`;

  const FRAG_ALVO = `
    uniform vec3 uCorDestaque;
    uniform float uDesenho;
    varying float vFrente;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      float a = smoothstep(0.12, 0.0, abs(r - 0.78)) + smoothstep(0.32, 0.2, r);
      a *= smoothstep(0.85, 1.0, uDesenho) * smoothstep(0.0, 0.25, vFrente);
      if (a < 0.02) discard;
      gl_FragColor = vec4(uCorDestaque, min(a, 1.0));
    }`;

  // ---------- utilidades ----------

  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const suave = (a, b, x) => {
    const t = limitar((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const entraSai = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const sai = (t) => 1 - Math.pow(1 - t, 3);
  const envolver = (g) => ((((g + 180) % 360) + 360) % 360) - 180;

  function criar(tag, classe, pai, texto) {
    const e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texto != null) e.textContent = texto;
    if (pai) pai.appendChild(e);
    return e;
  }

  let contador = 0;

  // ---------- componente ----------

  class Globo {
    constructor(el) {
      this.el = el;
      this.id = 'globo-' + ++contador;
      this.iniciado = false;
      this.visivel = false;
      this.raf = 0;
      el.classList.add('globo');
      if (!el.getAttribute('data-tema')) el.setAttribute('data-tema', 'escuro');
      this.montarDom();
      carregar('paises.js', 'HGM_PAISES')
        .then(() => {
          this.lista = (window.HGM_PAISES || []).filter((p) => p && p.codigo && p.nome);
          this.base = window.HGM_BASE || null;
          this.montarLegenda();
          this.observar();
        })
        .catch((e) => {
          console.warn(e.message);
          this.lista = [];
          this.montarLegenda();
          this.semTresD();
        });
    }

    montarDom() {
      const el = this.el;
      el.textContent = '';
      this.cena = criar('div', 'globo-cena', el);
      const palco = (this.palco = criar('div', 'globo-palco', this.cena));
      palco.tabIndex = 0;
      palco.setAttribute('role', 'application');
      palco.setAttribute('aria-label', TEXTO.rotuloPalco);
      palco.setAttribute('aria-describedby', this.id + '-titulo');
      this.marcas = criar('div', 'globo-marcas', this.cena);
      this.marcas.setAttribute('aria-hidden', 'true');
      this.nome = criar('div', 'globo-nome', this.marcas);

      const cartao = (this.cartao = criar('div', 'globo-cartao', this.cena));
      cartao.hidden = true;
      criar('p', 'globo-cartao-rotulo', cartao, TEXTO.cartaoRotulo);
      this.cartaoNome = criar('p', 'globo-cartao-nome', cartao);
      this.cartaoBase = criar('p', 'globo-cartao-base', cartao);
      const fechar = criar('button', 'globo-cartao-fechar', cartao);
      fechar.type = 'button';
      fechar.setAttribute('aria-label', TEXTO.fechar);
      fechar.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9"/></svg>';
      fechar.addEventListener('click', () => this.fecharCartao(true));

      this.anuncio = criar('p', 'globo-vh', this.cena);
      this.anuncio.setAttribute('aria-live', 'polite');

      this.aviso = criar('p', 'globo-aviso', this.cena);
      this.aviso.setAttribute('aria-hidden', 'true');

      const rodape = criar('div', 'globo-rodape', el);
      const nivel = parseInt(el.getAttribute('data-titulo-nivel'), 10);
      const tagTitulo = nivel >= 1 && nivel <= 6 ? 'h' + nivel : 'p';
      this.legenda = criar('div', 'globo-legenda', rodape);
      const titulo = criar(tagTitulo, 'globo-titulo', this.legenda, TEXTO.titulo);
      titulo.id = this.id + '-titulo';
      this.listaEl = criar('ul', 'globo-paises', this.legenda);
      this.listaEl.setAttribute('aria-labelledby', titulo.id);
      const lado = criar('div', 'globo-lado', rodape);
      this.dica = criar('p', 'globo-dica', lado, mouseFino.matches ? TEXTO.dicaMouse : TEXTO.dicaToque);

      const controles = (this.controles = criar('div', 'globo-controles', lado));
      const botao = (rotulo, svg, acao) => {
        const b = criar('button', 'globo-botao', controles);
        b.type = 'button';
        b.setAttribute('aria-label', rotulo);
        b.title = rotulo;
        b.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true">' + svg + '</svg>';
        b.addEventListener('click', acao);
      };
      botao(TEXTO.aproximar, '<path d="M8 3v10M3 8h10"/>', () => this.mudarZoom(1.3));
      botao(TEXTO.afastar, '<path d="M3 8h10"/>', () => this.mudarZoom(1 / 1.3));
      botao(TEXTO.inicio, '<circle cx="8" cy="8" r="5"/><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"/>', () => this.vistaInicial());
    }

    montarLegenda() {
      this.listaEl.textContent = '';
      this.botoesPais = [];
      this.lista.forEach((p, i) => {
        const li = criar('li', 'globo-pais', this.listaEl);
        const ehBase = this.base && p.codigo === this.base.codigoPais;
        const b = criar('button', 'globo-pais-botao', li);
        b.type = 'button';
        criar('span', 'globo-pais-nome', b, p.nome);
        if (ehBase) criar('span', 'globo-pais-base', b, TEXTO.base + ' · ' + this.base.nome);
        b.addEventListener('click', () => this.irParaDaLista(i));
        this.botoesPais.push(b);
      });
    }

    observar() {
      if (!temWebgl()) return this.semTresD();
      if (!('IntersectionObserver' in window)) {
        this.visivel = true;
        this.razao = 1;
        return this.iniciar();
      }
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
      this.observador = new IntersectionObserver(
        (e) => {
          const x = e[e.length - 1];
          this.visivel = x.isIntersecting;
          this.razao = x.intersectionRatio;
          if (this.razao >= 0.2) this.comecarEntrada();
          this.ajustarLaco();
        },
        { threshold: [0, 0.2] }
      );
      this.observador.observe(this.el);
      document.addEventListener('visibilitychange', () => this.ajustarLaco());
    }

    iniciar() {
      if (this.iniciado) return;
      this.iniciado = true;
      carregarPesados()
        .then(() =>
          this.montarTresD().then(
            () => this.ajustarLaco(),
            (e) => {
              console.warn('Globo HGM: ' + e.message);
              this.semTresD();
            }
          )
        )
        .catch((e) => {
          console.warn(e.message);
          this.semTresD();
        });
    }

    semTresD(aviso = TEXTO.semWebgl) {
      this.el.classList.add('globo--sem-3d');
      this.cena.remove();
      this.dica.textContent = aviso;
      this.dica.hidden = !aviso;
      this.listaEl.querySelectorAll('button').forEach((b) => {
        const s = document.createElement('span');
        s.className = b.className;
        while (b.firstChild) s.appendChild(b.firstChild);
        b.replaceWith(s);
      });
    }

    // ---------- cena 3D ----------

    async montarTresD() {
      const THREE = window.THREE;
      this.THREE = THREE;
      const canvas = criar('canvas', 'globo-canvas', this.palco);
      canvas.setAttribute('aria-hidden', 'true');
      const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
      renderer.setClearColor(0x000000, 0);
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, mouseFino.matches ? 2 : 1.5);
      renderer.setPixelRatio(this.pixelRatio);

      this.cena3d = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
      this.inclina = new THREE.Group();
      this.mundo = new THREE.Group();
      this.mundo.rotation.order = 'XYZ';
      this.inclina.add(this.mundo);
      this.cena3d.add(this.inclina);

      const u = (this.u = {
        uIntro: { value: 0 },
        uTempo: { value: 0 },
        uMovimento: { value: movimentoReduzido.matches ? 0 : 1 },
        uEscala: { value: 1 },
        uTamanho: { value: 0.01 },
        uHover: { value: -10 },
        uHoverForca: { value: 0 },
        uDesenho: { value: 0 },
        uSurgeBase: { value: 0 },
        uAlfaCorpo: { value: 0 },
        uForca: { value: 0 },
        uRaio: { value: 1 },
        uAlfaPonto: { value: 0.6 },
        uAlfaLinha: { value: 0.3 },
        uAlfaArco: { value: 0.3 },
        uCorPonto: { value: new THREE.Color() },
        uCorLinha: { value: new THREE.Color() },
        uCorDestaque: { value: new THREE.Color() },
        uCorHover: { value: new THREE.Color() },
        uCorpo: { value: new THREE.Color() },
        uCorpoBorda: { value: new THREE.Color() },
        uCorBrilho: { value: new THREE.Color() },
        uCorArco: { value: new THREE.Color() },
      });
      this.forcaBrilho = 0.5;
      this.lerCores();

      const material = (vert, frag, extra) =>
        new THREE.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false }, extra));

      await fatiar();
      // Dados geográficos
      const paises = (this.paises = await prepararPaises());
      await fatiar();
      const porCodigo = {};
      paises.forEach((p) => p.codigo && (porCodigo[p.codigo] = p));
      this.lista.forEach((item) => {
        item.pais = porCodigo[item.codigo] || null;
        if (!item.pais) console.warn('Globo HGM: código de país não encontrado em paises.js: ' + item.codigo);
      });
      const destacados = new Set(this.lista.filter((i) => i.pais).map((i) => i.pais.indice));
      const base = this.base;
      const vBase = base ? vetor(base.lat, base.lon, 1) : [0, 0, 1];
      this.paisBase = base && porCodigo[base.codigoPais] ? porCodigo[base.codigoPais].indice : -1;

      // Corpo
      const corpo = (this.corpo = new THREE.Mesh(
        new THREE.SphereGeometry(1, mouseFino.matches ? 96 : 64, mouseFino.matches ? 64 : 40),
        new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT_CORPO, fragmentShader: FRAG_CORPO, transparent: true, depthWrite: true })
      ));
      corpo.renderOrder = 0;
      this.mundo.add(corpo);

      // Halo
      const brilho = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), material(VERT_BRILHO, FRAG_BRILHO));
      brilho.renderOrder = 1;
      this.cena3d.add(brilho);

      // Pontos da terra: fileiras por latitude, cada ponto sabe a que país pertence.
      const largura = this.cena.clientWidth || 600;
      const passo = largura < 560 ? 1.75 : 1.25;
      u.uTamanho.value = passo * GRAU * 0.62;
      const pos = [], pais = [], dest = [], atraso = [];
      let fileira = 0;
      for (let lat = -90 + passo / 2; lat < 90; lat += passo, fileira++) {
        await fatiar();
        const n = Math.max(1, Math.round((360 * Math.cos(lat * GRAU)) / passo));
        const desloca = (fileira % 2) * 0.5;
        // Só os países que cruzam esta latitude: a fileira inteira não testa o mundo todo ponto a ponto.
        const naFaixa = paises.filter((p) => p.poligonos.some((pl) => lat >= pl.caixa[1] && lat <= pl.caixa[3]));
        for (let i = 0; i < n; i++) {
          const lon = -180 + ((i + desloca) * 360) / n;
          const k = paisEm(naFaixa, lat, lon);
          if (k < 0) continue;
          const v = vetor(lat, lon, 1.003);
          pos.push(v[0], v[1], v[2]);
          pais.push(k);
          dest.push(destacados.has(k) ? 1 : 0);
          atraso.push(Math.min(0.86, (angulo(v.map((c) => c / 1.003), vBase) / Math.PI) * 0.74 + Math.random() * 0.1));
          const p = paises[k];
          p.pontos++;
          p.soma[0] += v[0];
          p.soma[1] += v[1];
          p.soma[2] += v[2];
        }
      }
      const geoPontos = new THREE.BufferGeometry();
      geoPontos.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geoPontos.setAttribute('pais', new THREE.Float32BufferAttribute(pais, 1));
      geoPontos.setAttribute('destaque', new THREE.Float32BufferAttribute(dest, 1));
      geoPontos.setAttribute('atraso', new THREE.Float32BufferAttribute(atraso, 1));
      const pontos = new THREE.Points(geoPontos, material(VERT_PONTOS, FRAG_PONTOS));
      pontos.renderOrder = 3;
      this.mundo.add(pontos);

      // Centro de cada país: média dos pontos; sem pontos, centro da maior caixa.
      paises.forEach((p) => {
        if (p.pontos) {
          p.centro = latLonDe(p.soma[0], p.soma[1], p.soma[2]);
        } else {
          let maior = null, area = -1;
          p.poligonos.forEach((pl) => {
            const a = (pl.caixa[2] - pl.caixa[0]) * (pl.caixa[3] - pl.caixa[1]);
            if (a > area) (area = a), (maior = pl.caixa);
          });
          p.centro = { lat: (maior[1] + maior[3]) / 2, lon: (maior[0] + maior[2]) / 2 };
        }
      });
      // Alcance: maior distância angular entre o centro e um ponto do país (para o zoom ao clicar).
      const centros = paises.map((p) => vetor(p.centro.lat, p.centro.lon, 1));
      for (let i = 0; i < pais.length; i++) {
        if (i % 1024 === 0) await fatiar();
        const k = pais[i];
        const a = angulo([pos[i * 3] / 1.003, pos[i * 3 + 1] / 1.003, pos[i * 3 + 2] / 1.003], centros[k]);
        if (a > paises[k].alcance) paises[k].alcance = a;
      }

      // Fronteiras: o contorno de cada país, em trechos curtos para seguir a curva da esfera.
      const lpos = [], lpais = [], ldest = [], latraso = [];
      for (const p of paises) {
        await fatiar();
        p.poligonos.forEach((pl) =>
          pl.aneis.forEach((anel) => {
            for (let i = 0; i < anel.length - 1; i++) {
              const a = anel[i], b = anel[i + 1];
              // Corte do Natural Earth na linha de 180° e na borda da Antártida: não é fronteira.
              if (Math.abs(a[0]) > 179.9 && Math.abs(b[0]) > 179.9) continue;
              if (Math.abs(b[0] - a[0]) > 180) continue;
              if (a[1] < -89.5 && b[1] < -89.5) continue;
              const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5));
              for (let s = 0; s < n; s++) {
                const t0 = s / n, t1 = (s + 1) / n;
                const v0 = vetor(a[1] + (b[1] - a[1]) * t0, a[0] + (b[0] - a[0]) * t0, 1.0015);
                const v1 = vetor(a[1] + (b[1] - a[1]) * t1, a[0] + (b[0] - a[0]) * t1, 1.0015);
                lpos.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2]);
                const at = Math.min(0.82, (angulo(v0.map((c) => c / 1.0015), vBase) / Math.PI) * 0.78);
                const d = destacados.has(p.indice) ? 1 : 0;
                lpais.push(p.indice, p.indice);
                ldest.push(d, d);
                latraso.push(at, at);
              }
            }
          })
        );
      }
      const geoLinhas = new THREE.BufferGeometry();
      geoLinhas.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
      geoLinhas.setAttribute('pais', new THREE.Float32BufferAttribute(lpais, 1));
      geoLinhas.setAttribute('destaque', new THREE.Float32BufferAttribute(ldest, 1));
      geoLinhas.setAttribute('atraso', new THREE.Float32BufferAttribute(latraso, 1));
      const linhas = new THREE.LineSegments(geoLinhas, material(VERT_LINHAS, FRAG_COR));
      linhas.renderOrder = 2;
      this.mundo.add(linhas);

      // Grade de paralelos e meridianos, bem fraca: mostra o giro também sobre o mar.
      const gpos = [], gatraso = [];
      const trecho = (la0, lo0, la1, lo1) => {
        const v0 = vetor(la0, lo0, 1.001), v1 = vetor(la1, lo1, 1.001);
        gpos.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2]);
        const at = Math.min(0.85, (angulo(v0.map((c) => c / 1.001), vBase) / Math.PI) * 0.8);
        gatraso.push(at, at);
      };
      for (let lon = -180; lon < 180; lon += 30) for (let lat = -80; lat < 80; lat += 2) trecho(lat, lon, lat + 2, lon);
      for (let lat = -60; lat <= 60; lat += 30) for (let lon = -180; lon < 180; lon += 2) trecho(lat, lon, lat, lon + 2);
      const geoGrade = new THREE.BufferGeometry();
      const nGrade = gpos.length / 3;
      geoGrade.setAttribute('position', new THREE.Float32BufferAttribute(gpos, 3));
      geoGrade.setAttribute('pais', new THREE.Float32BufferAttribute(new Array(nGrade).fill(-5), 1));
      geoGrade.setAttribute('destaque', new THREE.Float32BufferAttribute(new Array(nGrade).fill(0), 1));
      geoGrade.setAttribute('atraso', new THREE.Float32BufferAttribute(gatraso, 1));
      this.uGrade = { value: 0.06 };
      const grade = new THREE.LineSegments(
        geoGrade,
        new THREE.ShaderMaterial({ uniforms: Object.assign({}, u, { uAlfaLinha: this.uGrade }), vertexShader: VERT_LINHAS, fragmentShader: FRAG_COR, transparent: true, depthWrite: false })
      );
      grade.renderOrder = 2;
      this.mundo.add(grade);
      this.lerCores();

      // Arcos da base até cada país da lista (o país da base não tem arco).
      const destinos = this.lista.filter((i) => i.pais && i.pais.indice !== this.paisBase);
      if (base && destinos.length) {
        const SEG = 128;
        const apos = [], at = [], afase = [], idx = [], alvos = [];
        destinos.forEach((item, n) => {
          const c = item.pais.centro;
          const b = vetor(c.lat, c.lon, 1);
          const ang = angulo(vBase, b);
          const sen = Math.sin(ang) || 1;
          const altura = 0.04 + 0.18 * (ang / Math.PI);
          const inicio = apos.length / 3;
          for (let s = 0; s <= SEG; s++) {
            const t = s / SEG;
            const wa = Math.sin((1 - t) * ang) / sen, wb = Math.sin(t * ang) / sen;
            const r = 1.002 + altura * Math.sin(Math.PI * t);
            apos.push((vBase[0] * wa + b[0] * wb) * r, (vBase[1] * wa + b[1] * wb) * r, (vBase[2] * wa + b[2] * wb) * r);
            at.push(t);
            afase.push(n * 0.37);
            if (s < SEG) idx.push(inicio + s, inicio + s + 1);
          }
          const v = vetor(c.lat, c.lon, 1.004);
          alvos.push(v[0], v[1], v[2]);
        });
        const atributos = {
          position: new THREE.Float32BufferAttribute(apos, 3),
          t: new THREE.Float32BufferAttribute(at, 1),
          fase: new THREE.Float32BufferAttribute(afase, 1),
        };
        const geoArco = new THREE.BufferGeometry();
        const geoCabeca = new THREE.BufferGeometry();
        Object.keys(atributos).forEach((k) => {
          geoArco.setAttribute(k, atributos[k]);
          geoCabeca.setAttribute(k, atributos[k]);
        });
        geoArco.setIndex(idx);
        const arcos = new THREE.LineSegments(geoArco, material(VERT_ARCO, FRAG_ARCO));
        const cabecas = new THREE.Points(geoCabeca, material(VERT_ARCO, FRAG_CABECA));
        arcos.renderOrder = 4;
        cabecas.renderOrder = 5;
        const geoAlvos = new THREE.BufferGeometry();
        geoAlvos.setAttribute('position', new THREE.Float32BufferAttribute(alvos, 3));
        const marcasAlvo = new THREE.Points(geoAlvos, material(VERT_ALVO, FRAG_ALVO));
        marcasAlvo.renderOrder = 5;
        this.mundo.add(arcos, cabecas, marcasAlvo);
      }

      // Base: plano tangente à esfera com o pulso.
      if (base) {
        const plano = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), material(VERT_PLANO, FRAG_BASE));
        const n = new THREE.Vector3().fromArray(vetor(base.lat, base.lon, 1));
        plano.position.copy(n).multiplyScalar(1.004);
        plano.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
        plano.renderOrder = 6;
        this.mundo.add(plano);
      }

      this.brilho = brilho;
      this.raycaster = new THREE.Raycaster();
      // O canvas do globo não nasce invisível: esconde enquanto o aquecimento desenha pedaços da cena.
      canvas.style.visibility = 'hidden';
      await aquecer(renderer, this.cena3d, this.camera);
      canvas.style.visibility = '';
      this.pronto = true;
      this.montarRotulos(destinos);
      this.prepararEstado();
      this.ligarEventos();
      this.redimensionar();
      // O observador pode ter visto o globo antes de a cena existir.
      if (movimentoReduzido.matches || this.razao >= 0.2) this.comecarEntrada();
    }

    montarRotulos(destinos) {
      const THREE = this.THREE;
      this.rotulos = [];
      const novo = (classe, lat, lon, html, item) => {
        const e = criar('div', 'globo-rotulo ' + classe, this.marcas);
        e.innerHTML = html;
        this.rotulos.push({ el: e, v: new THREE.Vector3().fromArray(vetor(lat, lon, 1.01)), item: item || null });
      };
      const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      if (this.base) {
        novo('globo-rotulo--base', this.base.lat, this.base.lon, '<span class="globo-rotulo-tag">' + esc(TEXTO.base) + '</span>' + esc(this.base.nome));
      }
      destinos.forEach((item) => novo('globo-rotulo--pais', item.pais.centro.lat, item.pais.centro.lon, esc(item.nome), item));
    }

    lerCores() {
      const css = getComputedStyle(this.el);
      const ler = (n) => css.getPropertyValue(n).trim();
      const cor = (uni, n) => {
        const v = ler(n);
        if (v) this.u[uni].value.set(v);
      };
      cor('uCorPonto', '--globo-ponto');
      cor('uCorLinha', '--globo-linha');
      cor('uCorDestaque', '--globo-destaque');
      cor('uCorHover', '--globo-hover');
      cor('uCorpo', '--globo-corpo');
      cor('uCorpoBorda', '--globo-corpo-borda');
      cor('uCorBrilho', '--globo-brilho');
      cor('uCorArco', '--globo-arco');
      const num = (n, padrao) => {
        const v = parseFloat(ler(n));
        return isNaN(v) ? padrao : v;
      };
      this.u.uAlfaPonto.value = num('--globo-ponto-opacidade', 0.6);
      this.u.uAlfaLinha.value = num('--globo-linha-opacidade', 0.3);
      this.u.uAlfaArco.value = num('--globo-arco-opacidade', 0.3);
      this.forcaBrilho = num('--globo-brilho-forca', 0.5);
      if (this.uGrade) this.uGrade.value = num('--globo-grade-opacidade', 0.06);
      this.sujo = true;
    }

    prepararEstado() {
      const b = this.base || { lat: 0, lon: 0 };
      // Vista inicial: a base um pouco abaixo e à direita do centro.
      this.inicial = { lat: limitar(b.lat + 10, -LAT_MAX, LAT_MAX), lon: b.lon - 12, zoom: 1 };
      this.lat = this.inicial.lat;
      this.lon = this.inicial.lon;
      this.zoom = this.zoomAlvo = 1;
      this.vLat = this.vLon = 0;
      this.ultimaInteracao = -Infinity;
      this.giro = 0;
      this.voo = null;
      this.ponteiros = new Map();
      this.arrasto = null;
      this.pinca = null;
      this.teclas = new Set();
      this.hover = -1;
      this.hoverForca = 0;
      this.mouse = null;
      this.precisaEscolher = false;
      this.incl = { x: 0, y: 0, ax: 0, ay: 0 };
      this.entrada = movimentoReduzido.matches ? 1 : 0;
      this.inicioEntrada = null;
      this.tempo = 0;
      this.ultimo = 0;
      this.calmo = false;
      this.proximo = (t) => this.quadro(t);
      this.quadros = [];
      this.sujo = true;
    }

    comecarEntrada() {
      if (!this.mundo || this.inicioEntrada !== null) return;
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
        this.ativo = false;
        this.definirHover(-1);
        this.sujo = true;
      });
      p.addEventListener('wheel', (e) => this.aoRolar(e), { passive: false });
      p.addEventListener('keydown', (e) => this.aoTeclar(e, true));
      p.addEventListener('keyup', (e) => this.aoTeclar(e, false));
      p.addEventListener('focus', () => (this.ativo = true));
      p.addEventListener('blur', () => {
        this.ativo = false;
        this.teclas.clear();
      });
      this.el.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !this.cartao.hidden) this.fecharCartao(true);
      });

      new ResizeObserver(() => this.redimensionar()).observe(this.cena);
      new MutationObserver(() => this.lerCores()).observe(this.el, { attributes: true, attributeFilter: ['data-tema', 'class', 'style'] });
      const aoMudarMovimento = () => {
        this.u.uMovimento.value = movimentoReduzido.matches ? 0 : 1;
        if (movimentoReduzido.matches) this.entrada = 1;
        this.sujo = true;
      };
      movimentoReduzido.addEventListener ? movimentoReduzido.addEventListener('change', aoMudarMovimento) : movimentoReduzido.addListener(aoMudarMovimento);
      const aoMudarPonteiro = () => (this.dica.textContent = mouseFino.matches ? TEXTO.dicaMouse : TEXTO.dicaToque);
      mouseFino.addEventListener ? mouseFino.addEventListener('change', aoMudarPonteiro) : mouseFino.addListener(aoMudarPonteiro);
    }

    local(e) {
      const r = this.cena.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    interagiu() {
      this.ultimaInteracao = performance.now();
      this.giro = 0;
      this.sujo = true;
    }

    aoApertar(e) {
      if (e.button !== undefined && e.button > 0) return;
      const pt = this.local(e);
      this.ponteiros.set(e.pointerId, pt);
      this.ativo = true;
      this.interagiu();
      try {
        this.palco.setPointerCapture(e.pointerId);
      } catch (x) {}
      if (this.ponteiros.size === 1) {
        this.arrasto = { x: pt.x, y: pt.y, x0: pt.x, y0: pt.y, t0: performance.now(), t: performance.now(), moveu: false, tipo: e.pointerType };
        this.vLat = this.vLon = 0;
        this.voo = null;
      } else if (this.ponteiros.size === 2) {
        const [a, b] = [...this.ponteiros.values()];
        this.pinca = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, z0: this.zoomAlvo };
        this.arrasto = null;
      }
    }

    aoMover(e) {
      const pt = this.local(e);
      if (e.pointerType === 'mouse') {
        this.mouse = pt;
        this.precisaEscolher = true;
      }
      if (!this.ponteiros.has(e.pointerId)) return;
      this.ponteiros.set(e.pointerId, pt);
      this.interagiu();
      if (this.pinca && this.ponteiros.size >= 2) {
        const [a, b] = [...this.ponteiros.values()];
        this.zoomAlvo = limitar((this.pinca.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinca.d0, ZOOM_MIN, ZOOM_MAX);
        return;
      }
      const ar = this.arrasto;
      if (!ar) return;
      const dx = pt.x - ar.x, dy = pt.y - ar.y;
      if (!ar.moveu && Math.hypot(pt.x - ar.x0, pt.y - ar.y0) > 6) {
        ar.moveu = true;
        this.fecharCartao(false);
        this.palco.classList.add('globo-palco--arrastando');
      }
      // Graus por pixel: o ponto sob o dedo acompanha o dedo.
      const k = 57.3 / Math.max(80, this.raioPx || 200);
      const agora = performance.now();
      const dt = Math.max(1, agora - ar.t) / 1000;
      const dLon = -dx * k, dLat = dy * k;
      this.lon += dLon;
      this.lat = limitar(this.lat + dLat, -LAT_MAX, LAT_MAX);
      this.vLon = this.vLon * 0.5 + (dLon / dt) * 0.5;
      this.vLat = this.vLat * 0.5 + (dLat / dt) * 0.5;
      ar.x = pt.x;
      ar.y = pt.y;
      ar.t = agora;
    }

    aoSoltar(e, cancelado) {
      if (!this.ponteiros.has(e.pointerId)) return;
      this.ponteiros.delete(e.pointerId);
      const ar = this.arrasto;
      this.palco.classList.remove('globo-palco--arrastando');
      if (this.ponteiros.size < 2) this.pinca = null;
      if (ar && this.ponteiros.size === 0) {
        // Parado antes de soltar: sem inércia.
        if (performance.now() - ar.t > 90) this.vLat = this.vLon = 0;
        if (!cancelado && !ar.moveu && performance.now() - ar.t0 < 600) this.clicar(this.local(e), ar.tipo);
        this.arrasto = null;
      }
      if (cancelado) this.vLat = this.vLon = 0;
      this.interagiu();
    }

    aoRolar(e) {
      const pincaDoTrackpad = e.ctrlKey;
      if (!this.ativo && !pincaDoTrackpad) {
        this.mostrarAviso(TEXTO.avisoRoda);
        return;
      }
      const fator = Math.exp(-e.deltaY * (pincaDoTrackpad ? 0.01 : 0.0015));
      const novo = limitar(this.zoomAlvo * fator, ZOOM_MIN, ZOOM_MAX);
      // No limite, a roda volta a rolar a página.
      if (Math.abs(novo - this.zoomAlvo) < 1e-4 && !pincaDoTrackpad) return;
      e.preventDefault();
      this.zoomAlvo = novo;
      this.interagiu();
    }

    aoTeclar(e, apertou) {
      const setas = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1 };
      if (setas[e.key]) {
        e.preventDefault();
        if (apertou) this.teclas.add(e.key);
        else this.teclas.delete(e.key);
        this.voo = null;
        this.interagiu();
        return;
      }
      if (!apertou) return;
      if (e.key === '+' || e.key === '=') this.mudarZoom(1.3);
      else if (e.key === '-' || e.key === '_') this.mudarZoom(1 / 1.3);
      else if (e.key === 'Home' || e.key === '0') this.vistaInicial();
      else return;
      e.preventDefault();
    }

    mudarZoom(f) {
      this.zoomAlvo = limitar(this.zoomAlvo * f, ZOOM_MIN, ZOOM_MAX);
      if (movimentoReduzido.matches) this.zoom = this.zoomAlvo;
      this.interagiu();
    }

    vistaInicial() {
      this.fecharCartao(false);
      this.voar(this.inicial.lat, this.inicial.lon, 1);
    }

    mostrarAviso(texto) {
      const agora = performance.now();
      if (this.avisoAte && agora < this.avisoAte) return;
      this.aviso.textContent = texto;
      this.aviso.classList.add('globo-aviso--visivel');
      this.avisoAte = agora + 2600;
      clearTimeout(this.avisoTimer);
      this.avisoTimer = setTimeout(() => this.aviso.classList.remove('globo-aviso--visivel'), 2200);
    }

    // ---------- escolha de país ----------

    paisNoPonto(pt) {
      if (!this.mundo) return -1;
      const ndc = new this.THREE.Vector2((pt.x / this.largura) * 2 - 1, -(pt.y / this.altura) * 2 + 1);
      this.raycaster.setFromCamera(ndc, this.camera);
      // Interseção com a esfera feita na conta, sem percorrer os triângulos.
      const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction;
      const r = this.mundo.scale.x;
      const b = o.dot(d), c = o.lengthSq() - r * r, disc = b * b - c;
      if (disc < 0) return -1;
      const p = this.mundo.worldToLocal(o.clone().addScaledVector(d, -b - Math.sqrt(disc)));
      const ll = latLonDe(p.x, p.y, p.z);
      return paisEm(this.paises, ll.lat, ll.lon);
    }

    itemDaLista(indicePais) {
      return this.lista.findIndex((i) => i.pais && i.pais.indice === indicePais);
    }

    definirHover(k) {
      if (k === this.hover) return;
      this.hover = k;
      this.hoverForca = 0;
      this.u.uHover.value = k < 0 ? -10 : k;
      this.sujo = true;
    }

    mostrarNome(k, pt) {
      const n = this.nome;
      if (k < 0 || !pt) {
        n.classList.remove('globo-nome--visivel');
        return;
      }
      const item = this.itemDaLista(k);
      n.textContent = item >= 0 ? this.lista[item].nome : this.paises[k].nome;
      n.classList.toggle('globo-nome--lista', item >= 0);
      const x = limitar(pt.x + 16, 8, this.largura - n.offsetWidth - 8);
      const y = limitar(pt.y + 18, 8, this.altura - n.offsetHeight - 8);
      n.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      n.classList.add('globo-nome--visivel');
    }

    clicar(pt, tipo) {
      const k = this.paisNoPonto(pt);
      const item = this.itemDaLista(k);
      if (item >= 0) return this.irParaDaLista(item);
      if (!this.cartao.hidden) this.fecharCartao(false);
      if (tipo !== 'mouse' && k >= 0) {
        // No toque não há passar o mouse: o toque mostra o nome por um instante.
        this.definirHover(k);
        this.mostrarNome(k, pt);
        clearTimeout(this.nomeTimer);
        this.nomeTimer = setTimeout(() => {
          this.definirHover(-1);
          this.mostrarNome(-1);
        }, 1800);
      }
    }

    irParaDaLista(i) {
      const item = this.lista[i];
      if (!item) return;
      if (!item.pais || !this.mundo) return this.abrirCartao(item);
      const p = item.pais;
      const zoom = limitar(0.62 / Math.max(Math.sin(Math.min(p.alcance, 1.4)), 0.12), 1.3, 1.9);
      this.fecharCartao(false);
      this.voar(p.centro.lat, p.centro.lon, zoom, () => this.abrirCartao(item));
    }

    voar(lat, lon, zoom, aoChegar) {
      const de = { lat: this.lat, lon: this.lon, zoom: this.zoom };
      const para = { lat: limitar(lat, -LAT_MAX, LAT_MAX), lon: de.lon + envolver(lon - de.lon), zoom };
      this.vLat = this.vLon = 0;
      this.interagiu();
      if (movimentoReduzido.matches) {
        this.lat = para.lat;
        this.lon = para.lon;
        this.zoom = this.zoomAlvo = zoom;
        this.voo = null;
        if (aoChegar) aoChegar();
        return;
      }
      const dist = Math.hypot(para.lat - de.lat, para.lon - de.lon);
      this.voo = { de, para, t0: performance.now(), dur: 900 + Math.min(900, dist * 6), aoChegar };
    }

    abrirCartao(item) {
      const ehBase = this.base && item.codigo === this.base.codigoPais;
      this.cartaoNome.textContent = item.nome;
      this.cartaoBase.textContent = ehBase ? TEXTO.baseDaAgencia(this.base.nome) : '';
      this.cartaoBase.hidden = !ehBase;
      this.cartao.hidden = false;
      // O cartão fica à direita do país, fora do desenho dele, sem sair da cena.
      const raioPais = item.pais && this.raioPx ? this.raioPx * Math.sin(Math.min(item.pais.alcance, 1.4)) : 0;
      const folga = this.largura / 2 - this.cartao.offsetWidth - 12;
      this.cartao.style.setProperty('--globo-cartao-x', Math.round(limitar(raioPais + 24, 28, Math.max(28, folga))) + 'px');
      requestAnimationFrame(() => this.cartao.classList.add('globo-cartao--aberto'));
      this.anuncio.textContent = item.nome + (ehBase ? '. ' + TEXTO.baseDaAgencia(this.base.nome) : '');
      this.botoesPais.forEach((b, i) => b.setAttribute('aria-pressed', String(this.lista[i] === item)));
      this.cartaoAberto = item;
      this.sujo = true;
    }

    fecharCartao(devolverFoco) {
      if (this.cartao.hidden) return;
      this.cartao.classList.remove('globo-cartao--aberto');
      this.cartao.hidden = true;
      this.cartaoAberto = null;
      this.botoesPais.forEach((b) => b.removeAttribute('aria-pressed'));
      if (devolverFoco && this.cartao.contains(document.activeElement)) this.palco.focus();
      this.interagiu();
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
      this.camera.updateProjectionMatrix();
      this.u.uEscala.value = (h * this.pixelRatio) / 2 / Math.tan((FOV / 2) * GRAU);
      this.sujo = true;
    }

    ajustarLaco() {
      const rodar = this.pronto && this.visivel && !document.hidden;
      if (rodar && !this.raf) {
        this.ultimo = performance.now();
        this.raf = requestAnimationFrame(this.proximo);
      } else if (!rodar && this.raf) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }

    quadro(agora) {
      this.raf = requestAnimationFrame(this.proximo);
      // Só o pulso dos arcos e o giro sozinho: 30 quadros por segundo bastam e poupam a placa de vídeo.
      if (this.calmo && !this.sujo && !this.precisaEscolher && !this.voo && !this.arrasto && agora - this.ultimo < 30) return;
      const dt = Math.min(0.05, Math.max(0, (agora - this.ultimo) / 1000));
      this.ultimo = agora;
      if (!this.largura) return;
      const mov = !movimentoReduzido.matches;
      let mudou = this.sujo, anima = false;
      this.sujo = false;

      // Entrada
      if (this.inicioEntrada !== null && this.entrada < 1) {
        this.entrada = mov ? Math.min(1, (agora - this.inicioEntrada) / DURACAO_ENTRADA) : 1;
        if (this.entrada >= 1) this.el.classList.add('globo--pronto');
        mudou = true;
      } else if (this.entrada >= 1 && !this.el.classList.contains('globo--pronto')) {
        this.el.classList.add('globo--pronto');
      }

      // Voo até um país
      if (this.voo) {
        const v = this.voo;
        const t = Math.min(1, (agora - v.t0) / v.dur);
        const e = entraSai(t);
        this.lat = v.de.lat + (v.para.lat - v.de.lat) * e;
        this.lon = v.de.lon + (v.para.lon - v.de.lon) * e;
        this.zoom = this.zoomAlvo = v.de.zoom + (v.para.zoom - v.de.zoom) * e;
        this.ultimaInteracao = agora;
        mudou = true;
        if (t >= 1) {
          this.voo = null;
          if (v.aoChegar) v.aoChegar();
        }
      } else if (!this.arrasto) {
        // Setas do teclado
        if (this.teclas.size) {
          const vel = 70 / this.zoom;
          this.vLon = (this.teclas.has('ArrowRight') ? vel : 0) - (this.teclas.has('ArrowLeft') ? vel : 0);
          this.vLat = (this.teclas.has('ArrowUp') ? vel : 0) - (this.teclas.has('ArrowDown') ? vel : 0);
          this.ultimaInteracao = agora;
        }
        // Inércia
        if (Math.abs(this.vLon) > 0.01 || Math.abs(this.vLat) > 0.01) {
          this.lon += this.vLon * dt;
          this.lat = limitar(this.lat + this.vLat * dt, -LAT_MAX, LAT_MAX);
          if (!this.teclas.size) {
            const amortece = Math.exp(-dt * (mov ? 2.6 : 12));
            this.vLon *= amortece;
            this.vLat *= amortece;
          }
          mudou = true;
        } else {
          this.vLon = this.vLat = 0;
        }
        // Giro sozinho, que acelera devagar ao voltar
        if (mov && !this.cartaoAberto && this.entrada >= 1 && agora - this.ultimaInteracao > ESPERA_GIRO && this.hover < 0) {
          this.giro = Math.min(1, this.giro + dt * 0.5);
          this.lon -= GIRO * this.giro * dt;
          anima = true;
        }
      }

      // Zoom suave
      if (Math.abs(this.zoomAlvo - this.zoom) > 1e-4) {
        this.zoom += (this.zoomAlvo - this.zoom) * (mov ? 1 - Math.exp(-dt * 9) : 1);
        mudou = true;
      }

      // Inclinação pelo mouse
      if (mov) {
        const alvoX = this.mouse && !this.arrasto ? (this.mouse.y / this.altura - 0.5) * 0.12 : 0;
        const alvoY = this.mouse && !this.arrasto ? (this.mouse.x / this.largura - 0.5) * 0.16 : 0;
        const f = 1 - Math.exp(-dt * 4);
        this.incl.x += (alvoX - this.incl.x) * f;
        this.incl.y += (alvoY - this.incl.y) * f;
        if (Math.abs(alvoX - this.incl.x) > 1e-4 || Math.abs(alvoY - this.incl.y) > 1e-4) mudou = true;
      } else {
        this.incl.x = this.incl.y = 0;
      }

      // Passar o mouse (também quando o globo gira sob o mouse parado)
      if (this.mouse && (this.precisaEscolher || mudou || anima) && !this.arrasto && !this.voo) {
        this.precisaEscolher = false;
        const k = this.paisNoPonto(this.mouse);
        this.definirHover(k);
        this.mostrarNome(k, this.mouse);
        this.palco.classList.toggle('globo-palco--clicavel', this.itemDaLista(k) >= 0);
      }
      if (this.hover >= 0 && this.hoverForca < 1) {
        this.hoverForca = mov ? Math.min(1, this.hoverForca + dt * 7) : 1;
        mudou = true;
      }

      if (mov) {
        this.tempo += dt;
        anima = true; // pulso e luz dos arcos
      }

      if (mudou || anima) this.desenhar();
      this.calmo = !mudou;
      this.medir(dt);
    }

    desenhar() {
      const u = this.u;
      const ent = this.entrada;
      const surge = sai(ent);
      const lonEntrada = (1 - surge) * 70;
      this.mundo.rotation.set(this.lat * GRAU, -(this.lon + lonEntrada) * GRAU, 0);
      const escala = 0.9 + 0.1 * surge;
      this.mundo.scale.setScalar(escala);
      this.inclina.rotation.set(this.incl.x, this.incl.y, 0);

      // Distância da câmera para o globo ocupar OCUPA do menor lado, vezes o zoom.
      const meia = Math.tan((FOV / 2) * GRAU) * Math.min(1, this.camera.aspect);
      const D = 1 / Math.sin(Math.atan(OCUPA * this.zoom * meia));
      this.camera.position.set(0, 0, D);
      this.camera.lookAt(0, 0, 0);
      this.raioPx = (this.altura / 2) * (Math.tan(Math.asin(1 / D)) / Math.tan((FOV / 2) * GRAU)) * escala;

      u.uIntro.value = ent;
      u.uTempo.value = this.tempo;
      u.uHoverForca.value = this.hoverForca;
      u.uAlfaCorpo.value = suave(0, 0.3, ent);
      u.uForca.value = this.forcaBrilho * suave(0.15, 0.7, ent);
      u.uRaio.value = (D / Math.sqrt(D * D - 1)) * escala;
      u.uDesenho.value = suave(0.55, 1, ent) * 1.001;
      u.uSurgeBase.value = suave(0, 0.18, ent);

      this.renderer.render(this.cena3d, this.camera);
      this.posicionarRotulos();
    }

    posicionarRotulos() {
      const THREE = this.THREE;
      const v = this.vTemp || (this.vTemp = new THREE.Vector3());
      const olhar = this.vOlhar || (this.vOlhar = new THREE.Vector3());
      const visivelRotulo = this.entrada >= 1;
      this.rotulos.forEach((r) => {
        v.copy(r.v).applyMatrix4(this.mundo.matrixWorld);
        olhar.copy(this.camera.position).sub(v).normalize();
        const frente = olhar.dot(v) / v.length();
        v.project(this.camera);
        const x = (v.x * 0.5 + 0.5) * this.largura;
        const y = (-v.y * 0.5 + 0.5) * this.altura;
        const mostra = visivelRotulo && frente > 0.25 && (!r.item || r.item !== this.cartaoAberto);
        // Só escreve o que mudou: rótulo escondido atrás do globo não pede estilo novo a cada quadro.
        const op = mostra ? String(Math.min(1, (frente - 0.25) * 5)) : '0';
        if (op !== r.op) r.el.style.opacity = r.op = op;
        if (op === '0') return;
        const tr = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
        if (tr !== r.tr) r.el.style.transform = r.tr = tr;
      });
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
    if (!el.__globoHGM) el.__globoHGM = new Globo(el);
    return el.__globoHGM;
  }

  function montarTodos() {
    document.querySelectorAll('[data-globo]').forEach(montar);
  }

  window.GloboHGM = { montar, montarTodos };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarTodos);
  else montarTodos();
})();
