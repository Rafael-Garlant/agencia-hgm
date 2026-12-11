/* Camisas das vitrines (projetos.js, modo camisas) viram tecido: balançam sozinhas e o mouse passa como uma brisa.
   Um só canvas WebGL, fixo na tela, desenha cada camisa visível por cima da imagem dela, que fica invisível.
   Sem WebGL, com movimento reduzido ou aberta direto do arquivo, a imagem fica parada. O teste está em teste-camisa/. */
(function () {
  'use strict';

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Por file:// o navegador não deixa a imagem entrar no WebGL.
  if (location.protocol === 'file:') return;
  const botoes = document.querySelectorAll('.vitrine button');
  if (!botoes.length) return;

  // Intensidade "marcada" do teste, a escolhida pela HGM.
  const BALANCO = 1.7, LUZ = 1.4;
  const QUADRO_PARADO = 1000 / 30;

  function carregarThree() {
    if (window.THREE) return Promise.resolve();
    return new Promise((ok, falha) => {
      let s = document.querySelector('script[src$="lib/three.min.js"]');
      if (!s) {
        s = document.createElement('script');
        s.src = 'globo/lib/three.min.js';
        document.head.appendChild(s);
      }
      s.addEventListener('load', () => (window.THREE ? ok() : falha()));
      s.addEventListener('error', falha);
    });
  }

  carregarThree().then(montar, () => {});

  async function montar() {
    const tela = document.createElement('canvas');
    tela.className = 'tecido-tela';
    tela.setAttribute('aria-hidden', 'true');
    const atributos = { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' };
    const contexto = tela.getContext('webgl2', atributos) || tela.getContext('webgl', atributos);
    if (!contexto) return;
    document.body.appendChild(tela);

    const pecas = [];
    const visiveis = new Set();
    const inicio = performance.now();
    let ativoAte = 0;   // até quando desenhar no ritmo da tela
    let pedido = 0;
    let ultimo = 0;
    let anterior = 0;

    const render = new THREE.WebGLRenderer({ canvas: tela, context: contexto });
    // Na resolução real da tela, até 3x: abaixo disso o celular amplia o canvas e a camisa sai macia ao lado do texto.
    render.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
    render.autoClear = false;
    render.setClearColor(0x000000, 0);
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, 1);
    const geometria = new THREE.PlaneGeometry(1, 1, 96, 96);
    const comuns = { uTempo: { value: 0 }, uBalanco: { value: BALANCO }, uLuz: { value: LUZ } };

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
      uniform float uLuz, uOpacidade;
      varying vec2 vUv;
      varying vec2 vInclina;
      varying float vAltura;

      void main() {
        vec4 c = texture2D(uMapa, vUv);
        if (c.a < 0.003) discard;
        // Luz de cima e da esquerda: a face virada para ela clareia, a outra escurece, e o fundo da dobra fica em sombra.
        float luz = dot(vInclina, vec2(0.45, -0.75)) * 3.0 - max(-vAltura, 0.0) * 9.0;
        c.rgb *= 1.0 + clamp(luz * uLuz, -0.45, 0.4);
        gl_FragColor = c * uOpacidade;
      }
    `;

    botoes.forEach((el, i) => {
      const img = el.querySelector('img');
      if (!img) return;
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
          uOpacidade: { value: 1 },
        }, comuns),
      });
      const cena = new THREE.Scene();
      cena.add(new THREE.Mesh(geometria, material));
      // rajada: força da brisa (0 a 1); sentido: para que lado ela corre; vento: o quanto as dobras já andaram.
      // revelada: a vitrine já terminou de aparecer (.revela, js/site.js); até lá o tecido acompanha a opacidade dela.
      const peca = { el, img, vitrine: el.closest('.vitrine'), material, cena, pronta: false, revelada: false, dedo: null, quando: 0, dentro: false, rajada: 0, alvoRajada: 0, sentido: 1, sentidoAgora: 1, vento: 0 };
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

    // Textura do tamanho exato em que a camisa aparece, sem mipmap: casa pixel a pixel e fica nítida; reduzida no 2D
    // em alta qualidade, a trama fina não ondula. E não do arquivo inteiro: com muitas camisas, a memória conta.
    function preparar(peca) {
      if (peca.pronta || peca.preparando) return;
      peca.preparando = true;
      const img = peca.img;
      // Com srcset, o naturalWidth da imagem da página vem corrigido pela densidade (185 em vez de 800): o arquivo
      // escolhido é lido numa imagem à parte, que dá o tamanho de verdade. Vem do cache do navegador.
      const fonte = new Image();
      fonte.src = img.currentSrc || img.src;
      fonte.decode().catch(() => {}).then(() => {
        peca.preparando = false;
        if (!fonte.naturalWidth || !visiveis.has(peca)) return;
        const largura = img.getBoundingClientRect().width * render.getPixelRatio();
        const lado = Math.min(fonte.naturalWidth, 2048, Math.ceil(largura));
        const quadro = document.createElement('canvas');
        quadro.width = lado;
        quadro.height = Math.round(lado * fonte.naturalHeight / fonte.naturalWidth);
        const ctx = quadro.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(fonte, 0, 0, quadro.width, quadro.height);
        const textura = new THREE.CanvasTexture(quadro);
        textura.premultiplyAlpha = true;
        textura.generateMipmaps = false;
        textura.minFilter = THREE.LinearFilter;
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

    // O shader compila em paralelo na placa, sem parar a tela (capa-3d/nucleo.js); sem o núcleo, compila no primeiro desenho.
    if (!pecas.length) return;
    if (window.HGM3D && HGM3D.compilar) await HGM3D.compilar(render, pecas[0].cena, camera);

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
    // A textura tem o tamanho exato da camisa na tela: mudou a janela, refaz a das visíveis.
    let refazer = 0;
    addEventListener('resize', () => {
      acordar(200);
      clearTimeout(refazer);
      refazer = setTimeout(() => visiveis.forEach((peca) => { soltar(peca); preparar(peca); }), 300);
    });
    document.addEventListener('visibilitychange', () => acordar());

    function acordar(ms) {
      if (ms) ativoAte = Math.max(ativoAte, performance.now() + ms);
      if (!pedido && !document.hidden && visiveis.size) pedido = requestAnimationFrame(laco);
    }

    function laco(agora) {
      pedido = 0;
      if (document.hidden || !visiveis.size) return;
      pedido = requestAnimationFrame(laco);
      // Parado, 30 quadros por segundo; com mouse, toque, rolagem ou a vitrine aparecendo, no ritmo da tela.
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
        const u = peca.material.uniforms;
        if (!peca.revelada) {
          const o = peca.vitrine ? parseFloat(getComputedStyle(peca.vitrine).opacity) : 1;
          if (o >= 0.999) peca.revelada = true;
          else ativoAte = Math.max(ativoAte, agora + 100);
          u.uOpacidade.value = Math.min(1, o);
          if (o <= 0.001) return;
        }
        const calma = peca.dentro ? 0.3 : 0;
        peca.alvoRajada += (calma - peca.alvoRajada) * assenta;
        peca.rajada += (peca.alvoRajada - peca.rajada) * sobe;
        peca.sentidoAgora += (peca.sentido - peca.sentidoAgora) * vira;
        peca.vento += dt * peca.sentidoAgora * (2.5 + 4 * peca.rajada);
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
  }
})();
