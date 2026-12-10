// Pen Tool (a ferramenta Caneta do Illustrator e do Figma) em 3D, na capa do Design: a pena com a fenda e o furo, os dois
// anéis do colar e, por cima, a curva de Bézier com o ponto de âncora e as alças. "Traçar" clica a âncora de novo e puxa
// as alças para outro lado, e a curva segue. Na versão leve, o mesmo desenho em SVG, com a mesma ação.
(function () {
  'use strict';
  const H = window.HGM3D;

  // Medidas em unidades da cena; a pena vai de y = 0 (base) a y = 2 (ponta).
  const PENA = { base: 0.57, largura: 0.79, ombro: 0.56, ponta: 2 };
  const FURO = { y: 0.6, raio: 0.13, fenda: 0.045, topo: 1.72 };
  const ANCORA = { x: 0, y: 2.556 };
  const PONTA_CURVA = { x: 0.963, y: 1.555, alca: 0.5 }; // as pontas da curva e a alça escondida delas, para cima
  const INICIAL = { angulo: 0, comprimento: 0.963 }; // a curva do desenho de referência
  const DURACAO = 1.5;
  const TOPO = 3.05, FUNDO = -0.92, MEIA_LARGURA = 1.12; // o espaço que a caneta ocupa, com as alças

  const TEXTO = {
    rotulo: 'Pen Tool, a ferramenta Caneta, em 3D. Use as setas para girar e Enter ou espaço para traçar uma curva.',
    descricao: 'A ferramenta Caneta dos programas de design, com a curva de Bézier, o ponto de âncora e as alças por cima.',
    dica: 'Arraste para girar · clique na caneta para traçar outra curva',
    dicaToque: 'Arraste para os lados para girar · toque na caneta para traçar outra curva',
    tracar: 'Traçar curva',
    tracou: 'A caneta traçou uma curva nova, com as alças em outra direção.',
  };
  const ICONE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M10 8.5l4.2 5-1.8 4h-4.8l-1.8-4z"/><path d="M10 8.5v4"/><path d="M2.5 4.5h15"/><rect x="8.3" y="2.8" width="3.4" height="3.4" fill="currentColor"/></svg>';

  // ---------- a curva ----------

  // Pontos da curva para uma alça: [ponta esquerda, controle, controle, âncora] e [âncora, controle, controle, ponta direita].
  function curva(angulo, comprimento) {
    const hx = Math.cos(angulo) * comprimento, hy = Math.sin(angulo) * comprimento;
    const A = [ANCORA.x, ANCORA.y], h1 = [A[0] - hx, A[1] - hy], h2 = [A[0] + hx, A[1] + hy];
    const e1 = [-PONTA_CURVA.x, PONTA_CURVA.y], e2 = [PONTA_CURVA.x, PONTA_CURVA.y];
    return {
      A, h1, h2, e1, e2,
      esq: [e1, [e1[0], e1[1] + PONTA_CURVA.alca], h1, A],
      dir: [A, h2, [e2[0], e2[1] + PONTA_CURVA.alca], e2],
    };
  }

  // Nova direção das alças, longe da anterior e sem a bolinha sair do espaço da caneta.
  function sortear(atual) {
    let angulo, comprimento, n = 0;
    do {
      angulo = (Math.random() * 2 - 1) * 0.4;
      comprimento = 0.62 + Math.random() * 0.48;
      if (comprimento * Math.abs(Math.sin(angulo)) > 0.34) comprimento = 0.34 / Math.abs(Math.sin(angulo));
    } while (++n < 12 && Math.abs(angulo - atual.angulo) + Math.abs(comprimento - atual.comprimento) < 0.35);
    return { angulo, comprimento };
  }

  // O traço no tempo: a âncora é clicada (as alças somem), e depois as alças são puxadas até a nova posição.
  function Traco(de, para, t) {
    this.de = de;
    this.para = para;
    this.t = t;
  }
  Traco.prototype.estado = function () {
    const t = this.t;
    const suave = (x) => x * x * (3 - 2 * x);
    const volta = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2); // passa um pouco e volta
    const lim = (x) => H.limitar(x, 0, 1);
    let comprimento, angulo;
    if (t < 0.2) {
      comprimento = this.de.comprimento * (1 - suave(lim(t / 0.2)));
      angulo = this.de.angulo;
    } else {
      comprimento = this.para.comprimento * volta(lim((t - 0.2) / 0.8));
      angulo = this.para.angulo;
    }
    return {
      angulo, comprimento,
      clique: t > 0 && t < 0.35 ? Math.sin((t / 0.35) * Math.PI) : 0,
      salto: t > 0.12 && t < 0.42 ? Math.sin(((t - 0.12) / 0.3) * Math.PI) : 0,
    };
  };

  // ---------- versão leve ----------

  function leve(o) {
    const X = (x) => ((x + 1.35) * 100).toFixed(1), Y = (y) => ((3.1 - y) * 100).toFixed(1);
    const P = (p) => X(p[0]) + ' ' + Y(p[1]);
    const s = Math.sqrt(FURO.raio * FURO.raio - FURO.fenda * FURO.fenda);
    const pena = 'M' + X(-PENA.base) + ' ' + Y(0) + 'L' + X(PENA.base) + ' ' + Y(0) + 'L' + X(PENA.largura) + ' ' + Y(PENA.ombro) +
      'Q' + X(0.33) + ' ' + Y(1.22) + ' ' + X(0) + ' ' + Y(PENA.ponta) + 'Q' + X(-0.33) + ' ' + Y(1.22) + ' ' + X(-PENA.largura) + ' ' + Y(PENA.ombro) + 'Z' +
      'M' + X(FURO.fenda) + ' ' + Y(FURO.topo) + 'V' + Y(FURO.y + s) + 'A' + FURO.raio * 100 + ' ' + FURO.raio * 100 + ' 0 1 1 ' + X(-FURO.fenda) + ' ' + Y(FURO.y + s) + 'V' + Y(FURO.topo) + 'Z';
    const figura = H.criar('div', 'caneta-leve', o.palco);
    figura.setAttribute('aria-hidden', 'true');
    figura.innerHTML = '<svg viewBox="0 0 270 410" focusable="false" fill="#f4f4f4">' +
      '<g class="caneta-leve-corpo"><path fill-rule="evenodd" d="' + pena + '"/>' +
      '<rect x="' + X(-0.7) + '" y="' + Y(0.01) + '" width="140" height="30" rx="11"/>' +
      '<rect x="' + X(-0.56) + '" y="' + Y(-0.36) + '" width="112" height="56" rx="14"/></g>' +
      '<path class="caneta-leve-curva" fill="none" stroke="#f4f4f4" stroke-width="9"/>' +
      '<line class="caneta-leve-alca" stroke="#9a9a9a" stroke-width="4"/>' +
      '<circle r="14"/><circle r="14"/><circle r="14"/><circle r="14"/>' +
      '<rect class="caneta-leve-ancora" width="30" height="30"/></svg>';
    const corpo = figura.querySelector('.caneta-leve-corpo');
    const traco = figura.querySelector('.caneta-leve-curva');
    const alca = figura.querySelector('.caneta-leve-alca');
    const bolas = figura.querySelectorAll('circle');
    const ancora = figura.querySelector('.caneta-leve-ancora');

    function desenhar(e) {
      const c = curva(e.angulo, e.comprimento);
      traco.setAttribute('d', 'M' + P(c.esq[0]) + 'C' + P(c.esq[1]) + ' ' + P(c.esq[2]) + ' ' + P(c.A) + 'C' + P(c.dir[1]) + ' ' + P(c.dir[2]) + ' ' + P(c.dir[3]));
      alca.setAttribute('x1', X(c.h1[0]));
      alca.setAttribute('y1', Y(c.h1[1]));
      alca.setAttribute('x2', X(c.h2[0]));
      alca.setAttribute('y2', Y(c.h2[1]));
      [c.h1, c.h2, c.e1, c.e2].forEach((p, i) => {
        bolas[i].setAttribute('cx', X(p[0]));
        bolas[i].setAttribute('cy', Y(p[1]));
        bolas[i].style.opacity = i < 2 && e.comprimento < 0.05 ? 0 : 1;
      });
      const lado = 30 * (1 + 0.3 * (e.salto || 0));
      ancora.setAttribute('x', (X(c.A[0]) - lado / 2).toFixed(1));
      ancora.setAttribute('y', (Y(c.A[1]) - lado / 2).toFixed(1));
      ancora.setAttribute('width', lado.toFixed(1));
      ancora.setAttribute('height', lado.toFixed(1));
      corpo.setAttribute('transform', 'translate(0 ' + (-16 * (e.clique || 0)).toFixed(1) + ')');
    }

    let atual = INICIAL, raf = 0;
    desenhar(atual);
    const tracar = () => {
      const para = sortear(atual);
      cancelAnimationFrame(raf);
      if (H.movimentoReduzido.matches) desenhar(para);
      else {
        const tr = new Traco(atual, para, 0);
        let antes = performance.now();
        const passo = (agora) => {
          tr.t = Math.min(1, tr.t + (agora - antes) / 1000 / DURACAO);
          antes = agora;
          desenhar(tr.estado());
          if (tr.t < 1) raf = requestAnimationFrame(passo);
        };
        raf = requestAnimationFrame(passo);
      }
      atual = para;
      o.anunciar(TEXTO.tracou);
    };
    figura.addEventListener('click', tracar);
    return { tracar };
  }

  // ---------- 3D ----------

  // Divide cada triângulo em quatro, n vezes, para a pena poder se curvar sem quinas.
  async function subdividir(THREE, geo, n) {
    let p = geo.attributes.position.array;
    for (let k = 0; k < n; k++) {
      const s = new Float32Array(p.length * 4);
      let j = 0;
      const pt = (a, b) => [(p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, (p[a + 2] + p[b + 2]) / 2];
      for (let i = 0; i < p.length; i += 9) {
        if (i % 2304 === 0) await H.fatiar();
        const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], c = [p[i + 6], p[i + 7], p[i + 8]];
        const ab = pt(i, i + 3), bc = pt(i + 3, i + 6), ca = pt(i + 6, i);
        [a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca].forEach((v) => { s[j++] = v[0]; s[j++] = v[1]; s[j++] = v[2]; });
      }
      p = s;
    }
    const nova = new THREE.BufferGeometry();
    nova.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return nova;
  }

  // Normais suaves entre faces de até `angulo` graus: o chanfro fica redondo e as quinas de verdade continuam quinas.
  async function suavizar(THREE, geo, angulo) {
    const p = geo.attributes.position.array;
    const nTri = p.length / 9;
    const fn = new Float32Array(nTri * 3);
    const lista = new Map();
    const chave = (i) => Math.round(p[i] * 1e4) + ',' + Math.round(p[i + 1] * 1e4) + ',' + Math.round(p[i + 2] * 1e4);
    for (let t = 0; t < nTri; t++) {
      if (t % 256 === 0) await H.fatiar();
      const i = t * 9;
      const ux = p[i + 3] - p[i], uy = p[i + 4] - p[i + 1], uz = p[i + 5] - p[i + 2];
      const vx = p[i + 6] - p[i], vy = p[i + 7] - p[i + 1], vz = p[i + 8] - p[i + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      fn[t * 3] = nx / l;
      fn[t * 3 + 1] = ny / l;
      fn[t * 3 + 2] = nz / l;
      for (let v = 0; v < 3; v++) {
        const k = chave(i + v * 3);
        let l2 = lista.get(k);
        if (!l2) lista.set(k, (l2 = []));
        l2.push(t);
      }
    }
    const lim = Math.cos((angulo * Math.PI) / 180);
    const n = new Float32Array(p.length);
    for (let t = 0; t < nTri; t++) {
      if (t % 256 === 0) await H.fatiar();
      for (let v = 0; v < 3; v++) {
        let x = 0, y = 0, z = 0;
        lista.get(chave(t * 9 + v * 3)).forEach((u) => {
          if (fn[t * 3] * fn[u * 3] + fn[t * 3 + 1] * fn[u * 3 + 1] + fn[t * 3 + 2] * fn[u * 3 + 2] < lim) return;
          x += fn[u * 3];
          y += fn[u * 3 + 1];
          z += fn[u * 3 + 2];
        });
        const l = Math.hypot(x, y, z) || 1;
        n.set([x / l, y / l, z / l], t * 9 + v * 3);
      }
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  }

  // A pena: o contorno com a fenda e o furo, chanfrado e curvado como uma pena de verdade.
  async function pena(THREE) {
    const forma = new THREE.Shape();
    forma.moveTo(-PENA.base, 0);
    forma.lineTo(PENA.base, 0);
    forma.lineTo(PENA.largura, PENA.ombro);
    forma.quadraticCurveTo(0.33, 1.22, 0, PENA.ponta);
    forma.quadraticCurveTo(-0.33, 1.22, -PENA.largura, PENA.ombro);
    forma.closePath();
    const s = Math.sqrt(FURO.raio * FURO.raio - FURO.fenda * FURO.fenda);
    const furo = new THREE.Path();
    furo.moveTo(FURO.fenda, FURO.topo);
    furo.lineTo(FURO.fenda, FURO.y + s);
    furo.absarc(0, FURO.y, FURO.raio, Math.atan2(s, FURO.fenda), Math.atan2(s, -FURO.fenda), true);
    furo.lineTo(-FURO.fenda, FURO.topo);
    furo.closePath();
    forma.holes.push(furo);
    const PROF = 0.06, CHANFRO = 0.035;
    const base = new THREE.ExtrudeGeometry(forma, { depth: PROF, bevelEnabled: true, bevelThickness: CHANFRO, bevelSize: 0.022, bevelSegments: 3, curveSegments: 14 });
    await H.fatiar();
    const geo = await subdividir(THREE, base, 2);
    base.dispose();
    // Curva a pena em volta de um cilindro de raio R: a frente fica em z = FRENTE.
    await H.fatiar();
    const R = 1.5, FRENTE = 0.36, p = geo.attributes.position.array;
    // Frente e verso, antes de curvar: 1 e -1.
    const tampa = new Int8Array(p.length / 9);
    for (let t = 0; t < tampa.length; t++) {
      const z = [p[t * 9 + 2], p[t * 9 + 5], p[t * 9 + 8]];
      if (z.every((v) => Math.abs(v - PROF - CHANFRO) < 1e-5)) tampa[t] = 1;
      else if (z.every((v) => Math.abs(v + CHANFRO) < 1e-5)) tampa[t] = -1;
    }
    for (let i = 0; i < p.length; i += 3) {
      const a = p[i] / R, r = R + (p[i + 2] - PROF - CHANFRO);
      p[i] = r * Math.sin(a);
      p[i + 2] = r * Math.cos(a) - R + FRENTE;
    }
    await suavizar(THREE, geo, 50);
    // Na frente e no verso, a normal exata do cilindro: a média com o chanfro, puxada pelos triângulos compridos, mancha a pena.
    const n = geo.attributes.normal.array;
    for (let t = 0; t < tampa.length; t++) {
      if (!tampa[t]) continue;
      for (let i = t * 9; i < t * 9 + 9; i += 3) {
        const a = Math.atan2(p[i], p[i + 2] - FRENTE + R);
        n[i] = tampa[t] * Math.sin(a);
        n[i + 1] = 0;
        n[i + 2] = tampa[t] * Math.cos(a);
      }
    }
    return geo;
  }

  // Anel do colar: um cilindro de borda arredondada.
  function anel(THREE, raio, altura, canto) {
    const pts = [new THREE.Vector2(0, -altura / 2)];
    const arco = (cy, a0, a1) => {
      for (let i = 0; i <= 8; i++) {
        const a = a0 + ((a1 - a0) * i) / 8;
        pts.push(new THREE.Vector2(raio - canto + Math.cos(a) * canto, cy + Math.sin(a) * canto));
      }
    };
    arco(-altura / 2 + canto, -Math.PI / 2, 0);
    arco(altura / 2 - canto, 0, Math.PI / 2);
    pts.push(new THREE.Vector2(0, altura / 2));
    return new THREE.LatheGeometry(pts, 72);
  }

  async function montar(o) {
    const THREE = o.THREE;
    const cena = o.cena3d;
    const mov = o.mov;
    if (matchMedia('(pointer: coarse)').matches) o.dica.textContent = TEXTO.dicaToque;
    o.renderer.toneMappingExposure = 1.05;
    const chave = new THREE.DirectionalLight(0xffffff, 1.4);
    chave.position.set(-3, 4, 5);
    const recorte = new THREE.DirectionalLight(0xffffff, 1.1);
    recorte.position.set(3, 2, -4);
    cena.add(chave, recorte, new THREE.AmbientLight(0xffffff, 0.18));

    const metal = new THREE.MeshStandardMaterial({ color: 0xdedede, metalness: 1, roughness: 0.2, envMapIntensity: 1.4 });
    const branco = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0, roughness: 0.34, envMapIntensity: 0.9 });
    // Standard mais liso no lugar do verniz (clearcoat) do Physical: o mesmo brilho, com o sombreamento mais barato.
    const grafite = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, metalness: 0.2, roughness: 0.2, envMapIntensity: 1.3 });
    const escuro = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 });
    const cinza = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.6, roughness: 0.35 });

    const raiz = new THREE.Group();
    const modelo = new THREE.Group();
    modelo.position.y = -(TOPO + FUNDO) / 2;
    raiz.add(modelo);
    cena.add(raiz);

    // Corpo: pena e colar, que sobe junto quando a caneta clica.
    const corpo = new THREE.Group();
    modelo.add(corpo);
    const malhaPena = new THREE.Mesh(await pena(THREE), metal);
    malhaPena.position.y = -0.05;
    const anel1 = new THREE.Mesh(anel(THREE, 0.7, 0.3, 0.11), branco);
    anel1.position.y = -0.14;
    const anel2 = new THREE.Mesh(anel(THREE, 0.56, 0.56, 0.15), grafite);
    anel2.position.y = -0.64;
    const miolo = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 48), escuro);
    miolo.position.y = -0.36;
    corpo.add(malhaPena, anel1, anel2, miolo);
    await H.fatiar();

    // A curva de Bézier, a âncora e as alças.
    const RAIO_BOLA = 0.14, Z = 0.12;
    const bola = new THREE.SphereGeometry(RAIO_BOLA, 32, 16);
    const vara = new THREE.CylinderGeometry(0.02, 0.02, 1, 10);
    vara.translate(0, 0.5, 0);
    const bolas = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(bola, branco);
      modelo.add(m);
      return m;
    });
    const varas = [0, 1].map(() => {
      const m = new THREE.Mesh(vara, cinza);
      modelo.add(m);
      return m;
    });
    const quadrado = new THREE.Shape();
    quadrado.moveTo(-0.12, -0.12);
    quadrado.lineTo(0.12, -0.12);
    quadrado.lineTo(0.12, 0.12);
    quadrado.lineTo(-0.12, 0.12);
    quadrado.closePath();
    const geoAncora = new THREE.ExtrudeGeometry(quadrado, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
    geoAncora.translate(0, 0, -0.07);
    const ancora = new THREE.Mesh(geoAncora, branco);
    ancora.position.set(ANCORA.x, ANCORA.y, Z);
    modelo.add(ancora);
    const fio = new THREE.Mesh(new THREE.BufferGeometry(), branco);
    modelo.add(fio);
    await H.fatiar();

    const v3 = (p) => new THREE.Vector3(p[0], p[1], Z);
    let ultimo = '';
    function desenharCurva(e) {
      const marca = e.angulo.toFixed(4) + ',' + e.comprimento.toFixed(4);
      if (marca === ultimo) return;
      ultimo = marca;
      const c = curva(e.angulo, Math.max(0.0005, e.comprimento));
      const caminho = new THREE.CurvePath();
      caminho.add(new THREE.CubicBezierCurve3(...c.esq.map(v3)));
      caminho.add(new THREE.CubicBezierCurve3(...c.dir.map(v3)));
      fio.geometry.dispose();
      fio.geometry = new THREE.TubeGeometry(caminho, 140, 0.045, 10, false);
      [c.h1, c.h2, c.e1, c.e2].forEach((p, i) => bolas[i].position.copy(v3(p)));
      [c.h1, c.h2].forEach((p, i) => {
        const dx = p[0] - c.A[0], dy = p[1] - c.A[1], l = Math.hypot(dx, dy);
        varas[i].position.copy(v3(c.A));
        varas[i].rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
        varas[i].scale.y = Math.max(l, 0.0001);
        varas[i].visible = bolas[i].visible = l > 0.03;
        bolas[i].scale.setScalar(H.limitar(l / 0.3, 0.001, 1));
      });
    }

    // Ao entrar, a âncora já está clicada e as alças são puxadas até o desenho da referência.
    let atual = INICIAL;
    const traco = new Traco({ angulo: 0, comprimento: 0 }, INICIAL, -0.45);
    desenharCurva(traco.estado());

    function tracar(avisar) {
      // Pega o traço de onde ele está, se ainda estiver andando.
      const agora = traco.estado();
      traco.de = { angulo: agora.angulo, comprimento: agora.comprimento };
      traco.para = sortear(atual);
      traco.t = 0;
      atual = traco.para;
      giro.mexeu();
      if (avisar) o.anunciar(TEXTO.tracou);
    }

    const giro = new H.Giro({ pitchMin: -0.4, pitchMax: 0.4 });
    let tempo = 0, entrada = 0;
    // Alvo invisível do toque, do tamanho da caneta: o raio passaria pela fenda e entre as alças. O Raycaster não olha visible.
    const alvo = new THREE.Mesh(new THREE.BoxGeometry(2 * MEIA_LARGURA, TOPO - FUNDO, 0.9));
    alvo.position.y = (TOPO + FUNDO) / 2;
    alvo.visible = false;
    modelo.add(alvo);
    const alvos = [alvo];

    return {
      tracar: () => tracar(true),
      acionar: () => tracar(true),
      arrastar(dx, dy, dt) {
        giro.arrastar(dx, dy, dt);
      },
      soltar(parado) {
        giro.soltar(parado);
      },
      clicar(pt) {
        if (o.tocar(pt, alvos)) tracar(true);
      },
      mover(pt, arrastando) {
        return !arrastando && !!o.tocar(pt, alvos);
      },
      // Só balançando: parada há menos de 2,5 s ou já de volta de frente.
      calmo() {
        if (entrada < 1 || traco.t < 1 || giro.arrastando || giro.vYaw || giro.vPitch) return false;
        const volta = Math.abs(giro.yaw - Math.round(giro.yaw / (2 * Math.PI)) * 2 * Math.PI);
        return volta < 0.02 || performance.now() - giro.ultima < 2500;
      },
      quadro(dt) {
        tempo += dt;
        if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.4);
        giro.passo(dt, mov);
        // Parada, volta de frente devagar e balança de leve.
        if (performance.now() - giro.ultima > 2500 && !giro.arrastando) giro.yaw += (Math.round(giro.yaw / (2 * Math.PI)) * 2 * Math.PI - giro.yaw) * (1 - Math.exp(-dt * 1.2));
        const e = 1 - Math.pow(1 - entrada, 3);
        raiz.position.y = Math.sin(tempo * 1.1) * 0.05 - (1 - e) * 0.4;
        raiz.rotation.set(giro.pitch + Math.sin(tempo * 0.5) * 0.05, giro.yaw + Math.sin(tempo * 0.6) * 0.28 - (1 - e) * 1.4, 0);

        if (traco.t < 1) traco.t = Math.min(1, traco.t + dt / DURACAO);
        const est = traco.estado();
        desenharCurva(est);
        corpo.position.y = 0.16 * est.clique;
        ancora.scale.setScalar(1 + 0.35 * est.salto);

        // Distância para a caneta caber no lugar da cena, sem a sobra, que fica para girar.
        const cam = o.camera, tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
        const fh = 1 - (2 * o.sangra) / o.altura, fw = 1 - (2 * o.sangra) / o.largura;
        const D = Math.max(((TOPO - FUNDO) / 2 + 0.12) / (tanH * fh), (MEIA_LARGURA + 0.2) / (tanH * cam.aspect * fw));
        cam.position.set(0, 0.15, D);
        cam.lookAt(0, 0, 0);
      },
    };
  }

  H.registrar('caneta', {
    rotulo: TEXTO.rotulo,
    descricao: TEXTO.descricao,
    dica: TEXTO.dica,
    fov: 30,
    ler() {
      return {};
    },
    controles(o) {
      const botao = H.criar('button', 'botao objeto-botao', o.rodape);
      botao.type = 'button';
      botao.innerHTML = ICONE + '<span>' + TEXTO.tracar + '</span>';
      botao.addEventListener('click', () => o.acao('tracar'));
    },
    leve,
    montar,
  });
})();
