// Núcleo dos esboços 3D: carrega o Three.js uma vez, cria cada cena só perto da tela,
// desenha só a que está visível e para com a aba escondida. Script comum (sem import), como o globo e a câmera.
(function () {
  'use strict';

  const PASTA = (function () {
    const src = document.currentScript && document.currentScript.src;
    return src ? src.slice(0, src.lastIndexOf('/') + 1) : '';
  })();

  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  const toque = matchMedia('(hover: none), (pointer: coarse)');
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

  const scripts = {};
  function carregarScript(src) {
    if (!scripts[src]) {
      scripts[src] = new Promise((ok, falha) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = ok;
        s.onerror = () => falha(new Error('Não carregou ' + src));
        document.head.appendChild(s);
      });
    }
    return scripts[src];
  }

  const carregarThree = () => (window.THREE ? Promise.resolve() : carregarScript(PASTA + '../globo/lib/three.min.js'));

  let webgl = null;
  function temWebgl() {
    if (webgl === null) {
      try {
        const c = document.createElement('canvas');
        webgl = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
      } catch (e) {
        webgl = false;
      }
    }
    return webgl;
  }

  function tela(l, a, desenhar) {
    const c = document.createElement('canvas');
    c.width = l;
    c.height = a;
    desenhar(c.getContext('2d'), l, a);
    return c;
  }

  function abrirImagem(src) {
    return new Promise((ok, falha) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => falha(new Error('Imagem não abriu'));
      i.src = src;
    });
  }

  // Luz de estúdio refletida nas superfícies: caixas de luz numa sala escura (o mesmo recurso da câmera).
  function ambienteDeEstudio(THREE, renderer) {
    const sala = new THREE.Scene();
    const lixo = [];
    const malha = (geo, mat) => (lixo.push(geo, mat), new THREE.Mesh(geo, mat));
    sala.add(malha(new THREE.SphereGeometry(20, 24, 12), new THREE.MeshBasicMaterial({ color: 0x080808, side: THREE.BackSide })));
    const caixa = (l, a, x, y, z, f) => {
      const m = malha(new THREE.PlaneGeometry(l, a), new THREE.MeshBasicMaterial({ color: new THREE.Color(f, f, f), side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      sala.add(m);
    };
    caixa(8, 4, -5, 7, 5, 6);
    caixa(1.6, 9, 8, 1, -2, 3.5);
    caixa(1.6, 9, -8, 1, -4, 2.2);
    caixa(12, 2.5, 0, -7, 3, 0.6);
    caixa(3, 3, 6, 4, 7, 1.8);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const alvo = pmrem.fromScene(sala, 0.03);
    pmrem.dispose();
    lixo.forEach((x) => x.dispose());
    return alvo.texture;
  }

  // Sombra macia no chão, embaixo do objeto.
  function sombra(THREE, l, a) {
    const tex = new THREE.CanvasTexture(tela(128, 128, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(0,0,0,0.85)');
      gr.addColorStop(0.45, 'rgba(0,0,0,0.4)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, a), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.55 }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = -1;
    return m;
  }

  // Giro com o arrasto: inércia ao soltar, gira sozinho depois de um tempo parado e a inclinação volta ao normal.
  class Giro {
    constructor(o) {
      this.o = Object.assign({ pitchMin: -0.45, pitchMax: 0.6, auto: 0.22, espera: 3200, sens: 0.0085, yawMin: -Infinity, yawMax: Infinity }, o);
      this.yaw = 0;
      this.pitch = 0;
      this.vYaw = this.vPitch = 0;
      this.arrastando = false;
      this.ultima = performance.now();
      this.autoF = 0;
    }
    arrastar(dx, dy, dt) {
      const o = this.o;
      const dYaw = dx * o.sens, dPitch = dy * o.sens;
      this.yaw = limitar(this.yaw + dYaw, o.yawMin, o.yawMax);
      this.pitch = limitar(this.pitch + dPitch, o.pitchMin, o.pitchMax);
      this.vYaw = this.vYaw * 0.5 + (dYaw / dt) * 0.5;
      this.vPitch = this.vPitch * 0.5 + (dPitch / dt) * 0.5;
      this.arrastando = true;
      this.mexeu();
    }
    soltar(parado) {
      this.arrastando = false;
      if (parado) this.vYaw = this.vPitch = 0;
      this.mexeu();
    }
    mexeu() {
      this.ultima = performance.now();
      this.autoF = 0;
    }
    passo(dt, mov, pausado) {
      const o = this.o;
      if (this.arrastando) return;
      if (Math.abs(this.vYaw) > 0.002 || Math.abs(this.vPitch) > 0.002) {
        this.yaw = limitar(this.yaw + this.vYaw * dt, o.yawMin, o.yawMax);
        this.pitch = limitar(this.pitch + this.vPitch * dt, o.pitchMin, o.pitchMax);
        const a = Math.exp(-dt * (mov ? 2.8 : 14));
        this.vYaw *= a;
        this.vPitch *= a;
      } else {
        this.vYaw = this.vPitch = 0;
      }
      if (mov && !pausado && o.auto && performance.now() - this.ultima > o.espera) {
        this.autoF = Math.min(1, this.autoF + dt * 0.4);
        this.yaw = limitar(this.yaw + o.auto * this.autoF * dt, o.yawMin, o.yawMax);
        this.pitch += (0 - this.pitch) * (1 - Math.exp(-dt * 0.8));
      }
    }
  }

  const opcoes = {};
  function registrar(nome, def) {
    opcoes[nome] = def;
  }

  // ---------- palco de cada opção ----------

  class Palco {
    constructor(el) {
      this.el = el;
      this.def = opcoes[el.dataset.opcao];
      this.tela = el.querySelector('.palco3d-tela');
      this.dica = el.querySelector('.palco3d-dica');
      this.anuncio = el.querySelector('.palco3d-anuncio');
      this.visivel = false;
      this.raf = 0;
      this.mov = !movimentoReduzido.matches;
      this.toque = toque.matches;
      if (this.dica) this.dica.textContent = this.toque ? this.dica.dataset.toque : this.dica.dataset.mouse;
      movimentoReduzido.addEventListener && movimentoReduzido.addEventListener('change', () => (this.mov = !movimentoReduzido.matches));
      this.observar();
    }

    observar() {
      if (!('IntersectionObserver' in window)) {
        this.visivel = true;
        this.iniciar();
        return;
      }
      // Monta um pouco antes de aparecer; desenha só enquanto está na tela.
      const perto = new IntersectionObserver((e) => {
        if (e.some((x) => x.isIntersecting)) {
          perto.disconnect();
          this.iniciar();
        }
      }, { rootMargin: '300px 0px' });
      perto.observe(this.el);
      new IntersectionObserver((e) => {
        this.visivel = e[e.length - 1].isIntersecting;
        this.ajustarLaco();
      }).observe(this.tela);
      document.addEventListener('visibilitychange', () => this.ajustarLaco());
    }

    iniciar() {
      if (this.iniciado) return;
      this.iniciado = true;
      if (!this.def || !temWebgl()) return this.semTresD();
      const dados = (this.def.dados || []).map((d) => carregarScript(PASTA + d));
      Promise.all([carregarThree()].concat(dados))
        .then(() => (this.def.preparar ? this.def.preparar() : null))
        .then((extra) => this.montar(extra))
        .catch((e) => {
          console.warn('Opções 3D: ' + e.message);
          this.semTresD();
        });
    }

    semTresD() {
      if (this.renderer) {
        this.renderer.dispose();
        this.renderer = null;
      }
      this.el.classList.add('palco3d--estatico');
      const img = this.el.dataset.estatica;
      this.tela.innerHTML = (img ? '<img src="' + img + '" alt="" decoding="async">' : '') + '<p>Este aparelho não mostra o 3D. Aqui, a imagem que o objeto usaria.</p>';
      this.tela.removeAttribute('tabindex');
      this.tela.removeAttribute('role');
      if (this.dica) this.dica.hidden = true;
    }

    montar(extra) {
      const THREE = (this.THREE = window.THREE);
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      this.tela.appendChild(canvas);
      const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
      renderer.setClearColor(0x000000, 0);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      // No celular, resolução mais baixa; no computador, até 2x.
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.toque ? 1.5 : 2);
      renderer.setPixelRatio(this.pixelRatio);
      this.cena = new THREE.Scene();
      this.cena.environment = ambienteDeEstudio(THREE, renderer);
      this.camera = new THREE.PerspectiveCamera(this.def.fov || 30, 1, 0.1, 80);
      this.raycaster = new THREE.Raycaster();
      this.obj = this.def.montar(this, extra);
      this.ligarEventos();
      this.redimensionar();
      this.quadros = [];
      this.el.classList.add('palco3d--pronto');
      this.ajustarLaco();
    }

    // ---------- eventos ----------

    ligarEventos() {
      const t = this.tela;
      t.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const pt = this.local(e);
        const agora = performance.now();
        this.arrasto = { id: e.pointerId, x: pt.x, y: pt.y, x0: pt.x, y0: pt.y, t0: agora, t: agora, moveu: false, tipo: e.pointerType };
        try {
          t.setPointerCapture(e.pointerId);
        } catch (x) {}
        this.obj.apertar && this.obj.apertar(pt);
      });
      t.addEventListener('pointermove', (e) => {
        const pt = this.local(e);
        if (e.pointerType === 'mouse' && this.obj.mover) {
          const clicavel = this.obj.mover(pt, !!this.arrasto);
          t.classList.toggle('palco3d-tela--clicavel', !!clicavel && !this.arrasto);
        }
        const ar = this.arrasto;
        if (!ar || ar.id !== e.pointerId) return;
        if (!ar.moveu && Math.hypot(pt.x - ar.x0, pt.y - ar.y0) > 6) {
          ar.moveu = true;
          t.classList.add('palco3d-tela--arrastando');
        }
        if (!ar.moveu) return;
        const agora = performance.now();
        const dt = Math.max(1, agora - ar.t) / 1000;
        // No toque, o movimento vertical fica para rolar a página.
        this.obj.arrastar(pt.x - ar.x, ar.tipo === 'mouse' ? pt.y - ar.y : 0, dt);
        ar.x = pt.x;
        ar.y = pt.y;
        ar.t = agora;
      });
      const soltar = (e, cancelado) => {
        const ar = this.arrasto;
        if (!ar || ar.id !== e.pointerId) return;
        this.arrasto = null;
        t.classList.remove('palco3d-tela--arrastando');
        const agora = performance.now();
        this.obj.soltar && this.obj.soltar(cancelado || agora - ar.t > 90);
        if (!cancelado && !ar.moveu && agora - ar.t0 < 600) this.obj.clicar && this.obj.clicar(this.local(e));
      };
      t.addEventListener('pointerup', (e) => soltar(e, false));
      t.addEventListener('pointercancel', (e) => soltar(e, true));
      t.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'mouse') return;
        t.classList.remove('palco3d-tela--clicavel');
        this.obj.sair && this.obj.sair();
      });
      t.addEventListener('keydown', (e) => {
        const passo = { ArrowLeft: [-28, 0], ArrowRight: [28, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
        if (passo) {
          e.preventDefault();
          this.obj.arrastar(passo[0], passo[1], 0.05);
          this.obj.soltar && this.obj.soltar(false);
        } else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          this.obj.acionar && this.obj.acionar();
        }
      });
      new ResizeObserver(() => this.redimensionar()).observe(this.tela);
    }

    local(e) {
      const r = this.tela.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    // Objetos da cena embaixo de um ponto da tela.
    tocar(pt, alvos) {
      const v = new this.THREE.Vector2((pt.x / this.largura) * 2 - 1, -(pt.y / this.altura) * 2 + 1);
      this.raycaster.setFromCamera(v, this.camera);
      return this.raycaster.intersectObjects(alvos, true)[0] || null;
    }

    anunciar(texto) {
      if (this.anuncio) this.anuncio.textContent = texto;
    }

    // ---------- tamanho e laço ----------

    redimensionar() {
      if (!this.renderer) return;
      const w = this.tela.clientWidth, h = this.tela.clientHeight;
      if (!w || !h) return;
      this.largura = w;
      this.altura = h;
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.obj.redimensionar && this.obj.redimensionar(w, h);
      if (!this.raf) this.desenhar(0);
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
      this.desenhar(dt);
      this.medir(dt);
    }

    desenhar(dt) {
      if (!this.largura) return;
      this.obj.quadro(dt, performance.now() / 1000);
      this.renderer.render(this.cena, this.camera);
    }

    // Aparelho fraco: se os quadros demoram, baixa a resolução para 1.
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

  function iniciar() {
    document.querySelectorAll('[data-opcao]').forEach((el) => {
      if (!el.__palco3d) el.__palco3d = new Palco(el);
    });
  }

  window.HGM3D = { registrar, Giro, tela, sombra, abrirImagem, limitar, PASTA };
  // Os scripts das opções rodam depois deste (defer) e antes do DOMContentLoaded.
  if (document.readyState === 'complete') iniciar();
  else document.addEventListener('DOMContentLoaded', iniciar);
})();
