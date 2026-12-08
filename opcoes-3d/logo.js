// Esboço: logo HGM em relevo que se desmonta em pedaços com o mouse e volta a se montar.
// O contorno sai da imagem do logo (web/LOGOTIPO HGM/só ícone.webp); os cortes inclinados viram os pedaços.
(function () {
  'use strict';
  const H = window.HGM3D;
  const LARGURA = 3.2; // largura do logo na cena
  const INCLINA = Math.tan(10 * Math.PI / 180); // a inclinação das letras do logo
  const PASSO_CORTE = 58, CORTE = 1.6; // em pixels da imagem de 480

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
    const laços = [];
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
        laços.push(pts);
      }
    }
    return laços;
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

  // Pedaços do logo: cada região separada, com os buracos dela.
  function pedacos(img) {
    const W = img.width, A = img.height;
    const dados = H.tela(W, A, (g) => g.drawImage(img, 0, 0, W, A)).getContext('2d').getImageData(0, 0, W, A).data;
    const m = new Uint8Array(W * A);
    for (let y = 0; y < A; y++) for (let x = 0; x < W; x++) {
      const u = x + (y - A / 2) * INCLINA + 1000 * PASSO_CORTE;
      m[y * W + x] = dados[(y * W + x) * 4 + 3] > 120 && u % PASSO_CORTE >= CORTE ? 1 : 0;
    }
    const laços = contornos(m, W, A).map((l) => simplificar(l, 0.75)).filter((l) => l.length >= 3 && Math.abs(area(l)) > 14);
    const fora = laços.filter((l) => area(l) > 0).map((l) => ({ contorno: l, area: area(l), buracos: [] }));
    laços.filter((l) => area(l) < 0).forEach((b) => {
      const c = b.reduce((s, p) => [s[0] + p[0] / b.length, s[1] + p[1] / b.length], [0, 0]);
      const donos = fora.filter((f) => dentroDe(c, f.contorno)).sort((a, z) => a.area - z.area);
      if (donos[0]) donos[0].buracos.push(b);
    });
    return { lista: fora, W, A };
  }

  H.registrar('logo', {
    dados: ['dados/logo.js'],
    fov: 30,
    preparar() {
      return H.abrirImagem(window.HGM_OPCOES_3D.logo.img).then(pedacos);
    },
    montar(p, ped) {
      const THREE = p.THREE;
      const cena = p.cena;
      p.renderer.toneMappingExposure = 1.1;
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
        return { malha, base: c.clone().setZ(0), off: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Vector3(), vrot: new THREE.Vector3(), eixo, tam: Math.sqrt(f.area) * k };
      });

      const giro = new H.Giro({ auto: 0, pitchMin: -0.5, pitchMax: 0.5 });
      let tempo = 0, entrada = p.mov ? 0 : 1, mouse = null;
      const local = new THREE.Vector3();
      const inversa = new THREE.Matrix4();
      const plano = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const alvo = new THREE.Vector3(), alvoRot = new THREE.Vector3(), dir = new THREE.Vector3();

      // Ponto do mouse no plano do logo, nas coordenadas do logo.
      function pontoNoLogo(pt) {
        const v = new THREE.Vector2((pt.x / p.largura) * 2 - 1, -(pt.y / p.altura) * 2 + 1);
        p.raycaster.setFromCamera(v, p.camera);
        grupo.updateMatrixWorld();
        inversa.copy(grupo.matrixWorld).invert();
        const raio = p.raycaster.ray.clone().applyMatrix4(inversa);
        return raio.intersectPlane(plano, local) ? local.clone() : null;
      }

      function espalhar(origem) {
        if (!p.mov) return;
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
        p.anunciar('O logo se desmontou e volta a se montar.');
      }

      return {
        arrastar(dx, dy, dt) {
          giro.arrastar(dx, dy, dt);
          mouse = null;
        },
        soltar(parado) {
          giro.soltar(parado);
        },
        clicar(pt) {
          espalhar(pontoNoLogo(pt));
        },
        acionar() {
          espalhar(null);
        },
        mover(pt, arrastando) {
          mouse = arrastando ? null : pontoNoLogo(pt);
          if (mouse) giro.mexeu();
          return !!p.tocar(pt, grupo.children);
        },
        sair() {
          mouse = null;
        },
        quadro(dt) {
          tempo += dt;
          if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.5);
          giro.passo(dt, p.mov);
          const parado = performance.now() - giro.ultima > 2500 && !giro.arrastando;
          // Parado, volta de frente devagar e balança de leve.
          if (parado) giro.yaw += (Math.round(giro.yaw / (2 * Math.PI)) * 2 * Math.PI - giro.yaw) * (1 - Math.exp(-dt * 1.2));
          const e = 1 - Math.pow(1 - entrada, 3);
          raiz.position.y = p.mov ? Math.sin(tempo * 1.1) * 0.05 : 0;
          raiz.rotation.set(giro.pitch + (p.mov ? Math.sin(tempo * 0.5) * 0.06 : 0), giro.yaw + (p.mov ? Math.sin(tempo * 0.6) * 0.22 : 0) - (1 - e) * 1.2, 0);

          pecas.forEach((q, i) => {
            alvo.set(0, 0, 0);
            alvoRot.set(0, 0, 0);
            // Entrada: os pedaços chegam de trás, um depois do outro.
            const atraso = Math.min(1, Math.max(0, e * 1.6 - (i / pecas.length) * 0.6));
            if (atraso < 1) alvo.z = -(1 - atraso) * 3;
            if (p.mov) {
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
            }
            // Mola: o pedaço sempre volta para o lugar dele.
            const kM = p.mov ? 38 : 400, c = p.mov ? 6.5 : 40;
            q.vel.x += ((alvo.x - q.off.x) * kM - q.vel.x * c) * dt;
            q.vel.y += ((alvo.y - q.off.y) * kM - q.vel.y * c) * dt;
            q.vel.z += ((alvo.z - q.off.z) * kM - q.vel.z * c) * dt;
            q.off.addScaledVector(q.vel, dt);
            q.vrot.x += ((alvoRot.x - q.rot.x) * kM - q.vrot.x * c) * dt;
            q.vrot.y += ((alvoRot.y - q.rot.y) * kM - q.vrot.y * c) * dt;
            q.vrot.z += ((alvoRot.z - q.rot.z) * kM - q.vrot.z * c) * dt;
            q.rot.addScaledVector(q.vrot, dt);
            if (!p.mov && !mouse) {
              q.off.copy(alvo);
              q.rot.set(0, 0, 0);
            }
            q.malha.position.copy(q.base).add(q.off);
            q.malha.rotation.set(q.rot.x, q.rot.y, q.rot.z);
          });

          const cam = p.camera, tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
          const D = Math.max((ALTURA * 0.5 + 0.45) / tanH, (LARGURA * 0.5 + 0.5) / (tanH * cam.aspect));
          cam.position.set(0, 0.1, D);
          cam.lookAt(0, 0, 0);
        },
      };
    },
  });
})();
