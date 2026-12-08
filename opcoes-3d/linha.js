// Esboço: os vídeos viram blocos numa linha do tempo de editor. O arrasto passa por eles;
// o bloco embaixo da agulha sobe e o monitor mostra a capa real. Vídeos e capas vêm de dados/portfolio.js.
(function () {
  'use strict';
  const H = window.HGM3D;
  const CW = 1.5, VAO = 0.07, VAO_CAT = 0.34; // largura de cada bloco e os vãos
  const ALT = 0.15, FUNDO = 0.72; // altura e profundidade do bloco
  const Z_CAT = -0.78, Z_REGUA = -1.32;

  function lerVideos() {
    const area = (window.HGM_PORTFOLIO.areas || []).find((a) => a.id === 'audiovisual');
    const miniaturas = {};
    (window.HGM_OPCOES_3D.capas || []).forEach((c) => (miniaturas[c.categoria + '/' + c.id] = c.img));
    const cats = [], videos = [];
    let x = 0;
    (area ? area.categorias : []).forEach((c) => {
      const lista = c.projetos.filter((v) => v.capa && miniaturas[c.id + '/' + v.id]);
      if (!lista.length) return;
      const ini = x;
      lista.forEach((v) => {
        videos.push({ nome: v.nome, cat: c.nome, x0: x, x1: x + CW, mini: miniaturas[c.id + '/' + v.id], capa: '../' + v.capa.src, link: '../projetos.html?area=audiovisual&categoria=' + encodeURIComponent(c.id) + '&projeto=' + encodeURIComponent(v.id) });
        x += CW + VAO;
      });
      cats.push({ nome: c.nome, x0: ini, x1: x - VAO });
      x += VAO_CAT - VAO;
    });
    return { cats, videos, fim: x - VAO_CAT };
  }

  // Face de cima do bloco: nome do vídeo numa faixa e a capa repetida como quadros de filme.
  function faceDoBloco(img, nome) {
    return H.tela(512, 246, (g, l, a) => {
      g.fillStyle = '#1b1b1b';
      g.fillRect(0, 0, l, a);
      const faixa = 46, n = 3, q = (l - 8) / n;
      for (let i = 0; i < n; i++) {
        const fl = q - 4, fa = a - faixa - 8;
        const s = Math.min(img.width / fl, img.height / fa);
        const sl = fl * s, sa = fa * s;
        g.drawImage(img, (img.width - sl) / 2, (img.height - sa) / 2, sl, sa, 4 + i * q + 2, faixa + 4, fl, fa);
      }
      g.fillStyle = '#ededed';
      g.fillRect(0, 0, l, faixa);
      g.fillStyle = '#111';
      g.font = '600 26px "Saira", sans-serif';
      g.textBaseline = 'middle';
      let t = nome;
      while (g.measureText(t).width > l - 28 && t.length > 4) t = t.slice(0, -2);
      if (t !== nome) t = t.replace(/\s*\S?$/, '') + '…';
      g.fillText(t, 14, faixa / 2 + 1);
    });
  }

  function faixaDaCategoria(nome, comprimento) {
    const l = Math.round(comprimento * 340);
    return H.tela(l, 144, (g, w, a) => {
      g.fillStyle = '#b4b4b4';
      g.fillRect(0, 0, w, a);
      g.fillStyle = '#0d0d0d';
      if ('fontStretch' in g) g.fontStretch = 'condensed';
      const t = nome.toUpperCase();
      let tam = 84;
      g.font = 'italic 760 ' + tam + 'px "Saira Italico", "Saira", sans-serif';
      const cabe = (w - 48) / g.measureText(t).width;
      if (cabe < 1) g.font = 'italic 760 ' + Math.floor(tam * cabe) + 'px "Saira Italico", "Saira", sans-serif';
      g.textBaseline = 'middle';
      g.fillText(t, 24, a / 2 + 3);
    });
  }

  function regua(g, l, a) {
    g.fillStyle = '#141414';
    g.fillRect(0, 0, l, a);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 8; i++) {
      const x = (i / 8) * l;
      const alto = i === 0 ? a * 0.7 : i === 4 ? a * 0.45 : a * 0.25;
      g.fillRect(x, a - alto, 3, alto);
    }
  }

  H.registrar('linha', {
    dados: ['dados/capas.js'],
    fov: 32,
    preparar() {
      const d = lerVideos();
      if (!d.videos.length) throw new Error('sem vídeos');
      const fontes = document.fonts ? Promise.all([document.fonts.load('italic 760 46px "Saira Italico"'), document.fonts.load('600 26px "Saira"')]).catch(() => null) : null;
      return Promise.all([fontes].concat(d.videos.map((v) => H.abrirImagem(v.mini).then((im) => (v.img = im))))).then(() => d);
    },
    montar(p, d) {
      const THREE = p.THREE;
      const cena = p.cena;
      p.renderer.toneMappingExposure = 1;
      // Sem o reflexo de estúdio: aqui ele clareia demais as superfícies escuras.
      cena.environment = null;
      const chave = new THREE.DirectionalLight(0xffffff, 0.8);
      chave.position.set(-2, 6, 4);
      cena.add(chave, new THREE.HemisphereLight(0xffffff, 0x202020, 0.4));
      const aniso = Math.min(8, p.renderer.capabilities.getMaxAnisotropy());
      const textura = (c, rep) => {
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = aniso;
        if (rep) {
          t.wrapS = THREE.RepeatWrapping;
          t.repeat.set(rep, 1);
        }
        return t;
      };

      const trilho = new THREE.Group();
      cena.add(trilho);
      const ini = -2.5, fim = d.fim + 2.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(fim - ini, 0.06, 2.6), new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 0.8 }));
      base.position.set((ini + fim) / 2, -0.03, -0.45);
      trilho.add(base);
      // Raias das trilhas.
      const raiaMat = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.7 });
      [[0, FUNDO + 0.08], [Z_CAT, 0.5]].forEach(([z, f]) => {
        const r = new THREE.Mesh(new THREE.BoxGeometry(fim - ini, 0.01, f), raiaMat);
        r.position.set((ini + fim) / 2, 0.005, z);
        trilho.add(r);
      });
      const reguaM = new THREE.Mesh(new THREE.BoxGeometry(fim - ini, 0.02, 0.32), [raiaMat, raiaMat, new THREE.MeshStandardMaterial({ map: textura(H.tela(512, 64, regua), (fim - ini) / 1.2), roughness: 0.7 }), raiaMat, raiaMat, raiaMat]);
      reguaM.position.set((ini + fim) / 2, 0.01, Z_REGUA);
      trilho.add(reguaM);

      const ladoMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.5 });
      const frenteMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.45 });
      const blocos = d.videos.map((v) => {
        const topo = new THREE.MeshStandardMaterial({ map: textura(faceDoBloco(v.img, v.nome)), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.3 });
        topo.emissiveMap = topo.map;
        const m = new THREE.Mesh(new THREE.BoxGeometry(CW, ALT, FUNDO), [ladoMat, ladoMat, topo, ladoMat, frenteMat, ladoMat]);
        m.position.set(v.x0 + CW / 2, ALT / 2 + 0.01, 0);
        m.userData.v = v;
        trilho.add(m);
        return { m, v, topo, sobe: 0, vsobe: 0 };
      });
      d.cats.forEach((c) => {
        const comp = c.x1 - c.x0;
        const mat = new THREE.MeshStandardMaterial({ map: textura(faixaDaCategoria(c.nome, comp)), roughness: 0.6 });
        const m = new THREE.Mesh(new THREE.BoxGeometry(comp, 0.08, 0.42), [ladoMat, ladoMat, mat, ladoMat, ladoMat, ladoMat]);
        m.position.set(c.x0 + comp / 2, 0.05, Z_CAT);
        trilho.add(m);
      });

      // Agulha: fica parada no meio; a linha corre embaixo dela.
      const agulhaMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const agulha = new THREE.Group();
      const haste = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 2.1), agulhaMat);
      haste.position.set(0, ALT + 0.2, -0.55);
      const cabeca = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 4), agulhaMat);
      cabeca.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
      cabeca.position.set(0, ALT + 0.2, Z_REGUA - 0.08);
      const fio = new THREE.Mesh(new THREE.BoxGeometry(0.012, ALT + 0.2, 0.012), agulhaMat);
      fio.position.set(0, (ALT + 0.2) / 2, 0.45);
      agulha.add(haste, cabeca, fio);
      cena.add(agulha);

      // Monitor com a capa real do trecho embaixo da agulha.
      const monitor = document.createElement('a');
      monitor.className = 'monitor';
      monitor.innerHTML = '<span class="monitor-tela"><img alt="" decoding="async"></span><span class="monitor-nome"></span><span class="monitor-cat"></span>';
      monitor.addEventListener('pointerdown', (e) => e.stopPropagation());
      p.tela.appendChild(monitor);
      const monTela = monitor.querySelector('.monitor-tela'), monImg = monitor.querySelector('img');

      const centro = (i) => (d.videos[i].x0 + d.videos[i].x1) / 2;
      const maisPerto = (x) => d.videos.reduce((m, v, i) => (Math.abs(centro(i) - x) < Math.abs(centro(m) - x) ? i : m), 0);
      let pos = centro(0) - 3, alvo = centro(0), vel = 0, arrastando = false, ultima = performance.now() - 1500, atual = -1, hover = null, tempo = 0;
      let porPx = 0.01;

      function mostrar(i) {
        atual = i;
        const v = d.videos[i];
        monitor.href = v.link;
        monitor.setAttribute('aria-label', v.nome + ', ' + v.cat + ': ver o vídeo');
        monTela.style.background = 'url("' + v.mini + '") center / cover';
        monImg.style.opacity = 0;
        monImg.onload = () => (monImg.style.opacity = 1);
        monImg.src = v.capa;
        monitor.querySelector('.monitor-nome').textContent = v.nome;
        monitor.querySelector('.monitor-cat').textContent = v.cat;
        p.anunciar(v.nome + ', ' + v.cat + '.');
      }

      // Vale o bloco da coluna tocada, não só o bloco em si: fica mais fácil acertar.
      const tocarBloco = (pt) => {
        const h = p.tocar(pt, trilho.children);
        if (!h) return -1;
        const x = h.point.x - trilho.position.x, i = maisPerto(x);
        return Math.abs(centro(i) - x) < CW / 2 + VAO ? i : -1;
      };

      return {
        apertar() {
          vel = 0;
          ultima = performance.now();
        },
        arrastar(dx, dy, dt) {
          arrastando = true;
          const passo = -dx * porPx;
          pos = H.limitar(pos + passo, centro(0) - 0.6, centro(d.videos.length - 1) + 0.6);
          alvo = pos;
          vel = vel * 0.5 + (passo / dt) * 0.5;
          ultima = performance.now();
        },
        soltar(parado) {
          arrastando = false;
          if (parado) vel = 0;
          // Solta perto de um bloco: encaixa no meio dele.
          alvo = centro(maisPerto(pos + (p.mov ? vel * 0.3 : 0)));
          vel = 0;
          ultima = performance.now();
        },
        clicar(pt) {
          const i = tocarBloco(pt);
          if (i >= 0) {
            alvo = centro(i);
            ultima = performance.now();
          }
        },
        acionar() {
          alvo = centro((maisPerto(alvo) + 1) % d.videos.length);
          ultima = performance.now();
        },
        mover(pt, arr) {
          hover = arr ? -1 : tocarBloco(pt);
          return hover >= 0;
        },
        sair() {
          hover = -1;
        },
        quadro(dt) {
          tempo += dt;
          // Ninguém mexe: a linha toca sozinha e volta ao começo no fim.
          if (p.mov && !arrastando && performance.now() - ultima > 2600) {
            alvo += dt * 0.55;
            if (alvo > centro(d.videos.length - 1) + 0.4) {
              alvo = centro(0);
              ultima = performance.now() - 1400;
            }
          }
          if (!arrastando) pos += (alvo - pos) * (p.mov ? 1 - Math.exp(-dt * 5) : 1);
          trilho.position.x = -pos;
          const i = maisPerto(pos);
          if (i !== atual && Math.abs(centro(i) - pos) < CW / 2) mostrar(i);
          blocos.forEach((b, j) => {
            const sobeAlvo = j === atual ? 0.16 : j === hover ? 0.06 : 0;
            if (p.mov) {
              b.vsobe += ((sobeAlvo - b.sobe) * 90 - b.vsobe * 12) * dt;
              b.sobe += b.vsobe * dt;
            } else b.sobe = sobeAlvo;
            b.m.position.y = ALT / 2 + 0.01 + b.sobe;
            b.topo.emissiveIntensity = j === atual ? 0.55 : 0.3;
          });
          agulha.position.y = p.mov ? Math.sin(tempo * 3) * 0.004 : 0;

          const cam = p.camera, largo = cam.aspect > 1.1;
          const tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
          const meiaLarg = largo ? 2.1 : 1.5;
          const dist = Math.max(meiaLarg / (tanH * cam.aspect), 2.2 / tanH);
          cam.position.set(0, dist * 0.78, dist * 0.62);
          cam.lookAt(0, 0, -0.35);
          // Quanto a linha anda por pixel arrastado, na distância da agulha.
          porPx = (2 * cam.position.length() * tanH * cam.aspect) / p.largura;
          // No computador, a linha fica à esquerda do monitor.
          cam.setViewOffset(p.largura, p.altura, largo ? 0.1 * p.largura : 0, largo ? 0 : -0.2 * p.altura, p.largura, p.altura);
        },
      };
    },
  });
})();
