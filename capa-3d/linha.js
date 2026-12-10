// Linha do tempo de edição, na capa do Audiovisual: os vídeos viram blocos; o arrasto passa por eles, o bloco embaixo da
// agulha sobe e o monitor mostra a capa, o nome e a categoria, com o link para a página do vídeo.
// Os vídeos e as capas vêm de dados/portfolio.js. A capa só entra no bloco 3D quando o navegador deixa (no site publicado);
// por file:// ele barra imagem de arquivo no 3D, e o bloco fica só com o nome. Na versão leve, os blocos são uma faixa que desliza.
(function () {
  'use strict';
  const H = window.HGM3D;
  const CW = 1.5, VAO = 0.07, VAO_CAT = 0.34; // largura de cada bloco e os vãos
  const ALT = 0.15, FUNDO = 0.72; // altura e profundidade do bloco
  const Z_CAT = -0.78, Z_REGUA = -1.32;

  const TEXTO = {
    rotulo: 'Linha do tempo de edição em 3D. Use as setas para os lados para passar pelos vídeos.',
    descricao: 'Os vídeos de Audiovisual da Agência HGM como blocos numa linha do tempo de edição; o monitor mostra o vídeo embaixo da agulha.',
    dica: 'Arraste para os lados para passar pelos vídeos · clique num bloco para ir até ele',
    ver: 'Ver o vídeo',
    anterior: 'Vídeo anterior',
    proximo: 'Próximo vídeo',
    atual: (v) => v.nome + ', ' + v.cat + '.',
  };
  const PLAY = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6 4.5v11l9-5.5z"/></svg>';
  const SETA = (d) => '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="' + d + '"/></svg>';

  function ler() {
    const dados = window.HGM_PORTFOLIO;
    const area = dados && (dados.areas || []).find((a) => a.id === 'audiovisual');
    const cats = [], videos = [];
    let x = 0;
    (area ? area.categorias : []).forEach((c) => {
      const lista = (c.projetos || []).filter((v) => v.capa);
      if (!lista.length) return;
      const ini = x;
      lista.forEach((v) => {
        videos.push({
          nome: v.nome, cat: c.nome, x0: x, x1: x + CW, capa: v.capa.m || v.capa.src, // 800 px basta na textura e nas miniaturas
          link: 'projetos.html?area=audiovisual&categoria=' + encodeURIComponent(c.id) + '&projeto=' + encodeURIComponent(v.id),
        });
        x += CW + VAO;
      });
      cats.push({ nome: c.nome, x0: ini, x1: x - VAO });
      x += VAO_CAT - VAO;
    });
    return videos.length ? { cats, videos, fim: x - VAO_CAT } : null;
  }

  // Monitor com a capa do vídeo atual. O link acessível é o botão "Ver o vídeo"; o monitor só repete o clique.
  function monitor(pai) {
    const a = H.criar('a', 'linha-monitor', pai);
    a.tabIndex = -1;
    a.setAttribute('aria-hidden', 'true');
    a.innerHTML = '<span class="linha-monitor-tela"><img alt="" decoding="async"></span><span class="linha-monitor-nome"></span><span class="linha-monitor-cat"></span>';
    const img = a.querySelector('img'), nome = a.querySelector('.linha-monitor-nome'), cat = a.querySelector('.linha-monitor-cat');
    return {
      el: a,
      mostrar(v) {
        a.href = v.link;
        img.src = v.capa;
        nome.textContent = v.nome;
        cat.textContent = v.cat;
      },
    };
  }

  function controles(o) {
    const d = o.dados;
    const acoes = H.criar('div', 'objeto-acoes', o.rodape);
    const ver = H.criar('a', 'botao objeto-botao', acoes);
    ver.innerHTML = PLAY + '<span>' + TEXTO.ver + '</span>';
    const seta = (rotulo, desenho, acao) => {
      const b = H.criar('button', 'objeto-seta', acoes);
      b.type = 'button';
      b.setAttribute('aria-label', rotulo);
      b.innerHTML = SETA(desenho);
      b.addEventListener('click', () => o.acao(acao));
    };
    seta(TEXTO.anterior, 'M12 5l-5 5 5 5', 'anterior');
    seta(TEXTO.proximo, 'M8 5l5 5-5 5', 'proximo');
    // As categorias já estão nas faixas da linha e na galeria logo abaixo: aqui, só o vídeo atual e as setas.
    const atualizar = (i) => {
      const v = d.videos[i];
      ver.href = v.link;
      ver.setAttribute('aria-label', TEXTO.ver + ': ' + v.nome);
    };
    atualizar(0);
    return { atualizar };
  }

  // ---------- versão leve ----------

  function leve(o) {
    const d = o.dados;
    const n = d.videos.length;
    const caixa = H.criar('div', 'linha-leve', o.palco);
    const mon = monitor(caixa);
    const faixa = H.criar('div', 'linha-leve-faixa', caixa);
    faixa.setAttribute('aria-hidden', 'true');
    const trilho = H.criar('div', 'linha-leve-trilho', faixa);
    H.criar('i', 'linha-leve-agulha', faixa);
    let atual = -1, espera = 0;

    const blocos = d.videos.map((v, i) => {
      const b = H.criar('button', 'linha-leve-bloco', trilho);
      b.type = 'button';
      b.tabIndex = -1;
      b.innerHTML = '<img alt="" loading="lazy" decoding="async" src="' + v.capa + '"><span></span>';
      b.querySelector('span').textContent = v.nome;
      b.addEventListener('click', () => ir(i));
      return b;
    });

    function mostrar(i, anunciar) {
      if (i === atual) return;
      atual = i;
      const v = d.videos[i];
      mon.mostrar(v);
      blocos.forEach((b, k) => b.classList.toggle('linha-leve-bloco--atual', k === i));
      o.mudou(i);
      if (anunciar) o.anunciar(TEXTO.atual(v));
    }

    function ir(i, anunciar) {
      const b = blocos[i];
      trilho.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - trilho.clientWidth / 2, behavior: o.mov ? 'smooth' : 'auto' });
      mostrar(i, anunciar !== false);
    }

    // Parou de deslizar: vale o bloco embaixo da agulha.
    trilho.addEventListener('scroll', () => {
      clearTimeout(espera);
      espera = setTimeout(() => {
        const meio = trilho.scrollLeft + trilho.clientWidth / 2;
        const i = blocos.reduce((m, b, k) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - meio) < Math.abs(blocos[m].offsetLeft + blocos[m].offsetWidth / 2 - meio) ? k : m), 0);
        mostrar(i, true);
      }, 140);
    }, { passive: true });

    mostrar(0, false);
    return {
      anterior: () => ir((atual - 1 + n) % n),
      proximo: () => ir((atual + 1) % n),
    };
  }

  // ---------- 3D ----------

  // A capa só entra no 3D se o navegador deixar ler a imagem; senão, null e o bloco fica sem ela.
  // Baixar como blob e decodificar com createImageBitmap tira a decodificação da thread principal (no celular, 60 ms por capa).
  function imagemLivre(src) {
    // Por file:// o fetch não existe e a imagem já cai no caminho antigo (a capa fica de fora, como antes).
    if (window.fetch && window.createImageBitmap && location.protocol !== 'file:') {
      return fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('capa')))).then((b) => createImageBitmap(b)).catch(() => null);
    }
    return new Promise((ok) => {
      const i = new Image();
      i.decoding = 'async';
      i.onload = () => {
        try {
          H.tela(1, 1, (g) => g.drawImage(i, 0, 0, 1, 1)).getContext('2d').getImageData(0, 0, 1, 1);
          ok(i);
        } catch (e) {
          ok(null);
        }
      };
      i.onerror = () => ok(null);
      i.src = src;
    });
  }

  // Face de cima do bloco: nome do vídeo numa faixa e a capa repetida como quadros de filme.
  function faceDoBloco(img, nome) {
    return H.tela(512, 246, (g, l, a) => {
      g.fillStyle = '#1b1b1b';
      g.fillRect(0, 0, l, a);
      const faixa = 46, n = 3, q = (l - 8) / n;
      for (let i = 0; i < n; i++) {
        const fl = q - 4, fa = a - faixa - 8, x = 4 + i * q + 2, y = faixa + 4;
        if (img) {
          const s = Math.min(img.width / fl, img.height / fa);
          const sl = fl * s, sa = fa * s;
          g.drawImage(img, (img.width - sl) / 2, (img.height - sa) / 2, sl, sa, x, y, fl, fa);
        } else {
          // Sem a capa: quadros vazios com o sinal de play.
          g.fillStyle = '#2a2a2a';
          g.fillRect(x, y, fl, fa);
          g.fillStyle = '#5c5c5c';
          g.beginPath();
          g.moveTo(x + fl / 2 - 14, y + fa / 2 - 18);
          g.lineTo(x + fl / 2 + 18, y + fa / 2);
          g.lineTo(x + fl / 2 - 14, y + fa / 2 + 18);
          g.fill();
        }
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
    return H.tela(Math.round(comprimento * 340), 144, (g, w, a) => {
      g.fillStyle = '#b4b4b4';
      g.fillRect(0, 0, w, a);
      g.fillStyle = '#0d0d0d';
      if ('fontStretch' in g) g.fontStretch = 'condensed';
      const t = nome.toUpperCase();
      g.font = '760 84px "Saira", sans-serif';
      const cabe = (w - 48) / g.measureText(t).width;
      if (cabe < 1) g.font = '760 ' + Math.floor(84 * cabe) + 'px "Saira", sans-serif';
      g.textBaseline = 'middle';
      g.fillText(t, 24, a / 2 + 3);
    });
  }

  function regua(g, l, a) {
    g.fillStyle = '#141414';
    g.fillRect(0, 0, l, a);
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 8; i++) {
      const alto = i === 0 ? a * 0.7 : i === 4 ? a * 0.45 : a * 0.25;
      g.fillRect((i / 8) * l, a - alto, 3, alto);
    }
  }

  function preparar3d(o) {
    const d = o.dados;
    const fontes = document.fonts ? Promise.all([document.fonts.load('760 46px "Saira"'), document.fonts.load('600 26px "Saira"')]).catch(() => null) : null;
    return Promise.all([fontes].concat(d.videos.map((v) => imagemLivre(v.capa)))).then((r) => r.slice(1));
  }

  async function montar(o, imagens) {
    const THREE = o.THREE;
    const d = o.dados;
    const n = d.videos.length;
    const cena = o.cena3d;
    o.renderer.toneMappingExposure = 1;
    const chave = new THREE.DirectionalLight(0xffffff, 0.8);
    chave.position.set(-2, 6, 4);
    cena.add(chave, new THREE.HemisphereLight(0xffffff, 0x202020, 0.4));
    const aniso = Math.min(8, o.renderer.capabilities.getMaxAnisotropy());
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

    // Só os blocos, as faixas das categorias e a régua: sem a mesa embaixo, a linha fica direto sobre a página.
    const trilho = new THREE.Group();
    cena.add(trilho);
    const ini = -2.5, fim = d.fim + 2.5;
    const escuro = new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 0.7 });
    const reguaM = new THREE.Mesh(new THREE.BoxGeometry(fim - ini, 0.02, 0.32), [escuro, escuro, new THREE.MeshStandardMaterial({ map: textura(H.tela(512, 64, regua), (fim - ini) / 1.2), roughness: 0.7 }), escuro, escuro, escuro]);
    reguaM.position.set((ini + fim) / 2, 0.01, Z_REGUA);
    trilho.add(reguaM);

    const ladoMat = new THREE.MeshStandardMaterial({ color: 0x3a3a3a, roughness: 0.5 });
    const frenteMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.45 });
    const blocos = [];
    for (let i = 0; i < n; i++) {
      const v = d.videos[i];
      await H.fatiar();
      const topo = new THREE.MeshStandardMaterial({ map: textura(faceDoBloco(imagens[i], v.nome)), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.3 });
      topo.emissiveMap = topo.map;
      const m = new THREE.Mesh(new THREE.BoxGeometry(CW, ALT, FUNDO), [ladoMat, ladoMat, topo, ladoMat, frenteMat, ladoMat]);
      m.position.set(v.x0 + CW / 2, ALT / 2 + 0.01, 0);
      trilho.add(m);
      blocos.push({ m, topo, sobe: 0, vsobe: 0 });
    }
    for (const c of d.cats) {
      await H.fatiar();
      const comp = c.x1 - c.x0;
      const mat = new THREE.MeshStandardMaterial({ map: textura(faixaDaCategoria(c.nome, comp)), roughness: 0.6 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(comp, 0.08, 0.42), [ladoMat, ladoMat, mat, ladoMat, ladoMat, ladoMat]);
      m.position.set(c.x0 + comp / 2, 0.05, Z_CAT);
      trilho.add(m);
    }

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

    const mon = monitor(o.sobre);
    const centro = (i) => (d.videos[i].x0 + d.videos[i].x1) / 2;
    const maisPerto = (x) => d.videos.reduce((m, v, i) => (Math.abs(centro(i) - x) < Math.abs(centro(m) - x) ? i : m), 0);
    let pos = centro(0) - 3, alvo = centro(0), vel = 0, arrastando = false, ultima = performance.now() - 1500, atual = -1, hover = -1, tempo = 0;
    let porPx = 0.01, reserva = 0, sozinha = true; // a entrada também é sozinha: não anuncia

    function mostrar(i) {
      atual = i;
      const v = d.videos[i];
      mon.mostrar(v);
      o.mudou(i);
      // A linha andando sozinha não anuncia; só o que a pessoa escolheu.
      if (!sozinha) o.anunciar(TEXTO.atual(v));
    }

    function ir(i) {
      alvo = centro(i);
      sozinha = false;
      ultima = performance.now();
    }

    // Vale o bloco da coluna tocada, não só o bloco em si: fica mais fácil acertar.
    const tocarBloco = (pt) => {
      const h = o.tocar(pt, trilho.children);
      if (!h) return -1;
      const x = h.point.x - trilho.position.x, i = maisPerto(x);
      return Math.abs(centro(i) - x) < CW / 2 + VAO ? i : -1;
    };

    // Andando sozinha, conta o vídeo do monitor; escolhido pela pessoa, o destino (dois cliques seguidos andam dois).
    const base = () => (sozinha && atual >= 0 ? atual : maisPerto(alvo));
    const anterior = () => ir((base() - 1 + n) % n);
    const proximo = () => ir((base() + 1) % n);

    return {
      anterior,
      proximo,
      acionar: proximo,
      tecla(k) {
        if (k === 'ArrowLeft') anterior();
        else if (k === 'ArrowRight') proximo();
      },
      apertar() {
        vel = 0;
        sozinha = false;
        ultima = performance.now();
      },
      arrastar(dx, dy, dt) {
        arrastando = true;
        const passo = -dx * porPx;
        pos = H.limitar(pos + passo, centro(0) - 0.6, centro(n - 1) + 0.6);
        alvo = pos;
        vel = vel * 0.5 + (passo / dt) * 0.5;
        ultima = performance.now();
      },
      soltar(parado) {
        arrastando = false;
        // Solta perto de um bloco: encaixa no meio dele, contando o embalo.
        alvo = centro(maisPerto(pos + (parado ? 0 : vel * 0.3)));
        vel = 0;
        ultima = performance.now();
      },
      clicar(pt) {
        const i = tocarBloco(pt);
        if (i >= 0) ir(i);
      },
      mover(pt, arr) {
        hover = arr ? -1 : tocarBloco(pt);
        return hover >= 0;
      },
      sair() {
        hover = -1;
      },
      redimensionar() {
        reserva = mon.el.offsetWidth + 28;
      },
      quadro(dt) {
        tempo += dt;
        // Ninguém mexe: a linha toca sozinha e volta ao começo no fim.
        if (!arrastando && performance.now() - ultima > 2600) {
          sozinha = true;
          alvo += dt * 0.55;
          if (alvo > centro(n - 1) + 0.4) {
            alvo = centro(0);
            ultima = performance.now() - 1400;
          }
        }
        if (!arrastando) pos += (alvo - pos) * (1 - Math.exp(-dt * 5));
        trilho.position.x = -pos;
        const i = maisPerto(pos);
        if (i !== atual && Math.abs(centro(i) - pos) < CW / 2) mostrar(i);
        blocos.forEach((b, j) => {
          const sobeAlvo = j === atual ? 0.16 : j === hover ? 0.06 : 0;
          b.vsobe += ((sobeAlvo - b.sobe) * 90 - b.vsobe * 12) * dt;
          b.sobe += b.vsobe * dt;
          b.m.position.y = ALT / 2 + 0.01 + b.sobe;
          b.topo.emissiveIntensity = j === atual ? 0.55 : 0.3;
        });
        agulha.position.y = Math.sin(tempo * 3) * 0.004;

        const cam = o.camera;
        const tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
        // Distância para a linha caber no lugar da cena, sem a sobra.
        const fh = 1 - (2 * o.sangra) / o.altura, fw = 1 - (2 * o.sangra) / o.largura;
        const dist = Math.max(1.3 / (tanH * cam.aspect * fw), 1 / (tanH * fh));
        cam.position.set(0, dist * 0.78, dist * 0.62);
        cam.lookAt(0, 0, -0.35);
        // Quanto a linha anda por pixel arrastado, na distância da agulha.
        porPx = (2 * cam.position.length() * tanH * cam.aspect) / o.largura;
        // A agulha fica no meio do espaço à esquerda do monitor.
        cam.setViewOffset(o.largura, o.altura, reserva / 2, 0, o.largura, o.altura);
      },
    };
  }

  H.registrar('linha', {
    rotulo: TEXTO.rotulo,
    descricao: TEXTO.descricao,
    dica: TEXTO.dica,
    fov: 32,
    // Sem o reflexo de estúdio: aqui ele clareia demais as superfícies escuras.
    ambiente: false,
    ler,
    controles,
    leve,
    preparar3d,
    montar,
  });
})();
