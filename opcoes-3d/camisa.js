// Esboço: camisa de time que gira e troca entre as camisas reais (frente e costas).
// A forma sai do contorno da própria imagem, "inflada" para ter volume: não é tecido, é uma camisa estilizada.
(function () {
  'use strict';
  const H = window.HGM3D;
  const ALTURA = 2.3;

  function lerTimes() {
    const pacote = window.HGM_OPCOES_3D.camisas;
    const area = (window.HGM_PORTFOLIO.areas || []).find((a) => a.id === 'design');
    const cat = area && area.categorias.find((c) => c.id === 'design-de-uniformes');
    return pacote.times
      .map((t) => {
        const p = cat && cat.projetos.find((x) => x.id === t.id);
        return p && { id: t.id, nome: p.nome, frente: t.frente, costas: t.costas, link: '../projetos.html?area=design&categoria=design-de-uniformes&projeto=' + encodeURIComponent(t.id) };
      })
      .filter(Boolean);
  }

  // Malha da camisa: uma grade com a espessura tirada da distância até a borda do desenho.
  function geometria(THREE, frente, costas, proporcao) {
    const GA = 160, GL = Math.round(GA * proporcao);
    const alfa = (img, espelhar) => {
      const c = H.tela(GL, GA, (g) => {
        if (espelhar) g.setTransform(-1, 0, 0, 1, GL, 0);
        g.drawImage(img, 0, 0, GL, GA);
      });
      return c.getContext('2d').getImageData(0, 0, GL, GA).data;
    };
    const a1 = alfa(frente, false), a2 = alfa(costas, true);
    const n = GL * GA;
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = Math.max(a1[i * 4 + 3], a2[i * 4 + 3]) > 100 ? 1e9 : 0;
    // Distância até a borda (chanfro 3-4, em duas passadas).
    const at = (x, y) => (x < 0 || y < 0 || x >= GL || y >= GA ? 0 : d[y * GL + x]);
    for (let y = 0; y < GA; y++) for (let x = 0; x < GL; x++) {
      const i = y * GL + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
    }
    for (let y = GA - 1; y >= 0; y--) for (let x = GL - 1; x >= 0; x--) {
      const i = y * GL + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
    }
    const W = ALTURA * proporcao, R = GA * 0.085, ESP = 0.21;
    const pos = new Float32Array(n * 2 * 3), uv = new Float32Array(n * 2 * 2);
    for (let y = 0; y < GA; y++) for (let x = 0; x < GL; x++) {
      const i = y * GL + x;
      const px = ((x + 0.5) / GL - 0.5) * W, py = (0.5 - (y + 0.5) / GA) * ALTURA;
      const t = Math.min(1, Math.max(0, d[i] / 3 - 0.5) / R);
      const cx = px / (W * 0.5);
      const z = d[i] ? ESP * Math.sqrt(1 - (1 - t) * (1 - t)) * (1 - 0.4 * cx * cx) : 0;
      pos.set([px, py, z], i * 3);
      pos.set([px, py, -z], (n + i) * 3);
      uv.set([(x + 0.5) / GL, 1 - (y + 0.5) / GA], i * 2);
      uv.set([1 - (x + 0.5) / GL, 1 - (y + 0.5) / GA], (n + i) * 2);
    }
    const frenteIdx = [], costasIdx = [];
    for (let y = 0; y < GA - 1; y++) for (let x = 0; x < GL - 1; x++) {
      const a = y * GL + x, b = a + 1, c = a + GL, e = c + 1;
      if (!(d[a] || d[b] || d[c] || d[e])) continue;
      frenteIdx.push(a, c, b, b, c, e);
      costasIdx.push(n + a, n + b, n + c, n + b, n + e, n + c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(frenteIdx.concat(costasIdx));
    geo.addGroup(0, frenteIdx.length, 0);
    geo.addGroup(frenteIdx.length, costasIdx.length, 1);
    geo.computeVertexNormals();
    return geo;
  }

  H.registrar('camisa', {
    dados: ['dados/camisas.js'],
    fov: 28,
    preparar() {
      const times = lerTimes();
      if (!times.length) throw new Error('sem camisas');
      return Promise.all(times.map((t) => Promise.all([H.abrirImagem(t.frente), H.abrirImagem(t.costas)]).then((im) => Object.assign(t, { imgF: im[0], imgC: im[1] })))).then(() => times);
    },
    montar(p, times) {
      const THREE = p.THREE;
      const proporcao = window.HGM_OPCOES_3D.camisas.proporcao;
      const cena = p.cena;
      p.renderer.toneMappingExposure = 1.05;
      const chave = new THREE.DirectionalLight(0xffffff, 1.15);
      chave.position.set(-3, 4, 5);
      const recorte = new THREE.DirectionalLight(0xffffff, 0.9);
      recorte.position.set(4, 2, -5);
      const lado = new THREE.DirectionalLight(0xffffff, 0.5);
      lado.position.set(-5, 1, -3);
      cena.add(chave, recorte, lado, new THREE.AmbientLight(0xffffff, 0.3));

      const aniso = Math.min(8, p.renderer.capabilities.getMaxAnisotropy());
      const textura = (img) => {
        const t = new THREE.Texture(img);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = aniso;
        t.needsUpdate = true;
        return t;
      };
      const material = (img) => new THREE.MeshStandardMaterial({ map: textura(img), alphaTest: 0.5, roughness: 0.74, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.55 });
      times.forEach((t) => {
        t.geo = geometria(THREE, t.imgF, t.imgC, proporcao);
        t.mats = [material(t.imgF), material(t.imgC)];
      });

      const raiz = new THREE.Group();
      const giroG = new THREE.Group();
      raiz.add(giroG);
      const malha = new THREE.Mesh(times[0].geo, times[0].mats);
      giroG.add(malha);
      cena.add(raiz);
      const chao = H.sombra(THREE, 2.6, 1.1);
      chao.position.y = -ALTURA / 2 - 0.2;
      cena.add(chao);

      // Barra de baixo: os times e o link para o projeto.
      const barra = document.createElement('div');
      barra.className = 'palco3d-barra';
      const chips = document.createElement('div');
      chips.className = 'chips';
      chips.setAttribute('role', 'group');
      chips.setAttribute('aria-label', 'Time');
      const link = document.createElement('a');
      link.className = 'link-seta';
      barra.append(chips, link);
      p.el.insertBefore(barra, p.dica);
      const botoes = times.map((t, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = t.nome;
        b.addEventListener('click', () => trocar(i));
        chips.appendChild(b);
        return b;
      });

      const giro = new H.Giro({ auto: 0.35, espera: 2600 });
      let atual = -1, troca = null, entrada = p.mov ? 0 : 1, tempo = 0, hover = false;

      function aplicar(i) {
        atual = i;
        malha.geometry = times[i].geo;
        malha.material = times[i].mats;
        botoes.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
        link.href = times[i].link;
        link.innerHTML = 'Ver o projeto ' + times[i].nome + ' <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 10h12M11 5l5 5-5 5"/></svg>';
        p.anunciar('Camisa: ' + times[i].nome + '.');
      }
      function trocar(i) {
        if (i === atual && !troca) return;
        giro.mexeu();
        botoes.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
        if (!p.mov) return aplicar(i);
        // Gira uma volta; a camisa troca quando fica de lado, sem a troca aparecer.
        troca = { t: 0, para: i, trocou: false };
      }
      aplicar(0);

      const tocaCamisa = (pt) => !!p.tocar(pt, [malha]);

      return {
        arrastar(dx, dy, dt) {
          giro.arrastar(dx, dy, dt);
        },
        soltar(parado) {
          giro.soltar(parado);
        },
        clicar(pt) {
          if (tocaCamisa(pt)) this.acionar();
        },
        acionar() {
          trocar(((troca ? troca.para : atual) + 1) % times.length);
        },
        mover(pt) {
          hover = tocaCamisa(pt);
          return hover;
        },
        sair() {
          hover = false;
        },
        quadro(dt) {
          tempo += dt;
          if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.3);
          giro.passo(dt, p.mov, hover);
          let extra = 0;
          if (troca) {
            troca.t = Math.min(1, troca.t + dt / 0.95);
            const e = troca.t < 0.5 ? 4 * troca.t ** 3 : 1 - Math.pow(-2 * troca.t + 2, 3) / 2;
            extra = e * Math.PI * 2;
            if (!troca.trocou && (Math.abs(Math.cos(giro.yaw + extra)) < 0.2 || troca.t > 0.5)) {
              troca.trocou = true;
              aplicar(troca.para);
            }
            if (troca.t >= 1) troca = null;
          }
          const e = 1 - Math.pow(1 - entrada, 3);
          const flutua = p.mov ? Math.sin(tempo * 1.2) * 0.05 : 0;
          raiz.position.y = flutua - (1 - e) * 0.8;
          raiz.scale.setScalar(0.85 + 0.15 * e);
          giroG.rotation.set(0.04 + giro.pitch, giro.yaw + extra - (1 - e) * 2.2, p.mov ? Math.sin(tempo * 0.8) * 0.02 : 0);
          chao.material.opacity = 0.5 * e * (1 - flutua * 2);
          const cam = p.camera, tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
          const D = Math.max(1.55 / tanH, (ALTURA * proporcao * 0.5 + 0.35) / (tanH * cam.aspect));
          cam.position.set(0, 0.25, D);
          cam.lookAt(0, -0.05, 0);
        },
      };
    },
  });
})();
