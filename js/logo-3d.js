/* Agência HGM: logo em 3D na abertura do início. Uma peça com espessura, que gira de leve com o mouse e balança devagar;
   arrastada, gira como a câmera da Fotografia (camera/camera.js) e, solta, volta devagar ao descanso.
   Com WebGL e sem movimento reduzido; senão fica a imagem. No celular gira com o dedo de lado: o arrasto vertical
   continua rolando a página (touch-action: pan-y no CSS). O Three.js (o do globo) e o contorno
   (dados/logo-3d.js, de ferramentas/gerar-logo-3d.mjs) só baixam depois do load, e o 3D entra no lugar da imagem. */
(function () {
  'use strict';

  const caixa = document.querySelector('.abertura-logo');
  const img = caixa && caixa.querySelector('img');
  const reduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const fino = matchMedia('(pointer: fine)').matches;
  if (!img || reduzido.matches || !temWebgl()) return;

  const PASTA = (function () {
    const src = document.currentScript && document.currentScript.src;
    return src ? src.slice(0, src.lastIndexOf('/') + 1) : '';
  })();

  const GRAU = Math.PI / 180;
  const FOV = 20;
  const LARGURA = 3.2; // largura do logo na cena
  const PROF = 0.3; // espessura
  const CHANFRO = 0.014; // borda chanfrada, que pega a luz
  const SOBRA = 0.16; // o desenho passa da imagem em cada lado, em fração da largura, para o giro não cortar
  const GIRO_Y = 13 * GRAU, GIRO_X = 8 * GRAU; // até onde gira, com o mouse na borda da abertura
  const BASE_Y = -7 * GRAU, BASE_X = 4 * GRAU; // pose sem mouse: de lado o bastante para mostrar a espessura
  const SENS = 0.0085; // radianos por pixel arrastado, como na câmera
  const ARRASTO_X = 0.6; // até onde o arrasto inclina para cima e para baixo

  function temWebgl() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch (e) {
      return false;
    }
  }

  // Trabalho em fatias: tarefa de mais de 50 ms trava o toque no celular. A montagem da cena devolve a vez ao navegador
  // a cada ~8 ms (await fatiar()). O mesmo bloco está em capa-3d/nucleo.js, camera/camera.js e globo/globo.js.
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

  // Se o globo já está baixando o Three, espera por ele em vez de baixar de novo.
  function carregar(caminho, global) {
    if (window[global]) return Promise.resolve();
    return new Promise((ok, falha) => {
      let s = document.querySelector('script[src$="' + caminho.replace(/^(\.\.\/)+/, '') + '"]');
      if (!s) {
        s = document.createElement('script');
        s.src = PASTA + caminho;
        document.head.appendChild(s);
      }
      s.addEventListener('load', () => (window[global] ? ok() : falha()));
      s.addEventListener('error', falha);
    });
  }

  async function montar() {
    const THREE = window.THREE;
    const dados = window.HGM_LOGO_3D;
    const canvas = document.createElement('canvas');
    canvas.className = 'logo-3d';
    canvas.setAttribute('aria-hidden', 'true');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (e) {
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputEncoding = THREE.sRGBEncoding;

    const cena = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
    const chave = new THREE.DirectionalLight(0xffffff, 0.9);
    chave.position.set(-2, 3, 5);
    const lado = new THREE.DirectionalLight(0xffffff, 0.5);
    lado.position.set(4, 0.5, 1);
    const cima = new THREE.DirectionalLight(0xffffff, 0.5);
    cima.position.set(0, 5, -1);
    cena.add(chave, lado, cima, new THREE.AmbientLight(0xffffff, 0.35));

    // Coordenadas da imagem (y para baixo) para a cena, com o logo centrado.
    const k = LARGURA / dados.largura;
    const ALTURA = dados.altura * k;
    const ponto = (v, i) => new THREE.Vector2(v[i] * k - LARGURA / 2, ALTURA / 2 - v[i + 1] * k);
    const pontos = (v) => { const p = []; for (let i = 0; i < v.length; i += 2) p.push(ponto(v, i)); return p; };
    const formas = dados.formas.map((f) => {
      const forma = new THREE.Shape(pontos(f.contorno));
      f.buracos.forEach((b) => forma.holes.push(new THREE.Path(pontos(b))));
      return forma;
    });
    const FRENTE = PROF / 2 + CHANFRO;
    const face = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.55, metalness: 0 });
    const parede = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.4, metalness: 0.15 });
    const logo = new THREE.Group();
    cena.add(logo);
    // Uma peça por vez, para cada extrusão caber numa fatia.
    for (const forma of formas) {
      await fatiar();
      // O chanfro entra para dentro do contorno: de frente, o logo tem o tamanho exato da imagem.
      const geo = new THREE.ExtrudeGeometry(forma, {
        depth: PROF, curveSegments: 1,
        bevelEnabled: true, bevelThickness: CHANFRO, bevelSize: CHANFRO, bevelOffset: -CHANFRO, bevelSegments: 2,
      });
      geo.translate(0, 0, -PROF / 2);
      logo.add(new THREE.Mesh(geo, [face, parede]));
    }
    await compilar(renderer, cena, camera);

    let L = 0;
    function medir() {
      L = img.offsetWidth;
      const A = img.offsetHeight, m = L * SOBRA;
      if (!L || !A) return;
      const lc = L + 2 * m, ac = A + 2 * m;
      Object.assign(canvas.style, { left: img.offsetLeft - m + 'px', top: img.offsetTop - m + 'px', width: lc + 'px', height: ac + 'px' });
      renderer.setPixelRatio(Math.min(fino ? 2 : 1.5, devicePixelRatio || 1));
      renderer.setSize(lc, ac, false);
      camera.aspect = lc / ac;
      // A câmera fica à distância em que a frente do logo, parada de frente, cobre a imagem pixel a pixel.
      camera.position.set(0, 0, FRENTE + ((ac / 2) * (LARGURA / L)) / Math.tan((FOV / 2) * GRAU));
      camera.updateProjectionMatrix();
    }

    const secao = caixa.closest('.abertura') || document.body;
    let alvoY = BASE_Y, alvoX = BASE_X, giroY = alvoY, giroX = alvoX;
    let tempo = 0, antes = 0, raf = 0, visivel = true, ligado = true;
    // Giro do arrasto, somado ao do mouse; solto, segue com inércia e volta a zero devagar.
    let arrasto = null, puxaY = 0, puxaX = 0, vY = 0, vX = 0, calmo = false;

    function quadro(t) {
      // Só o balanço lento se mexendo: 30 quadros por segundo bastam e poupam a placa de vídeo.
      if (calmo && antes && t - antes < 30) {
        raf = ligado && visivel && !document.hidden ? requestAnimationFrame(quadro) : 0;
        return;
      }
      const dt = antes ? Math.min(0.1, (t - antes) / 1000) : 0;
      antes = t;
      tempo += dt;
      const s = 1 - Math.exp(-dt * 3);
      giroY += (alvoY - giroY) * s;
      giroX += (alvoX - giroX) * s;
      if (!arrasto) {
        puxaY += vY * dt;
        puxaX = Math.max(-ARRASTO_X, Math.min(ARRASTO_X, puxaX + vX * dt));
        const amortece = Math.exp(-dt * 2.8);
        vY *= amortece;
        vX *= amortece;
        // Volta para a frente mais próxima: depois de dar voltas, não desenrola as voltas.
        const volta = 1 - Math.exp(-dt * 1.3);
        puxaY += (Math.round(puxaY / (2 * Math.PI)) * 2 * Math.PI - puxaY) * volta;
        puxaX -= puxaX * volta;
      }
      // Balanço lento e pequeno, para o volume não sumir quando ninguém mexe.
      logo.rotation.set(giroX + puxaX + Math.sin(tempo * 0.37) * 1.5 * GRAU, giroY + puxaY + Math.sin(tempo * 0.29) * 3 * GRAU, 0);
      renderer.render(cena, camera);
      calmo = !arrasto && Math.abs(vY) + Math.abs(vX) < 0.01 && Math.abs(alvoY - giroY) + Math.abs(alvoX - giroX) < 0.002 &&
        Math.abs(puxaX) + Math.abs(puxaY - Math.round(puxaY / (2 * Math.PI)) * 2 * Math.PI) < 0.002;
      raf = ligado && visivel && !document.hidden ? requestAnimationFrame(quadro) : 0;
    }

    function retomar() {
      if (ligado && visivel && !document.hidden && !raf) {
        antes = 0;
        raf = requestAnimationFrame(quadro);
      }
    }

    function desligar() {
      ligado = false;
      cancelAnimationFrame(raf);
      raf = 0;
      caixa.classList.remove('tem-3d', 'arrastando');
    }

    caixa.addEventListener('pointerdown', (e) => {
      if (!ligado || (e.button !== undefined && e.button > 0)) return;
      // Sem isto o navegador começa a arrastar a imagem que está por baixo.
      e.preventDefault();
      arrasto = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      vY = vX = 0;
      calmo = false;
      try {
        caixa.setPointerCapture(e.pointerId);
      } catch (x) {}
      caixa.classList.add('arrastando');
    });
    caixa.addEventListener('pointermove', (e) => {
      if (!arrasto || arrasto.id !== e.pointerId) return;
      const agora = performance.now();
      const dt = Math.max(1, agora - arrasto.t) / 1000;
      const dY = (e.clientX - arrasto.x) * SENS, dX = (e.clientY - arrasto.y) * SENS;
      puxaY += dY;
      puxaX = Math.max(-ARRASTO_X, Math.min(ARRASTO_X, puxaX + dX));
      vY = vY * 0.5 + (dY / dt) * 0.5;
      vX = vX * 0.5 + (dX / dt) * 0.5;
      arrasto.x = e.clientX;
      arrasto.y = e.clientY;
      arrasto.t = agora;
    });
    const soltar = (e, cancelado) => {
      if (!arrasto || arrasto.id !== e.pointerId) return;
      // Parado antes de soltar: sem inércia.
      if (cancelado || performance.now() - arrasto.t > 90) vY = vX = 0;
      arrasto = null;
      caixa.classList.remove('arrastando');
    };
    caixa.addEventListener('pointerup', (e) => soltar(e, false));
    caixa.addEventListener('pointercancel', (e) => soltar(e, true));

    medir();
    if (!L) return;
    caixa.appendChild(canvas);
    quadro(0);
    // Um quadro desenhado antes de trocar: a imagem só some quando o 3D já está lá.
    requestAnimationFrame(() => caixa.classList.add('tem-3d'));
    retomar();

    new IntersectionObserver((e) => { visivel = e[0].isIntersecting; retomar(); }).observe(caixa);
    document.addEventListener('visibilitychange', retomar);
    new ResizeObserver(() => { medir(); if (!raf && ligado) renderer.render(cena, camera); }).observe(img);
    secao.addEventListener('pointermove', (e) => {
      const r = secao.getBoundingClientRect();
      alvoY = BASE_Y + ((e.clientX - r.left) / r.width - 0.5) * 2 * GIRO_Y;
      alvoX = BASE_X + ((e.clientY - r.top) / r.height - 0.5) * 2 * GIRO_X;
      calmo = false;
    }, { passive: true });
    secao.addEventListener('pointerleave', () => { alvoY = BASE_Y; alvoX = BASE_X; calmo = false; });
    // Placa de vídeo reiniciada ou sem memória: volta a imagem.
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); desligar(); });
  }

  function iniciar() {
    Promise.all([carregar('../globo/lib/three.min.js', 'THREE'), carregar('../dados/logo-3d.js', 'HGM_LOGO_3D')])
      .then(montar)
      .catch(() => {});
  }

  const depois = () => (window.requestIdleCallback ? requestIdleCallback(iniciar, { timeout: 2000 }) : setTimeout(iniciar, 200));
  // Montar o 3D trava o desenho da tela de carregamento (js/carregamento.js): com ela na frente, espera ela sair.
  function aposCarregamento() {
    if (!document.documentElement.classList.contains('carregando')) return depois();
    document.addEventListener('hgm:carregado', depois, { once: true });
  }
  if (document.readyState === 'complete') aposCarregamento();
  else addEventListener('load', aposCarregamento, { once: true });
})();
