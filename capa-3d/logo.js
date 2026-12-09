// Logo da HGM em relevo, na capa do Design: com o mouse, os pedaços se soltam e voltam a se montar; o clique espalha tudo.
// O contorno é o de dados/logo-3d.js (o mesmo do logo 3D do início); os cortes inclinados, como os das letras, viram os pedaços.
// Na versão leve, o logo em SVG, com as partes do contorno se soltando.
(function () {
  'use strict';
  const H = window.HGM3D;
  const LARGURA = 3.2; // largura do logo na cena
  const INCLINA = Math.tan(10 * Math.PI / 180); // a inclinação das letras do logo
  const MASCARA = 480; // largura, em pixels, da máscara de onde saem os pedaços
  const PASSO_CORTE = 58, CORTE = 1.6; // em pixels da máscara

  const TEXTO = {
    rotulo: 'Logo da HGM em 3D. Use as setas para girar e Enter ou espaço para desmontar.',
    descricao: 'O logo da Agência HGM em relevo, que se desmonta em pedaços e volta a se montar.',
    dica: 'Passe o mouse para soltar os pedaços · clique para desmontar · arraste para girar',
    desmontar: 'Desmontar',
    desmontou: 'O logo se desmontou e volta a se montar.',
  };
  const ICONE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h5v5H3zM12 3h5v5h-5zM3 12h5v5H3z"/><path d="M12.5 12.5l4.5 4.5M17 13v4h-4"/></svg>';

  // Pontos [x, y, x, y...] do contorno.
  function caminho(g, v) {
    g.moveTo(v[0], v[1]);
    for (let i = 2; i < v.length; i += 2) g.lineTo(v[i], v[i + 1]);
    g.closePath();
  }

  // ---------- pedaços (3D) ----------

  // Contornos (com buracos) das regiões cheias de uma máscara, seguindo as bordas dos pixels.
  function contornos(m, W, A) {
    const saidas = new Map();
    const chave = (x, y) => y * (W + 1) + x;
    const add = (x1, y1, x2, y2) => {
      const k = chave(x1, y1);
      let l = saidas.get(k);
      if (!l) saidas.set(k, (l = []));
      l.push([x2, y2]);
    };
    const dentro = (x, y) => x >= 0 && y >= 0 && x < W && y < A && m[y * W + x];
    for (let y = 0; y < A; y++) for (let x = 0; x < W; x++) {
      if (!dentro(x, y)) continue;
      if (!dentro(x, y - 1)) add(x, y, x + 1, y);
      if (!dentro(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!dentro(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!dentro(x - 1, y)) add(x, y + 1, x, y);
    }
    const lacos = [];
    for (const [k, l] of saidas) {
      // Começa só onde há uma saída: num cruzamento diagonal o laço fecharia antes da hora.
      while (l.length === 1) {
        const sx = k % (W + 1), sy = (k / (W + 1)) | 0;
        let px = sx, py = sy;
        let [cx, cy] = l.shift();
        const pts = [[sx, sy]];
        while (!(cx === sx && cy === sy)) {
          pts.push([cx, cy]);
          const lst = saidas.get(chave(cx, cy));
          let i = 0;
          if (lst.length > 1) {
            // Cruzamento: vira à direita, para não juntar pixels que só se tocam na quina.
            const dx = cx - px, dy = cy - py;
            i = Math.max(0, lst.findIndex((e) => e[0] - cx === -dy && e[1] - cy === dx));
          }
          const n = lst.splice(i, 1)[0];
          px = cx;
          py = cy;
          [cx, cy] = n;
        }
        lacos.push(pts);
      }
    }
    return lacos;
  }

  function simplificar(pts, tol) {
    const rdp = (a, b, saida) => {
      let max = 0, idx = -1;
      const [ax, ay] = pts[a], [bx, by] = pts[b % pts.length];
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / len;
        if (d > max) (max = d), (idx = i);
      }
      if (max > tol) {
        rdp(a, idx, saida);
        rdp(idx, b, saida);
      } else saida.push(pts[a]);
    };
    let longe = 0, dMax = 0;
    pts.forEach((p, i) => {
      const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2;
      if (d > dMax) (dMax = d), (longe = i);
    });
    const saida = [];
    rdp(0, longe, saida);
    rdp(longe, pts.length, saida);
    return saida;
  }

  const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  const dentroDe = (pt, p) => {
    let d = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < ((p[j][0] - p[i][0]) * (pt[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
    }
    return d;
  };

  // Pedaços: o contorno desenhado numa máscara (sem imagem, então funciona também por file://), cortada pelas faixas inclinadas.
  function pedacos(dados) {
    const W = MASCARA, A = Math.round((dados.altura * MASCARA) / dados.largura);
    const pixels = H.tela(W, A, (g) => {
      g.scale(W / dados.largura, A / dados.altura);
      g.beginPath();
      dados.formas.forEach((f) => {
        caminho(g, f.contorno);
        f.buracos.forEach((b) => caminho(g, b));
      });
      g.fill('evenodd');
    }).getContext('2d').getImageData(0, 0, W, A).data;
    const m = new Uint8Array(W * A);
    for (let y = 0; y < A; y++) for (let x = 0; x < W; x++) {
      const u = x + (y - A / 2) * INCLINA + 1000 * PASSO_CORTE;
      m[y * W + x] = pixels[(y * W + x) * 4 + 3] > 120 && u % PASSO_CORTE >= CORTE ? 1 : 0;
    }
    const lacos = contornos(m, W, A).map((l) => simplificar(l, 0.75)).filter((l) => l.length >= 3 && Math.abs(area(l)) > 14);
    const fora = lacos.filter((l) => area(l) > 0).map((l) => ({ contorno: l, area: area(l), buracos: [] }));
    lacos.filter((l) => area(l) < 0).forEach((b) => {
      const c = b.reduce((s, p) => [s[0] + p[0] / b.length, s[1] + p[1] / b.length], [0, 0]);
      const donos = fora.filter((f) => dentroDe(c, f.contorno)).sort((a, z) => a.area - z.area);
      if (donos[0]) donos[0].buracos.push(b);
    });
    return { lista: fora, W, A };
  }

  // ---------- versão leve ----------

  function leve(o) {
    const d = o.dados;
    const pts = (v) => { let s = 'M' + v[0] + ' ' + v[1]; for (let i = 2; i < v.length; i += 2) s += 'L' + v[i] + ' ' + v[i + 1]; return s + 'Z'; };
    const figura = H.criar('div', 'logo-leve', o.palco);
    figura.setAttribute('aria-hidden', 'true');
    figura.innerHTML = '<svg viewBox="0 0 ' + d.largura + ' ' + d.altura + '" focusable="false">' +
      d.formas.map((f) => '<path fill-rule="evenodd" d="' + pts(f.contorno) + f.buracos.map(pts).join('') + '"/>').join('') + '</svg>';
    const pecas = figura.querySelectorAll('path');
    let volta = 0;
    const desmontar = () => {
      pecas.forEach((p) => {
        p.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px');
        p.style.setProperty('--dy', (Math.random() * 90 - 55).toFixed(0) + 'px');
        p.style.setProperty('--giro', (Math.random() * 50 - 25).toFixed(0) + 'deg');
      });
      figura.classList.add('logo-leve--solto');
      clearTimeout(volta);
      volta = setTimeout(() => figura.classList.remove('logo-leve--solto'), 650);
      o.anunciar(TEXTO.desmontou);
    };
    figura.addEventListener('click', desmontar);
    return { desmontar };
  }

  // ---------- 3D ----------

  function montar(o, ped) {
    const THREE = o.THREE;
    const cena = o.cena3d;
    const mov = o.mov;
    o.renderer.toneMappingExposure = 1.1;
    const chave = new THREE.DirectionalLight(0xffffff, 1.2);
    chave.position.set(-3, 4, 5);
    const recorte = new THREE.DirectionalLight(0xffffff, 0.8);
    recorte.position.set(4, 1, -4);
    cena.add(chave, recorte, new THREE.AmbientLight(0xffffff, 0.15));

    const k = LARGURA / ped.W;
    const ALTURA = ped.A * k;
    const ponto = (q) => new THREE.Vector2(q[0] * k - LARGURA / 2, ALTURA / 2 - q[1] * k);
    const face = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.32, metalness: 0.05, envMapIntensity: 0.8 });
    const lado = new THREE.MeshStandardMaterial({ color: 0x8c8c8c, roughness: 0.28, metalness: 0.9, envMapIntensity: 1.2 });
    const PROF = 0.26;
    const grupo = new THREE.Group();
    const raiz = new THREE.Group();
    raiz.add(grupo);
    cena.add(raiz);

    const pecas = ped.lista.map((f) => {
      const forma = new THREE.Shape(f.contorno.map(ponto));
      f.buracos.forEach((b) => forma.holes.push(new THREE.Path(b.map(ponto))));
      const geo = new THREE.ExtrudeGeometry(forma, { depth: PROF, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.006, bevelSegments: 2, curveSegments: 1 });
      geo.computeBoundingBox();
      const c = new THREE.Vector3();
      geo.boundingBox.getCenter(c);
      geo.translate(-c.x, -c.y, -c.z);
      const malha = new THREE.Mesh(geo, [face, lado]);
      malha.position.copy(c).setZ(0);
      grupo.add(malha);
      const eixo = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      return { malha, base: c.clone().setZ(0), off: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Vector3(), vrot: new THREE.Vector3(), eixo };
    });

    const giro = new H.Giro({ pitchMin: -0.5, pitchMax: 0.5 });
    let tempo = 0, entrada = 0, mouse = null;
    const local = new THREE.Vector3();
    const inversa = new THREE.Matrix4();
    const plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const alvo = new THREE.Vector3(), alvoRot = new THREE.Vector3(), dir = new THREE.Vector3();

    // Ponto do mouse no plano do logo, nas coordenadas do logo.
    function pontoNoLogo(pt) {
      const v = new THREE.Vector2((pt.x / o.largura) * 2 - 1, -(pt.y / o.altura) * 2 + 1);
      o.raycaster.setFromCamera(v, o.camera);
      grupo.updateMatrixWorld();
      inversa.copy(grupo.matrixWorld).invert();
      const raio = o.raycaster.ray.clone().applyMatrix4(inversa);
      return raio.intersectPlane(plano, local) ? local.clone() : null;
    }

    function desmontar(origem) {
      pecas.forEach((q) => {
        dir.copy(q.base).sub(origem || new THREE.Vector3());
        dir.z = 0;
        const d = dir.length() || 1;
        dir.multiplyScalar(1 / d);
        const f = 2.6 + Math.random() * 1.6;
        q.vel.x += dir.x * f;
        q.vel.y += dir.y * f;
        q.vel.z += 2 + Math.random() * 3.5;
        q.vrot.addScaledVector(q.eixo, 7 + Math.random() * 6);
      });
      o.anunciar(TEXTO.desmontou);
    }

    return {
      desmontar: () => desmontar(null),
      acionar: () => desmontar(null),
      arrastar(dx, dy, dt) {
        giro.arrastar(dx, dy, dt);
        mouse = null;
      },
      soltar(parado) {
        giro.soltar(parado);
      },
      clicar(pt) {
        if (o.tocar(pt, grupo.children)) desmontar(pontoNoLogo(pt));
      },
      mover(pt, arrastando) {
        mouse = arrastando ? null : pontoNoLogo(pt);
        if (mouse) giro.mexeu();
        return !!o.tocar(pt, grupo.children);
      },
      sair() {
        mouse = null;
      },
      quadro(dt) {
        tempo += dt;
        if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.5);
        giro.passo(dt, mov);
        // Parado, volta de frente devagar e balança de leve.
        if (performance.now() - giro.ultima > 2500 && !giro.arrastando) giro.yaw += (Math.round(giro.yaw / (2 * Math.PI)) * 2 * Math.PI - giro.yaw) * (1 - Math.exp(-dt * 1.2));
        const e = 1 - Math.pow(1 - entrada, 3);
        raiz.position.y = Math.sin(tempo * 1.1) * 0.05;
        raiz.rotation.set(giro.pitch + Math.sin(tempo * 0.5) * 0.06, giro.yaw + Math.sin(tempo * 0.6) * 0.22 - (1 - e) * 1.2, 0);

        pecas.forEach((q, i) => {
          alvo.set(0, 0, 0);
          alvoRot.set(0, 0, 0);
          // Entrada: os pedaços chegam de trás, um depois do outro.
          const chegou = Math.min(1, Math.max(0, e * 1.6 - (i / pecas.length) * 0.6));
          if (chegou < 1) alvo.z = -(1 - chegou) * 3;
          // Onda leve que passa pelo logo quando ninguém mexe.
          alvo.z += 0.07 * Math.pow(Math.max(0, Math.sin(tempo * 1.4 - q.base.x * 1.3)), 6);
          if (mouse) {
            dir.copy(q.base).sub(mouse);
            dir.z = 0;
            const d = dir.length();
            const f = Math.max(0, 1 - d / 0.95);
            if (f > 0) {
              dir.multiplyScalar(1 / (d || 1));
              const s = f * f * (3 - 2 * f);
              alvo.x += dir.x * s * 0.4;
              alvo.y += dir.y * s * 0.4;
              alvo.z += s * 0.75;
              alvoRot.copy(q.eixo).multiplyScalar(s * 0.55);
            }
          }
          // Mola: o pedaço sempre volta para o lugar dele.
          q.vel.x += ((alvo.x - q.off.x) * 38 - q.vel.x * 6.5) * dt;
          q.vel.y += ((alvo.y - q.off.y) * 38 - q.vel.y * 6.5) * dt;
          q.vel.z += ((alvo.z - q.off.z) * 38 - q.vel.z * 6.5) * dt;
          q.off.addScaledVector(q.vel, dt);
          q.vrot.x += ((alvoRot.x - q.rot.x) * 38 - q.vrot.x * 6.5) * dt;
          q.vrot.y += ((alvoRot.y - q.rot.y) * 38 - q.vrot.y * 6.5) * dt;
          q.vrot.z += ((alvoRot.z - q.rot.z) * 38 - q.vrot.z * 6.5) * dt;
          q.rot.addScaledVector(q.vrot, dt);
          q.malha.position.copy(q.base).add(q.off);
          q.malha.rotation.set(q.rot.x, q.rot.y, q.rot.z);
        });

        // Distância para o logo caber no lugar da cena, sem a sobra, que fica para girar e se soltar.
        const cam = o.camera, tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
        const fh = 1 - (2 * o.sangra) / o.altura, fw = 1 - (2 * o.sangra) / o.largura;
        const D = Math.max((ALTURA * 0.5 + 0.25) / (tanH * fh), (LARGURA * 0.5 + 0.3) / (tanH * cam.aspect * fw));
        cam.position.set(0, 0.1, D);
        cam.lookAt(0, 0, 0);
      },
    };
  }

  H.registrar('logo', {
    rotulo: TEXTO.rotulo,
    descricao: TEXTO.descricao,
    dica: TEXTO.dica,
    fov: 30,
    ler() {
      const d = window.HGM_LOGO_3D;
      return d && d.formas && d.formas.length ? d : null;
    },
    controles(o) {
      const botao = H.criar('button', 'botao objeto-botao', o.rodape);
      botao.type = 'button';
      botao.innerHTML = ICONE + '<span>' + TEXTO.desmontar + '</span>';
      botao.addEventListener('click', () => o.acao('desmontar'));
    },
    leve,
    preparar3d(o) {
      return pedacos(o.dados);
    },
    montar,
  });
})();
