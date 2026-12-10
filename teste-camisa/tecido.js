/* Teste: a camisa da vitrine vira tecido. Um só canvas WebGL, fixo na tela, desenha cada camisa visível por cima
   da imagem dela; sem WebGL, com movimento reduzido ou aberta direto do arquivo, a imagem fica parada. */
(function () {
  'use strict';

  // A intensidade vale só para o movimento sozinho; o mouse é sempre leve.
  const INTENSIDADES = {
    sutil: { balanco: 0.75, luz: 0.9 },
    media: { balanco: 1, luz: 1 },
    marcada: { balanco: 1.7, luz: 1.4 },
  };
  const QUADRO_PARADO = 1000 / 30;

  const pecas = [];
  const visiveis = new Set();
  const inicio = performance.now();
  let ativoAte = 0;   // até quando desenhar no ritmo da tela
  let pedido = 0;
  let ultimo = 0;
  let anterior = 0;
  let desligado = false;

  const dica = document.querySelector('[data-dica]');
  const toque = matchMedia('(hover: none)').matches;
  if (toque) dica.textContent = 'Toque na camisa.';

  // Luz da vitrine que segue o mouse, como no site (js/site.js).
  document.querySelectorAll('[data-luz]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
    });
  });

  const tela = document.querySelector('.tecido-tela');
  function parada(motivo) {
    tela.remove();
    if (motivo) dica.textContent = motivo;
  }

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return parada('Movimento reduzido ligado: a camisa fica parada.');
  const atributos = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' };
  const contexto = window.THREE && (tela.getContext('webgl2', atributos) || tela.getContext('webgl', atributos));
  if (!contexto) return parada('Este navegador não desenha 3D: a camisa fica parada.');

  const render = new THREE.WebGLRenderer({ canvas: tela, context: contexto });
  render.setPixelRatio(Math.min(window.devicePixelRatio || 1, toque ? 1.5 : 2));
  render.autoClear = false;
  render.setClearColor(0x000000, 0);
  const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
  const geometria = new THREE.PlaneGeometry(1, 1, 96, 96);

  // Uniformes de todas as camisas: a troca de intensidade vale para todas na hora.
  const comuns = { uTempo: { value: 0 }, uBalanco: { value: 1 }, uLuz: { value: 1 } };
  function escolher(nome) {
    const i = INTENSIDADES[nome] || INTENSIDADES.marcada;
    comuns.uBalanco.value = i.balanco;
    comuns.uLuz.value = i.luz;
    acordar();
  }
  document.querySelectorAll('input[name="intensidade"]').forEach((r) => r.addEventListener('change', () => escolher(r.value)));
  escolher((document.querySelector('input[name="intensidade"]:checked') || {}).value);

  const VERTICE = `
    uniform float uTempo, uBalanco, uFase, uAspecto, uRajada, uVento;
    uniform vec2 uDedo;
    varying vec2 vUv;
    varying vec2 vInclina;
    varying float vAltura;

    // Altura do pano para fora da tela, em fração da largura. uv.y vale 1 no topo (ombros).
    float altura(vec2 p) {
      float t = uTempo + uFase;
      // Pendurado pelos ombros: embaixo balança mais.
      float solto = 0.2 + 0.8 * (1.0 - p.y);
      // Dobras quase verticais, largas, que andam devagar de lado: brisa, não onda do mar.
      float h = sin(p.x * 6.5 + p.y * 1.8 + t * 1.1) * 0.6
              + sin(p.x * 10.5 - p.y * 2.6 - t * 0.7 + 1.7) * 0.3
              + sin(p.y * 4.5 + t * 0.75 + 0.4) * 0.2;
      h *= solto * 0.0105 * uBalanco;

      // O mouse é uma brisa: dobras quase verticais que correm para o lado em que ele anda, só perto dele.
      // Dobra reta e não anel: anel em volta do mouse deixava círculos no rastro.
      vec2 q = vec2(p.x * uAspecto, p.y);
      vec2 d0 = q - vec2(uDedo.x * uAspecto, uDedo.y);
      float perto = exp(-d0.x * d0.x / 0.08 - d0.y * d0.y / 0.05);
      float dobra = sin(q.x * 17.0 + q.y * 2.5 + sin(q.y * 6.0) * 0.6 - uVento) * 0.7
                  + sin(q.x * 29.0 - q.y * 3.0 - uVento * 1.6 + 1.3) * 0.3;
      h += uRajada * 0.007 * perto * (0.4 + 0.6 * (1.0 - p.y)) * dobra;
      return h;
    }

    void main() {
      vUv = uv;
      float e = 0.004;
      float h = altura(uv);
      vec2 inclina = vec2(altura(uv + vec2(e, 0.0)) - h, altura(uv + vec2(0.0, e)) - h) / e;
      vec3 p = position;
      // O pano puxa o desenho para onde afunda, e o pé da camisa vai de leve de um lado para o outro.
      p.xy -= inclina * 0.1;
      p.x += sin((uTempo + uFase) * 0.6) * 0.011 * uBalanco * (1.0 - uv.y) * (1.0 - uv.y);
      vInclina = inclina;
      vAltura = h;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }
  `;

  const FRAGMENTO = `
    uniform sampler2D uMapa;
    uniform float uLuz;
    varying vec2 vUv;
    varying vec2 vInclina;
    varying float vAltura;

    void main() {
      vec4 c = texture2D(uMapa, vUv);
      if (c.a < 0.003) discard;
      // Luz de cima e da esquerda: a face virada para ela clareia, a outra escurece, e o fundo da dobra fica em sombra.
      float luz = dot(vInclina, vec2(0.45, -0.75)) * 3.0 - max(-vAltura, 0.0) * 9.0;
      c.rgb *= 1.0 + clamp(luz * uLuz, -0.45, 0.4);
      gl_FragColor = c;
    }
  `;


  document.querySelectorAll('[data-tecido]').forEach((el, i) => {
    const img = el.querySelector('img');
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTICE,
      fragmentShader: FRAGMENTO,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
      uniforms: Object.assign({
        uMapa: { value: null },
        uFase: { value: i * 2.3 },
        uAspecto: { value: 1 },
        uDedo: { value: new THREE.Vector2(0.5, 0.5) },
        uRajada: { value: 0 },
        uVento: { value: 0 },
      }, comuns),
    });
    const cena = new THREE.Scene();
    cena.add(new THREE.Mesh(geometria, material));
    // rajada: força da brisa (0 a 1); sentido: para que lado ela corre; vento: o quanto as dobras já andaram.
    const peca = { el, img, material, cena, pronta: false, dedo: null, quando: 0, dentro: false, rajada: 0, alvoRajada: 0, sentido: 1, sentidoAgora: 1, vento: 0 };
    pecas.push(peca);

    function ponto(e) {
      const r = img.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width, y: 1 - (e.clientY - r.top) / r.height };
    }
    function tocar(p) {
      // Brisa que nasce agora começa onde o mouse está, e não onde ele esteve.
      if (peca.rajada < 0.02) material.uniforms.uDedo.value.set(p.x, p.y);
      peca.dedo = p;
      peca.dentro = true;
      acordar(600);
    }
    function seguir(e) {
      if (e.pointerType !== 'mouse') return;
      const p = ponto(e), agora = performance.now();
      const u = peca.dedo, dt = (agora - peca.quando) / 1000;
      // Quanto mais rápido o mouse passa, mais forte a brisa; parado em cima, ela fica fraca, mas não some.
      if (u && dt > 0 && dt < 0.2) {
        const vx = (p.x - u.x) / dt;
        const v = Math.hypot(vx, (p.y - u.y) / dt);
        peca.alvoRajada = Math.max(peca.alvoRajada, Math.min(1, 0.3 + v / 3));
        if (Math.abs(vx) > 0.05) peca.sentido = Math.sign(vx);
      }
      peca.quando = agora;
      tocar(p);
    }
    el.addEventListener('pointerenter', seguir);
    el.addEventListener('pointermove', seguir);
    el.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      peca.dentro = false;
      acordar(600);
    });
    // No toque, sem impedir a rolagem: uma rajada curta no ponto tocado.
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      peca.alvoRajada = 0.9;
      tocar(ponto(e));
      setTimeout(() => { peca.dentro = false; }, 400);
    });
  });

  // Textura do tamanho que a tela pede, e não dos 2000 px do arquivo: com 28 camisas, a memória conta.
  function preparar(peca) {
    if (peca.pronta || peca.preparando) return;
    peca.preparando = true;
    const img = peca.img;
    (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => {
      peca.preparando = false;
      if (!img.naturalWidth || !visiveis.has(peca)) return;
      const largura = img.getBoundingClientRect().width * render.getPixelRatio();
      const lado = Math.min(img.naturalWidth, 2048, Math.max(512, Math.pow(2, Math.ceil(Math.log2(largura * 1.25)))));
      const quadro = document.createElement('canvas');
      quadro.width = lado;
      quadro.height = Math.round(lado * img.naturalHeight / img.naturalWidth);
      const ctx = quadro.getContext('2d');
      ctx.drawImage(img, 0, 0, quadro.width, quadro.height);
      try {
        ctx.getImageData(0, 0, 1, 1);
      } catch (erro) {
        // Por file:// o navegador não deixa a imagem entrar no WebGL.
        return desligar('Aberta direto do arquivo, a camisa fica parada. Abra pelo endereço do site.');
      }
      const textura = new THREE.CanvasTexture(quadro);
      textura.premultiplyAlpha = true;
      textura.anisotropy = Math.min(4, render.capabilities.getMaxAnisotropy());
      peca.material.uniforms.uMapa.value = textura;
      peca.material.uniforms.uAspecto.value = quadro.width / quadro.height;
      peca.pronta = true;
      acordar();
    });
  }

  function soltar(peca) {
    peca.el.classList.remove('tecido');
    const textura = peca.material.uniforms.uMapa.value;
    if (textura) textura.dispose();
    peca.material.uniforms.uMapa.value = null;
    peca.pronta = false;
  }

  function desligar(motivo) {
    desligado = true;
    observador.disconnect();
    visiveis.clear();
    pecas.forEach(soltar);
    render.dispose();
    parada(motivo);
  }

  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((en) => {
      const peca = pecas.find((p) => p.el === en.target);
      if (en.isIntersecting) {
        visiveis.add(peca);
        preparar(peca);
      } else {
        visiveis.delete(peca);
        soltar(peca);
      }
    });
    acordar();
  }, { rootMargin: '25% 0px' });
  pecas.forEach((p) => observador.observe(p.el));

  addEventListener('scroll', () => acordar(200), { passive: true });
  document.addEventListener('visibilitychange', () => acordar());

  function acordar(ms) {
    if (ms) ativoAte = Math.max(ativoAte, performance.now() + ms);
    if (!pedido && !desligado && !document.hidden && visiveis.size) pedido = requestAnimationFrame(laco);
  }

  function laco(agora) {
    pedido = 0;
    if (desligado || document.hidden || !visiveis.size) return;
    pedido = requestAnimationFrame(laco);
    // Parado, 30 quadros por segundo; com mouse, toque ou rolagem, no ritmo da tela.
    if (agora >= ativoAte && agora - ultimo < QUADRO_PARADO - 4) return;
    desenhar(agora);
  }

  function desenhar(agora) {
    const dt = Math.min(0.1, (agora - (anterior || agora)) / 1000);
    anterior = agora;
    ultimo = agora;
    comuns.uTempo.value = (agora - inicio) / 1000;

    const w = tela.clientWidth, h = tela.clientHeight;
    const tamanho = render.getSize(new THREE.Vector2());
    if (tamanho.x !== w || tamanho.y !== h) render.setSize(w, h, false);
    render.setScissorTest(false);
    render.clear();
    render.setScissorTest(true);

    const base = tela.getBoundingClientRect();
    // A brisa sobe rápido e assenta devagar; a área dela segue o mouse um pouco atrás.
    const segue = 1 - Math.exp(-dt * 4);
    const sobe = 1 - Math.exp(-dt * 6);
    const assenta = 1 - Math.exp(-dt * 1.5);
    const vira = 1 - Math.exp(-dt * 3);
    visiveis.forEach((peca) => {
      if (!peca.pronta) return;
      const calma = peca.dentro ? 0.3 : 0;
      peca.alvoRajada += (calma - peca.alvoRajada) * assenta;
      peca.rajada += (peca.alvoRajada - peca.rajada) * sobe;
      peca.sentidoAgora += (peca.sentido - peca.sentidoAgora) * vira;
      peca.vento += dt * peca.sentidoAgora * (2.5 + 4 * peca.rajada);
      const u = peca.material.uniforms;
      if (peca.dedo) u.uDedo.value.lerp(peca.dedo, segue);
      u.uRajada.value = peca.rajada;
      u.uVento.value = peca.vento;
      // Mouse parado em cima, a brisa fraca anda devagar: 30 quadros bastam.
      if (Math.abs(peca.rajada - calma) > 0.01 || (peca.dedo && u.uDedo.value.distanceTo(peca.dedo) > 0.002)) ativoAte = Math.max(ativoAte, agora + 100);

      const r = peca.img.getBoundingClientRect();
      const x = r.left - base.left, y = base.bottom - r.bottom;
      render.setViewport(x, y, r.width, r.height);
      render.setScissor(x, y, r.width, r.height);
      render.render(peca.cena, camera);
      if (!peca.el.classList.contains('tecido')) peca.el.classList.add('tecido');
    });
  }
})();
