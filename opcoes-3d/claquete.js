// Esboço: claquete que gira com o mouse; no clique, bate, a lousa mostra uma categoria de vídeo
// e a capa de um vídeo dela aparece ao lado. Categorias, vídeos e capas vêm de dados/portfolio.js.
(function () {
  'use strict';
  const H = window.HGM3D;
  const L = 3.0, AL = 2.05, PE = 0.09, AH = 0.34; // lousa e hastes
  const ABERTA = 0.36;
  const YAW_BASE = -0.38;

  function lerCategorias() {
    const area = (window.HGM_PORTFOLIO.areas || []).find((a) => a.id === 'audiovisual');
    if (!area) return { nome: '', cats: [] };
    const cats = area.categorias
      .filter((c) => c.projetos && c.projetos.some((v) => v.capa))
      .map((c) => ({
        id: c.id,
        nome: c.nome,
        vez: 0,
        videos: c.projetos.filter((v) => v.capa).map((v) => ({ nome: v.nome, capa: '../' + v.capa.src, link: '../projetos.html?area=audiovisual&categoria=' + encodeURIComponent(c.id) + '&projeto=' + encodeURIComponent(v.id) })),
      }));
    return { nome: area.nome, cats };
  }

  function listras(g, l, a) {
    g.fillStyle = '#0b0b0b';
    g.fillRect(0, 0, l, a);
    g.fillStyle = '#f2f2f2';
    const larg = a * 0.9, inclina = a * 0.55;
    for (let x = -a; x < l + a; x += larg * 2) {
      g.beginPath();
      g.moveTo(x + inclina, 0);
      g.lineTo(x + inclina + larg, 0);
      g.lineTo(x + larg, a);
      g.lineTo(x, a);
      g.fill();
    }
  }

  function quebrar(g, texto, max) {
    const linhas = [];
    let atual = '';
    texto.split(' ').forEach((p) => {
      const t = atual ? atual + ' ' + p : p;
      if (g.measureText(t).width > max && atual) {
        linhas.push(atual);
        atual = p;
      } else atual = t;
    });
    if (atual) linhas.push(atual);
    return linhas;
  }

  // A lousa: marca no alto, categoria no meio, quantos vídeos e a tomada embaixo.
  function desenharLousa(g, l, a, d) {
    g.fillStyle = '#101010';
    g.fillRect(0, 0, l, a);
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 4;
    const m = 34;
    g.strokeRect(m, m, l - 2 * m, a - 2 * m);
    const y1 = m + 104, y2 = a - m - 128;
    g.beginPath();
    g.moveTo(m, y1);
    g.lineTo(l - m, y1);
    g.moveTo(m, y2);
    g.lineTo(l - m, y2);
    g.moveTo(l / 2, y2);
    g.lineTo(l / 2, a - m);
    g.stroke();
    if ('fontStretch' in g) g.fontStretch = 'condensed';
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.font = 'italic 760 64px "Saira Italico", "Saira", sans-serif';
    g.fillText('AGÊNCIA HGM', m + 28, m + 54);
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = '600 30px "Saira", sans-serif';
    g.fillText(d.area.toUpperCase(), l - m - 28, m + 56);
    g.textAlign = 'left';
    g.fillText(d.rotulo, m + 28, y1 + 44);
    g.fillStyle = '#fff';
    g.font = 'italic 760 112px "Saira Italico", "Saira", sans-serif';
    const linhas = quebrar(g, d.titulo, l - 2 * m - 56).slice(0, 2);
    const meio = (y1 + 70 + y2) / 2;
    linhas.forEach((t, i) => g.fillText(t, m + 28, meio + (i - (linhas.length - 1) / 2) * 108));
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.font = '600 30px "Saira", sans-serif';
    g.fillText('VÍDEOS', m + 28, y2 + 40);
    g.fillText('TOMADA', l / 2 + 28, y2 + 40);
    g.fillStyle = '#fff';
    g.font = 'italic 760 72px "Saira Italico", "Saira", sans-serif';
    g.fillText(String(d.videos), m + 28, y2 + 92);
    g.fillText(String(d.tomada), l / 2 + 28, y2 + 92);
  }

  H.registrar('claquete', {
    fov: 30,
    preparar() {
      const d = lerCategorias();
      if (!d.cats.length) throw new Error('sem vídeos');
      const fontes = document.fonts ? Promise.all([document.fonts.load('italic 760 100px "Saira Italico"'), document.fonts.load('600 30px "Saira"')]).catch(() => null) : null;
      return Promise.resolve(fontes).then(() => d);
    },
    montar(p, dados) {
      const THREE = p.THREE;
      const cena = p.cena;
      p.renderer.toneMappingExposure = 1.05;
      const chave = new THREE.DirectionalLight(0xffffff, 1.2);
      chave.position.set(-3, 5, 5);
      const recorte = new THREE.DirectionalLight(0xffffff, 0.9);
      recorte.position.set(4, 2, -4);
      cena.add(chave, recorte, new THREE.AmbientLight(0xffffff, 0.18));

      const aniso = Math.min(8, p.renderer.capabilities.getMaxAnisotropy());
      const lousaTela = document.createElement('canvas');
      lousaTela.width = 1024;
      lousaTela.height = Math.round(1024 * AL / L);
      const lousaTex = new THREE.CanvasTexture(lousaTela);
      lousaTex.encoding = THREE.sRGBEncoding;
      lousaTex.anisotropy = aniso;
      const listrasTex = new THREE.CanvasTexture(H.tela(1024, 116, listras));
      listrasTex.encoding = THREE.sRGBEncoding;
      listrasTex.anisotropy = aniso;

      const preto = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.38, metalness: 0.1 });
      const lousaMat = new THREE.MeshStandardMaterial({ map: lousaTex, roughness: 0.55, metalness: 0, envMapIntensity: 0.6 });
      const listrasMat = new THREE.MeshStandardMaterial({ map: listrasTex, roughness: 0.3, metalness: 0.05 });
      const metal = new THREE.MeshStandardMaterial({ color: 0xb8bbbf, roughness: 0.25, metalness: 1 });

      const raiz = new THREE.Group();
      const giroG = new THREE.Group();
      raiz.add(giroG);
      cena.add(raiz);
      const modelo = new THREE.Group();
      modelo.position.y = -0.85;
      giroG.add(modelo);

      const lousa = new THREE.Mesh(new THREE.BoxGeometry(L, AL, PE), [preto, preto, preto, preto, lousaMat, preto]);
      modelo.add(lousa);
      const hasteGeo = new THREE.BoxGeometry(L, AH, PE * 1.25);
      const haste = new THREE.Mesh(hasteGeo, [preto, preto, preto, preto, listrasMat, listrasMat]);
      haste.position.y = AL / 2 + AH / 2 + 0.01;
      modelo.add(haste);
      // A haste de cima gira na dobradiça da esquerda.
      const braco = new THREE.Group();
      braco.position.set(-L / 2, AL / 2 + AH + 0.02, 0);
      modelo.add(braco);
      const hasteCima = new THREE.Mesh(hasteGeo, [preto, preto, preto, preto, listrasMat, listrasMat]);
      hasteCima.position.set(L / 2, AH / 2, 0);
      braco.add(hasteCima);
      const dobradica = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, PE * 1.6, 20), metal);
      dobradica.rotation.x = Math.PI / 2;
      dobradica.position.set(-L / 2 + 0.02, AL / 2 + AH + 0.02, 0);
      modelo.add(dobradica);

      const chao = H.sombra(THREE, 4.6, 1.3);
      chao.position.y = -AL / 2 - 1.05;
      cena.add(chao);

      // Capa e clarão sobre a cena.
      const clarao = document.createElement('div');
      clarao.className = 'clarao';
      p.tela.appendChild(clarao);
      let capa = null;

      const total = dados.cats.reduce((s, c) => s + c.videos.length, 0);
      let tomada = 0, vez = 0;
      function lousaInicial() {
        desenharLousa(lousaTela.getContext('2d'), lousaTela.width, lousaTela.height, { area: dados.nome, rotulo: 'CLIQUE PARA BATER', titulo: dados.nome, videos: total, tomada: 0 });
        lousaTex.needsUpdate = true;
      }
      lousaInicial();

      function mostrar() {
        const cat = dados.cats[vez++ % dados.cats.length];
        const v = cat.videos[cat.vez++ % cat.videos.length];
        tomada++;
        desenharLousa(lousaTela.getContext('2d'), lousaTela.width, lousaTela.height, { area: dados.nome, rotulo: 'CATEGORIA', titulo: cat.nome, videos: cat.videos.length, tomada });
        lousaTex.needsUpdate = true;
        if (capa) {
          const velha = capa;
          if (p.mov) {
            velha.classList.add('capa-video--sai');
            setTimeout(() => velha.remove(), 450);
          } else velha.remove();
        }
        const a = (capa = document.createElement('a'));
        a.className = 'capa-video' + (p.mov ? ' capa-video--entra' : '');
        a.href = v.link;
        a.style.setProperty('--giro', (Math.random() * 6 - 2).toFixed(1) + 'deg');
        a.innerHTML = '<img alt="" decoding="async"><span></span>';
        a.querySelector('img').src = v.capa;
        a.querySelector('span').textContent = v.nome;
        a.setAttribute('aria-label', v.nome + ', ' + cat.nome + ': ver o vídeo');
        a.addEventListener('pointerdown', (e) => e.stopPropagation());
        p.tela.appendChild(a);
        p.anunciar(cat.nome + ': ' + v.nome + '.');
      }

      const giro = new H.Giro({ auto: 0.22, espera: 3500, pitchMin: -0.4, pitchMax: 0.5 });
      let tempo = 0, entrada = p.mov ? 0 : 1, batida = null, desloca = 0, hover = false;

      function bater() {
        giro.mexeu();
        if (!p.mov) return mostrar();
        if (batida && batida.t < 0.35) return;
        batida = { t: 0, mostrou: false };
        // De costas ou muito de lado, vira para a frente antes de bater.
        const y = giro.yaw - Math.round(giro.yaw / (2 * Math.PI)) * 2 * Math.PI;
        if (Math.abs(y + YAW_BASE) > 1.1 || Math.abs(giro.pitch) > 0.35) {
          giro.vYaw = giro.vPitch = 0;
          batida.t = -0.4;
          batida.volta = { yaw: giro.yaw, pitch: giro.pitch, para: giro.yaw - y };
        }
      }

      const tocaClaquete = (pt) => !!p.tocar(pt, [modelo]);

      return {
        arrastar(dx, dy, dt) {
          giro.arrastar(dx, dy, dt);
        },
        soltar(parado) {
          giro.soltar(parado);
        },
        clicar(pt) {
          if (tocaClaquete(pt)) bater();
        },
        acionar: bater,
        mover(pt) {
          hover = tocaClaquete(pt);
          return hover;
        },
        sair() {
          hover = false;
        },
        quadro(dt) {
          tempo += dt;
          if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.4);
          giro.passo(dt, p.mov, hover);
          let angulo = ABERTA, tranco = 0;
          if (batida) {
            const t = (batida.t += dt);
            if (batida.volta && t <= 0) {
              const v = batida.volta, k = 1 - Math.pow(-t / 0.4, 3);
              giro.yaw = v.yaw + (v.para - v.yaw) * k;
              giro.pitch = v.pitch * (1 - k);
              giro.mexeu();
            }
            // Fecha rápido, bate, e abre devagar.
            if (t < 0) angulo = ABERTA;
            else if (t < 0.12) angulo = ABERTA * (1 - Math.pow(t / 0.12, 2));
            else if (t < 0.6) angulo = 0;
            else angulo = ABERTA * (1 - Math.pow(1 - Math.min(1, (t - 0.6) / 0.7), 3));
            if (t >= 0.12) {
              const s = t - 0.12;
              tranco = Math.exp(-s * 9) * Math.sin(s * 42) * 0.035;
              if (!batida.mostrou) {
                batida.mostrou = true;
                mostrar();
                clarao.animate && clarao.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
              }
            }
            if (t > 1.4) batida = null;
          } else if (p.mov) {
            angulo += Math.sin(tempo * 1.6) * 0.02;
          }
          braco.rotation.z = angulo;
          const e = 1 - Math.pow(1 - entrada, 3);
          const flutua = p.mov ? Math.sin(tempo * 1.1) * 0.06 : 0;
          raiz.position.y = flutua - (1 - e) * 1;
          raiz.scale.setScalar(0.85 + 0.15 * e);
          raiz.rotation.z = tranco + (p.mov ? Math.sin(tempo * 0.7) * 0.02 : 0);
          giroG.rotation.set(0.1 + giro.pitch + tranco * 0.5, YAW_BASE + giro.yaw - (1 - e) * 2, 0);
          chao.material.opacity = 0.5 * e * (1 - flutua * 1.5);

          // Com capa na tela, a claquete abre espaço.
          const alvoD = capa ? 1 : 0;
          desloca += (alvoD - desloca) * (p.mov ? 1 - Math.exp(-dt * 4) : 1);
          const cam = p.camera, tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
          const largo = cam.aspect > 1.1;
          const D = Math.max(2.2 / tanH, (L * 0.5 + 0.55) / (tanH * cam.aspect * (largo ? 1 - 0.3 * desloca : 1)));
          cam.position.set(0, 0.35, D);
          cam.lookAt(0, 0, 0);
          const dx = largo ? desloca * 0.16 * p.largura : 0, dy = largo ? 0 : desloca * 0.12 * p.altura;
          cam.setViewOffset(p.largura, p.altura, dx, dy, p.largura, p.altura);
        },
      };
    },
  });
})();
