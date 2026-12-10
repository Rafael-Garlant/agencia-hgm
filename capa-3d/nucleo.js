// Núcleo dos objetos 3D da capa do Design (caneta.js) e do Audiovisual (linha.js), no mesmo padrão da câmera da Fotografia
// (camera/): sem fundo, à direita do título, com os botões embaixo. Script comum (sem import): abre por file:// e no GitHub Pages.
// Uso: <div data-capa3d="caneta"></div>, capa-3d/capa-3d.css, este arquivo e depois o do objeto, que chama HGM3D.registrar.
// O Three.js é o do globo (globo/lib/three.min.js), baixado perto de o objeto aparecer; com movimento reduzido
// e sem WebGL, cada objeto monta a versão leve dele, sem 3D.
(function () {
  'use strict';

  const PASTA = (function () {
    const src = document.currentScript && document.currentScript.src;
    return src ? src.slice(0, src.lastIndexOf('/') + 1) : '';
  })();

  const movimentoReduzido = matchMedia('(prefers-reduced-motion: reduce)');
  // No toque a resolução é menor, para o celular aguentar.
  const fino = matchMedia('(pointer: fine)').matches;
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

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
        s.addEventListener('load', () => (window.THREE ? ok() : falha(new Error('o Three.js não abriu'))));
        s.addEventListener('error', () => falha(new Error('não carregou o Three.js')));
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

  // ---------- utilidades para os objetos ----------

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

  // Luz de estúdio refletida nas superfícies: caixas de luz numa sala escura, gerada uma vez (o mesmo recurso da câmera).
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

  // Giro com o arrasto: inércia ao soltar e a inclinação presa entre os limites.
  class Giro {
    constructor(o) {
      this.o = Object.assign({ pitchMin: -0.45, pitchMax: 0.6, sens: 0.0085 }, o);
      this.yaw = 0;
      this.pitch = 0;
      this.vYaw = this.vPitch = 0;
      this.arrastando = false;
      this.ultima = performance.now();
    }
    arrastar(dx, dy, dt) {
      const o = this.o;
      const dYaw = dx * o.sens, dPitch = dy * o.sens;
      this.yaw += dYaw;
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
    }
    passo(dt, mov) {
      if (this.arrastando) return;
      if (Math.abs(this.vYaw) > 0.002 || Math.abs(this.vPitch) > 0.002) {
        this.yaw += this.vYaw * dt;
        this.pitch = limitar(this.pitch + this.vPitch * dt, this.o.pitchMin, this.o.pitchMax);
        const a = Math.exp(-dt * (mov ? 2.8 : 14));
        this.vYaw *= a;
        this.vPitch *= a;
      } else {
        this.vYaw = this.vPitch = 0;
      }
    }
  }

  // ---------- objeto da capa ----------

  // O objeto (def) diz: rotulo, descricao e dica (textos), ler() (os dados; sem eles, nada aparece), controles(o) (os botões),
  // leve(o) (a versão sem 3D), preparar3d(o) (opcional, promessa), ambiente (false: sem o reflexo de estúdio) e montar(o, extra)
  // (a cena). leve e montar devolvem as ações que os botões chamam por o.acao(nome); com calmo() verdadeiro, a cena é desenhada
  // a 30 quadros por segundo.
  let contador = 0;

  class Objeto {
    constructor(el, def) {
      this.el = el;
      this.def = def;
      this.id = 'capa3d-' + ++contador;
      this.dados = def.ler();
      if (!this.dados) {
        el.hidden = true;
        return;
      }
      this.mov = !movimentoReduzido.matches;
      this.visivel = false;
      this.raf = 0;
      el.classList.add('objeto', 'objeto--' + el.dataset.capa3d);
      this.montarDom();
      if (!this.mov || !temWebgl()) this.montarLeve();
      else this.observar();
    }

    montarDom() {
      const el = this.el;
      el.textContent = '';
      const desc = criar('p', 'vh', el, this.def.descricao);
      desc.id = this.id + '-descricao';
      this.cena = criar('div', 'objeto-cena', el);
      const palco = (this.palco = criar('div', 'objeto-palco', this.cena));
      palco.tabIndex = 0;
      palco.setAttribute('role', 'application');
      palco.setAttribute('aria-label', this.def.rotulo);
      palco.setAttribute('aria-describedby', desc.id);
      // Camada no lugar da cena (sem a sobra), para o que o objeto põe por cima, como o monitor da linha do tempo.
      this.sobre = criar('div', 'objeto-sobre', this.cena);
      this.rodape = criar('div', 'objeto-rodape', el);
      this.controles = this.def.controles(this) || {};
      this.dica = criar('p', 'objeto-dica', this.rodape, this.def.dica);
      this.dica.hidden = true;
      this.anuncio = criar('p', 'vh', el);
      this.anuncio.setAttribute('aria-live', 'polite');
    }

    montarLeve() {
      this.leve = true;
      this.el.classList.add('objeto--leve', 'objeto--pronto');
      this.dica.hidden = true;
      // Na versão leve, os botões são os controles; a figura só repete o que eles fazem.
      ['tabindex', 'role', 'aria-label', 'aria-describedby'].forEach((a) => this.palco.removeAttribute(a));
      this.palco.textContent = '';
      this.obj = this.def.leve(this);
    }

    acao(nome, ...args) {
      if (this.obj && this.obj[nome]) this.obj[nome](...args);
    }

    // O objeto avisa o que mudou; os botões acompanham.
    mudou(estado) {
      if (this.controles.atualizar) this.controles.atualizar(estado);
    }

    anunciar(texto) {
      this.anuncio.textContent = texto;
    }

    // ---------- 3D ----------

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
      }, { rootMargin: '400px 0px' });
      perto.observe(this.el);
      new IntersectionObserver((e) => {
        this.visivel = e[e.length - 1].isIntersecting;
        this.ajustarLaco();
      }).observe(this.cena);
      document.addEventListener('visibilitychange', () => this.ajustarLaco());
    }

    iniciar() {
      if (this.iniciado) return;
      this.iniciado = true;
      carregarThree()
        .then(() => (this.def.preparar3d ? this.def.preparar3d(this) : null))
        .then((extra) => this.montar(extra))
        .catch((e) => {
          console.warn('Capa 3D: ' + e.message);
          this.semTresD();
        });
    }

    semTresD() {
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      if (this.renderer) this.renderer.dispose();
      this.renderer = null;
      this.sobre.textContent = '';
      this.montarLeve();
    }

    montar(extra) {
      const THREE = (this.THREE = window.THREE);
      const canvas = criar('canvas', 'objeto-canvas', this.palco);
      canvas.setAttribute('aria-hidden', 'true');
      const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }));
      renderer.setClearColor(0x000000, 0);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, fino ? 2 : 1.5);
      renderer.setPixelRatio(this.pixelRatio);
      this.cena3d = new THREE.Scene();
      if (this.def.ambiente !== false) this.cena3d.environment = ambienteDeEstudio(THREE, renderer);
      this.camera = new THREE.PerspectiveCamera(this.def.fov || 30, 1, 0.1, 80);
      this.raycaster = new THREE.Raycaster();
      this.obj = this.def.montar(this, extra);
      this.ligarEventos();
      this.quadros = [];
      this.espera = 0;
      this.redimensionar();
      this.dica.hidden = false;
      this.el.classList.add('objeto--pronto');
      this.ajustarLaco();
    }

    ligarEventos() {
      const t = this.palco;
      t.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const pt = this.local(e);
        const agora = performance.now();
        this.arrasto = { id: e.pointerId, x: pt.x, y: pt.y, x0: pt.x, y0: pt.y, t0: agora, t: agora, moveu: false };
        try {
          t.setPointerCapture(e.pointerId);
        } catch (x) {}
        if (this.obj.apertar) this.obj.apertar(pt);
      });
      t.addEventListener('pointermove', (e) => {
        const pt = this.local(e);
        if (e.pointerType === 'mouse' && this.obj.mover) {
          const clicavel = this.obj.mover(pt, !!this.arrasto);
          t.classList.toggle('objeto-palco--clicavel', !!clicavel && !this.arrasto);
        }
        const ar = this.arrasto;
        if (!ar || ar.id !== e.pointerId) return;
        if (!ar.moveu && Math.hypot(pt.x - ar.x0, pt.y - ar.y0) > 5) {
          ar.moveu = true;
          t.classList.add('objeto-palco--arrastando');
        }
        if (!ar.moveu) return;
        const agora = performance.now();
        const dt = Math.max(1, agora - ar.t) / 1000;
        this.obj.arrastar(pt.x - ar.x, pt.y - ar.y, dt);
        ar.x = pt.x;
        ar.y = pt.y;
        ar.t = agora;
      });
      const soltar = (e, cancelado) => {
        const ar = this.arrasto;
        if (!ar || ar.id !== e.pointerId) return;
        this.arrasto = null;
        t.classList.remove('objeto-palco--arrastando');
        const agora = performance.now();
        // Parado antes de soltar: sem inércia.
        if (this.obj.soltar) this.obj.soltar(cancelado || agora - ar.t > 90);
        if (!cancelado && !ar.moveu && agora - ar.t0 < 600 && this.obj.clicar) this.obj.clicar(this.local(e));
      };
      t.addEventListener('pointerup', (e) => soltar(e, false));
      t.addEventListener('pointercancel', (e) => soltar(e, true));
      t.addEventListener('pointerleave', (e) => {
        if (e.pointerType !== 'mouse') return;
        t.classList.remove('objeto-palco--clicavel');
        if (this.obj.sair) this.obj.sair();
      });
      t.addEventListener('keydown', (e) => {
        const passo = { ArrowLeft: [-28, 0], ArrowRight: [28, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key];
        if (passo) {
          e.preventDefault();
          if (this.obj.tecla) this.obj.tecla(e.key);
          else {
            this.obj.arrastar(passo[0], passo[1], 0.05);
            if (this.obj.soltar) this.obj.soltar(false);
          }
        } else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          if (this.obj.acionar) this.obj.acionar();
        }
      });
      new ResizeObserver(() => this.redimensionar()).observe(this.cena);
    }

    local(e) {
      const r = this.cena.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    // Objetos da cena embaixo de um ponto da tela.
    tocar(pt, alvos) {
      const v = new this.THREE.Vector2((pt.x / this.largura) * 2 - 1, -(pt.y / this.altura) * 2 + 1);
      this.raycaster.setFromCamera(v, this.camera);
      return this.raycaster.intersectObjects(alvos, true)[0] || null;
    }

    redimensionar() {
      if (!this.renderer) return;
      const w = this.cena.clientWidth, h = this.cena.clientHeight;
      if (!w || !h) return;
      this.largura = w;
      this.altura = h;
      // A sobra da cena, para o objeto caber no lugar dele e usar a sobra só para girar e se soltar.
      this.sangra = parseFloat(getComputedStyle(this.cena).getPropertyValue('--sangra')) || 0;
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      if (this.obj.redimensionar) this.obj.redimensionar(w, h);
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
      this.obj.quadro(dt);
      // Só balançando, ninguém vê diferença entre 60 e 30 quadros por segundo: desenha a metade.
      this.espera += dt;
      if (dt && this.obj.calmo && this.obj.calmo() && this.espera < 1 / 30 - 0.004) return;
      this.espera = 0;
      this.renderer.render(this.cena3d, this.camera);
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

  // Cada objeto se registra ao carregar e monta os lugares da página que pedem por ele.
  function registrar(nome, def) {
    const montar = () => document.querySelectorAll('[data-capa3d="' + nome + '"]').forEach((el) => {
      if (!el.__capa3d) el.__capa3d = new Objeto(el, def);
    });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
    else montar();
  }

  window.HGM3D = { registrar, Giro, criar, tela, limitar, movimentoReduzido };
})();
