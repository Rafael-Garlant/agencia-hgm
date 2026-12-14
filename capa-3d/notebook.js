// Notebook em 3D, na capa da página Sites, com um site sendo montado na tela: o endereço é digitado, o esboço dos blocos
// aparece tracejado e cada bloco ganha a forma de verdade, com a seleção e o cursor de um programa de design. Pronto, o
// site fica um tempo na tela e outro começa, com outro layout, outras cores e outra marca. Os sites são inventados, sem
// imagem de fora (a tela é desenhada aqui, e por isso funciona também por file://). Na versão leve, o mesmo site num
// notebook desenhado em 2D.
(function () {
  'use strict';
  const H = window.HGM3D;

  const TEXTO = {
    rotulo: 'Notebook em 3D com um site sendo montado na tela. Use as setas para girar e Enter ou espaço para montar outro site.',
    descricao: 'Um notebook com um site de exemplo sendo montado na tela, do esboço ao site pronto. Os sites são inventados.',
    dica: 'Arraste para girar · clique no notebook para montar outro site',
    dicaToque: 'Arraste para os lados para girar · toque no notebook para montar outro site',
    montar: 'Montar outro site',
    montou: 'Começou a montar outro site.',
    pausar: 'Pausar a montagem',
    continuar: 'Continuar a montagem',
  };
  const ICONE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="11" rx="1.5"/><path d="M2.5 6.5h15M5.5 9.5h5M5.5 11.5h3M1.5 17h17"/></svg>';
  const ICONE_PAUSA = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="3.2" height="12" rx="1"/><rect x="11.8" y="4" width="3.2" height="12" rx="1"/></svg>';
  const ICONE_TOCAR = '<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M6.5 4.2v11.6a.6.6 0 00.9.5l9.1-5.8a.6.6 0 000-1L7.4 3.7a.6.6 0 00-.9.5z"/></svg>';

  // ---------- o site na tela ----------

  const LT = 1024, AT = 640, BARRA = 34; // a tela em pixels (16:10) e a barra do navegador
  const VAZIO = '#f4f4f5';
  const SANS = '"Helvetica Neue", Arial, sans-serif';
  const SERIF = 'Georgia, "Times New Roman", serif';

  const PALETAS = [
    { fundo: '#f6f1ea', superficie: '#ebe3d7', texto: '#1f1b16', suave: '#7d7468', destaque: '#c4623a', arte: ['#efc9a8', '#c4623a', '#6d3b2a'] },
    { fundo: '#0f1115', superficie: '#1a1d24', texto: '#f2f2f2', suave: '#8a919d', destaque: '#7cf29c', arte: ['#1f6f4a', '#7cf29c', '#0b2a1c'] },
    { fundo: '#f3f6fb', superficie: '#e3eaf5', texto: '#0d1b2e', suave: '#62708a', destaque: '#2f5bea', arte: ['#b9cbff', '#2f5bea', '#14245e'] },
    { fundo: '#1b1012', superficie: '#2a1a1d', texto: '#f6ece9', suave: '#ad9792', destaque: '#e8b04b', arte: ['#8a3040', '#e8b04b', '#2a0e14'] },
    { fundo: '#eef3ee', superficie: '#dfe8df', texto: '#14251a', suave: '#62786a', destaque: '#2e7d4f', arte: ['#bfe0b5', '#2e7d4f', '#123d24'] },
  ];
  const MARCAS = [
    { nome: 'Mareia', frase: 'Moda praia feita à mão', dominio: 'mareia' },
    { nome: 'Bruma Café', frase: 'Café que acorda a cidade', dominio: 'brumacafe' },
    { nome: 'Kora Studio', frase: 'Arquitetura que respira', dominio: 'korastudio' },
    { nome: 'Vértice', frase: 'Treino no seu ritmo', dominio: 'vertice' },
    { nome: 'Flora & Co', frase: 'Flores para todo dia', dominio: 'floraeco' },
    { nome: 'Nuvo', frase: 'Tecnologia sem complicação', dominio: 'nuvo' },
    { nome: 'Atelier Sol', frase: 'Cerâmica de autor', dominio: 'ateliersol' },
    { nome: 'Rota 9', frase: 'Viagens que viram história', dominio: 'rota9' },
  ];
  const APOIO = 'Do primeiro rascunho ao último detalhe, feito com cuidado para quem vai usar todos os dias.';
  const BOTOES = ['Conheça', 'Ver mais', 'Agendar', 'Fale conosco'];
  const CARTOES = ['Novidades', 'Mais procurados', 'Edição especial', 'Para presentear'];
  const LINKS = ['Início', 'Sobre', 'Serviços'];
  const NOMES = { nav: 'Menu', titulo: 'Título', texto: 'Texto', botao: 'Botão', imagem: 'Imagem', cartao: 'Cartão' };
  const LAYOUTS = ['dividido', 'central', 'imersivo'];
  const SELECAO = '#2f80ff';

  const lim = (x) => H.limitar(x, 0, 1);
  const suave = (x) => 1 - Math.pow(1 - lim(x), 3);
  const sortear = (lista, fora) => {
    const opcoes = lista.filter((x) => x !== fora);
    return opcoes[Math.floor(Math.random() * opcoes.length)];
  };
  // Texto escuro ou claro sobre a cor, pelo brilho dela.
  const sobre = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150 ? '#111' : '#fff';
  };

  function quebrar(ctx, texto, fonte, largura) {
    ctx.font = fonte;
    const linhas = [];
    let atual = '';
    texto.split(' ').forEach((p) => {
      const teste = atual ? atual + ' ' + p : p;
      if (atual && ctx.measureText(teste).width > largura) {
        linhas.push(atual);
        atual = p;
      } else atual = teste;
    });
    linhas.push(atual);
    return linhas;
  }

  function retangulo(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
  }

  // Um site novo, diferente do anterior no layout, nas cores e na marca. Cada bloco guarda onde fica e quando aparece.
  function gerarSite(ctx, antes) {
    const paleta = sortear(PALETAS, antes && antes.paleta);
    const marca = sortear(MARCAS, antes && antes.marca);
    const layout = sortear(LAYOUTS, antes && antes.layout);
    const serif = Math.random() < 0.4;
    const fonte = serif ? SERIF : SANS;
    const peso = serif ? '400 ' : '700 ';
    const semente = Math.floor(Math.random() * 3);
    const V = BARRA;
    const el = [];
    const texto = (tipo, x, y, w, tam, conteudo, extra) => {
      const f = (tipo === 'titulo' ? peso : '400 ') + tam + 'px ' + (tipo === 'titulo' ? fonte : SANS);
      const linhas = quebrar(ctx, conteudo, f, w);
      const altura = linhas.length * tam * 1.18;
      const b = Object.assign({ tipo, x, y, w, h: altura, tam, fonte: f, linhas }, extra);
      el.push(b);
      return b;
    };
    const botao = (x, y, extra) => {
      ctx.font = '600 15px ' + SANS;
      const rotulo = sortear(BOTOES);
      const w = ctx.measureText(rotulo).width + 44;
      const b = Object.assign({ tipo: 'botao', x: x === 'centro' ? (LT - w) / 2 : x, y, w, h: 44, rotulo }, extra);
      el.push(b);
      return b;
    };
    const cartoes = (n, y, h) => {
      const w = (LT - 96 - (n - 1) * 20) / n;
      for (let i = 0; i < n; i++) el.push({ tipo: 'cartao', x: 48 + i * (w + 20), y, w, h, rotulo: CARTOES[i % CARTOES.length], semente: semente + i + 1 });
    };
    const nav = (claro) => el.push({ tipo: 'nav', x: 0, y: V, w: LT, h: 58, claro });

    if (layout === 'dividido') {
      nav();
      const t = texto('titulo', 48, V + 108, 450, 46, marca.frase);
      const a = texto('texto', 48, t.y + t.h + 16, 400, 16, APOIO);
      botao(48, a.y + a.h + 24);
      el.push({ tipo: 'imagem', x: 540, y: V + 84, w: 436, h: 282, semente });
      cartoes(3, V + 398, 200);
    } else if (layout === 'central') {
      nav();
      const t = texto('titulo', 152, V + 104, 720, 54, marca.frase, { centro: true });
      const a = texto('texto', 232, t.y + t.h + 14, 560, 16, APOIO, { centro: true });
      const b = botao('centro', a.y + a.h + 22);
      const i = { tipo: 'imagem', x: 48, y: b.y + b.h + 34, w: LT - 96, h: 150, semente };
      el.push(i);
      cartoes(4, i.y + i.h + 24, 150);
    } else {
      el.push({ tipo: 'imagem', x: 0, y: V, w: LT, h: 392, semente, cheia: true });
      nav(true);
      const t = texto('titulo', 64, V + 150, 560, 52, marca.frase, { cor: '#fff' });
      botao(64, t.y + t.h + 26);
      cartoes(4, V + 420, 170);
    }

    // Quando cada bloco aparece: o endereço, o esboço de todos, o fundo do site e então um bloco por vez.
    const n = el.length;
    const esboco = 0.55, preenche = esboco + n * 0.09 + 0.4;
    el.forEach((b, i) => {
      b.tEsboco = esboco + i * 0.09;
      b.tReal = preenche + 0.35 + i * 0.6;
      b.duracao = b.linhas ? Math.min(1.1, b.linhas.join(' ').length * 0.028) : 0.5;
    });
    const fim = el[n - 1].tReal + 0.9;
    return { paleta, marca, layout, el, preenche, fim, ciclo: fim + 4.2, endereco: 'https://www.' + marca.dominio + '.com.br' };
  }

  // Imagem inventada, nas cores do site: paisagem, formas ou arcos.
  function arte(ctx, x, y, w, h, s, cores, escurecer) {
    ctx.save();
    ctx.translate(x, y);
    const tipo = s % 3;
    if (tipo === 0) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, cores[0]);
      g.addColorStop(1, cores[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#fff8';
      ctx.beginPath();
      ctx.arc(w * 0.7, h * 0.36, Math.min(w, h) * 0.13, 0, 7);
      ctx.fill();
      [[0.62, cores[1]], [0.75, cores[2]]].forEach(([base, cor], k) => {
        ctx.fillStyle = cor;
        ctx.globalAlpha = k ? 1 : 0.7;
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, h * base);
        ctx.bezierCurveTo(w * 0.3, h * (base - 0.2), w * 0.55, h * (base + 0.12), w, h * (base - 0.08));
        ctx.lineTo(w, h);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    } else if (tipo === 1) {
      ctx.fillStyle = cores[0];
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = cores[1];
      ctx.beginPath();
      ctx.arc(w * 0.36, h * 0.6, h * 0.42, 0, 7);
      ctx.fill();
      ctx.fillStyle = cores[2];
      ctx.save();
      ctx.translate(w * 0.68, h * 0.42);
      ctx.rotate(0.5);
      ctx.fillRect(-h * 0.2, -h * 0.2, h * 0.4, h * 0.4);
      ctx.restore();
      ctx.strokeStyle = '#fff9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w * 0.82, h * 0.74, h * 0.1, 0, 7);
      ctx.stroke();
    } else {
      ctx.fillStyle = cores[2];
      ctx.fillRect(0, 0, w, h);
      const n = Math.max(3, Math.round(w / h * 2.2)), lw = w / (n * 1.5 + 0.5);
      for (let i = 0; i < n; i++) {
        const ax = lw * 0.5 + i * lw * 1.5, topo = h * (0.22 + (i % 2) * 0.12);
        ctx.fillStyle = i % 2 ? cores[1] : cores[0];
        ctx.beginPath();
        ctx.moveTo(ax, h);
        ctx.lineTo(ax, topo + lw / 2);
        ctx.arc(ax + lw / 2, topo + lw / 2, lw / 2, Math.PI, 0);
        ctx.lineTo(ax + lw, h);
        ctx.fill();
      }
    }
    if (escurecer) {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.62)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  // A borda tracejada do esboço, desenhada até a fração p do contorno.
  function contorno(ctx, b, p) {
    const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [b.x, b.y]];
    let resta = p * 2 * (b.w + b.h);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    for (let i = 1; i < pts.length && resta > 0; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const l = Math.hypot(x1 - x0, y1 - y0), f = Math.min(1, resta / l);
      ctx.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
      resta -= l;
    }
    ctx.stroke();
  }

  function digitar(ctx, b, n, cor) {
    ctx.font = b.fonte;
    ctx.fillStyle = cor;
    ctx.textBaseline = 'top';
    ctx.textAlign = b.centro ? 'center' : 'left';
    const x = b.centro ? b.x + b.w / 2 : b.x;
    let resta = n;
    b.linhas.forEach((l, i) => {
      if (resta <= 0) return;
      ctx.fillText(l.slice(0, resta), x, b.y + i * b.tam * 1.18);
      resta -= l.length + 1;
    });
    ctx.textAlign = 'left';
  }

  // O bloco pronto, com a fração q da entrada (aparece subindo) e o texto digitado até o tempo dt dele.
  function bloco(ctx, s, b, q, dt) {
    const p = s.paleta;
    ctx.save();
    ctx.globalAlpha = suave(q / 0.6);
    ctx.translate(0, (1 - suave(q / 0.6)) * 10);
    if (b.tipo === 'nav') {
      const cor = b.claro ? '#fff' : p.texto;
      ctx.fillStyle = cor;
      ctx.font = '700 20px ' + SANS;
      ctx.textBaseline = 'middle';
      ctx.fillText(s.marca.nome, 48, b.y + b.h / 2);
      ctx.font = '400 14px ' + SANS;
      ctx.fillStyle = b.claro ? 'rgba(255,255,255,0.85)' : p.suave;
      let x = LT - 48 - 104;
      retangulo(ctx, x, b.y + 13, 104, 32, 16);
      ctx.strokeStyle = cor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = cor;
      ctx.fillText('Contato', x + 25, b.y + b.h / 2);
      ctx.fillStyle = b.claro ? 'rgba(255,255,255,0.85)' : p.suave;
      LINKS.slice().reverse().forEach((l) => {
        x -= ctx.measureText(l).width + 28;
        ctx.fillText(l, x, b.y + b.h / 2);
      });
    } else if (b.tipo === 'titulo' || b.tipo === 'texto') {
      const total = b.linhas.join(' ').length;
      digitar(ctx, b, Math.ceil(total * lim(dt / b.duracao)), b.cor || (b.tipo === 'titulo' ? p.texto : p.suave));
    } else if (b.tipo === 'botao') {
      retangulo(ctx, b.x, b.y, b.w, b.h, 22);
      ctx.fillStyle = p.destaque;
      ctx.fill();
      ctx.fillStyle = sobre(p.destaque);
      ctx.font = '600 15px ' + SANS;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(b.rotulo, b.x + b.w / 2, b.y + b.h / 2 + 1);
      ctx.textAlign = 'left';
    } else if (b.tipo === 'imagem') {
      // A imagem entra varrendo da esquerda para a direita.
      ctx.globalAlpha = 1;
      ctx.translate(0, -(1 - suave(q / 0.6)) * 10);
      ctx.save();
      retangulo(ctx, b.x, b.y, b.w * suave(q), b.h, b.cheia ? 0 : 12);
      ctx.clip();
      arte(ctx, b.x, b.y, b.w, b.h, b.semente, p.arte, b.cheia);
      ctx.restore();
    } else if (b.tipo === 'cartao') {
      retangulo(ctx, b.x, b.y, b.w, b.h, 12);
      ctx.fillStyle = p.superficie;
      ctx.fill();
      ctx.save();
      const ai = b.h - 62;
      retangulo(ctx, b.x, b.y, b.w, ai, [12, 12, 0, 0]);
      ctx.clip();
      arte(ctx, b.x, b.y, b.w, ai, b.semente, p.arte);
      ctx.restore();
      ctx.textBaseline = 'top';
      ctx.fillStyle = p.texto;
      ctx.font = '700 15px ' + SANS;
      ctx.fillText(b.rotulo, b.x + 14, b.y + ai + 12);
      ctx.fillStyle = p.suave;
      ctx.font = '400 13px ' + SANS;
      ctx.fillText('Ver detalhes →', b.x + 14, b.y + ai + 34);
    }
    ctx.restore();
  }

  // A seleção do programa de design em volta do bloco que está sendo feito, com o nome dele.
  function selecao(ctx, b, a) {
    const x = b.x + 3, y = b.y + 3, w = b.w - 6, h = b.h - 6;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = SELECAO;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 4, y - 4, w + 8, h + 8);
    [[x - 4, y - 4], [x + w + 4, y - 4], [x - 4, y + h + 4], [x + w + 4, y + h + 4]].forEach(([cx, cy]) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(cx - 4, cy - 4, 8, 8);
      ctx.strokeRect(cx - 4, cy - 4, 8, 8);
    });
    ctx.font = '600 11px ' + SANS;
    const nome = NOMES[b.tipo], lw = ctx.measureText(nome).width + 12;
    const ty = y - 4 - 20 < BARRA ? y + h + 8 : y - 4 - 20;
    ctx.fillStyle = SELECAO;
    ctx.fillRect(x - 4, ty, lw, 18);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(nome, x + 2, ty + 9.5);
    ctx.restore();
  }

  function cursor(ctx, x, y, a, escala) {
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.scale(escala, escala);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(5.5, 16.5);
    ctx.lineTo(9.5, 25);
    ctx.lineTo(13, 23.5);
    ctx.lineTo(9, 15.5);
    ctx.lineTo(16.5, 15.5);
    ctx.closePath();
    ctx.fillStyle = '#111';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // A tela: guarda o site da vez e o tempo dele, e desenha o quadro desse tempo.
  class Tela {
    constructor(canvas) {
      this.canvas = canvas;
      // Desenhada pelo processador: acelerada, a cópia dela para o 3D a cada quadro trava a placa de vídeo (caía para ~20 quadros por segundo).
      this.ctx = canvas.getContext('2d', { willReadFrequently: true });
      this.cursor = { x: LT * 0.6, y: AT * 0.7 };
      this.novo();
    }
    novo() {
      this.site = gerarSite(this.ctx, this.site);
      this.t = 0;
    }
    // O site pronto, sem a montagem: para quem prefere menos movimento.
    pronto() {
      this.t = this.site.fim + 0.5;
      this.cursor = { x: -99, y: -99 };
    }
    passo(dt) {
      this.t += dt;
      if (this.t > this.site.ciclo) this.novo();
      const s = this.site, t = this.t;
      // O cursor vai até o bloco do esboço ou da montagem e, no fim, sai para o canto.
      let alvo = { x: LT * 0.86, y: AT * 0.9 };
      const atual = s.el.find((b) => t < b.tReal + 0.6 && t >= (t < s.preenche ? b.tEsboco : b.tReal - 0.25));
      if (atual) alvo = { x: atual.x + Math.min(atual.w * 0.72, atual.w - 14), y: atual.y + Math.min(atual.h * 0.7, atual.h - 8) };
      const k = 1 - Math.exp(-dt * 9);
      this.cursor.x += (alvo.x - this.cursor.x) * k;
      this.cursor.y += (alvo.y - this.cursor.y) * k;
    }
    desenhar() {
      const ctx = this.ctx, s = this.site, p = s.paleta, t = this.t;
      // Página em branco e o fundo do site chegando depois do esboço.
      ctx.fillStyle = VAZIO;
      ctx.fillRect(0, 0, LT, AT);
      const f = suave((t - s.preenche) / 0.45);
      if (f > 0) {
        ctx.globalAlpha = f;
        ctx.fillStyle = p.fundo;
        ctx.fillRect(0, BARRA, LT, AT - BARRA);
        ctx.globalAlpha = 1;
      }
      // Esboço: o contorno tracejado de cada bloco; some quando o bloco de verdade chega.
      ctx.setLineDash([7, 5]);
      ctx.lineWidth = 1.5;
      s.el.forEach((b) => {
        const pe = lim((t - b.tEsboco) / 0.35), some = 1 - lim((t - b.tReal) / 0.35);
        if (pe <= 0 || some <= 0) return;
        ctx.globalAlpha = some;
        ctx.strokeStyle = f > 0.5 && sobre(p.fundo) === '#fff' ? '#6b7280' : '#9aa3ad';
        contorno(ctx, b, pe);
        if (b.tipo === 'imagem' && pe >= 1) {
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + b.w, b.y + b.h);
          ctx.moveTo(b.x + b.w, b.y);
          ctx.lineTo(b.x, b.y + b.h);
          ctx.stroke();
        }
      });
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      s.el.forEach((b) => {
        if (t > b.tReal) bloco(ctx, s, b, lim((t - b.tReal) / 0.5), t - b.tReal);
      });
      const atual = s.el.find((b) => t >= b.tReal && t < b.tReal + 0.6 + (b.duracao > 0.6 ? b.duracao - 0.6 : 0) && t < b.tReal + 1.1);
      if (atual) selecao(ctx, atual, Math.min(lim((t - atual.tReal) / 0.12), lim((atual.tReal + 1.1 - t) / 0.15)));
      this.barra(t);
      // O clique que põe cada bloco: o cursor afunda e um anel se abre em volta da ponta dele.
      const clique = s.el.find((b) => t >= b.tReal && t < b.tReal + 0.4);
      let escala = 1;
      if (clique) {
        const c = (t - clique.tReal) / 0.4;
        escala = 1 - 0.14 * Math.sin(Math.PI * lim(c / 0.4));
        ctx.save();
        ctx.globalAlpha = 1 - c;
        ctx.strokeStyle = SELECAO;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(this.cursor.x, this.cursor.y, 4 + 20 * suave(c), 0, 7);
        ctx.stroke();
        ctx.restore();
      }
      cursor(ctx, this.cursor.x, this.cursor.y, 1 - lim((t - s.fim - 0.6) / 0.4), escala);
      // No fim do ciclo, a página volta ao branco para o próximo site.
      const volta = lim((t - (s.ciclo - 0.6)) / 0.6);
      if (volta > 0) {
        ctx.globalAlpha = volta;
        ctx.fillStyle = VAZIO;
        ctx.fillRect(0, BARRA, LT, AT - BARRA);
        ctx.globalAlpha = 1;
      }
    }
    barra(t) {
      const ctx = this.ctx;
      ctx.fillStyle = '#e4e4e7';
      ctx.fillRect(0, 0, LT, BARRA);
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(20 + i * 18, BARRA / 2, 5.5, 0, 7);
        ctx.fill();
      });
      retangulo(ctx, 312, 7, 400, 20, 10);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.fillStyle = '#52525b';
      ctx.font = '400 12px ' + SANS;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const e = this.site.endereco;
      ctx.fillText(e.slice(0, Math.ceil(e.length * lim(t / 0.45))), LT / 2, BARRA / 2 + 0.5);
      ctx.textAlign = 'left';
    }
  }

  function novaTela() {
    const c = document.createElement('canvas');
    c.width = LT;
    c.height = AT;
    return new Tela(c);
  }

  // ---------- controles ----------

  function controles(o) {
    const acoes = H.criar('div', 'objeto-acoes', o.rodape);
    const botao = H.criar('button', 'botao objeto-botao', acoes);
    botao.type = 'button';
    botao.innerHTML = ICONE + '<span>' + TEXTO.montar + '</span>';
    botao.addEventListener('click', () => o.acao('montar'));
    // A montagem não para sozinha: o botão de pausa é para quem quer o site parado na tela. Com movimento reduzido, nada se mexe.
    if (!o.mov) return {};
    const pausa = H.criar('button', 'objeto-seta', acoes);
    pausa.type = 'button';
    pausa.addEventListener('click', () => o.acao('pausar'));
    const atualizar = (e) => {
      pausa.innerHTML = e.pausado ? ICONE_TOCAR : ICONE_PAUSA;
      pausa.setAttribute('aria-label', e.pausado ? TEXTO.continuar : TEXTO.pausar);
    };
    atualizar({ pausado: false });
    return { atualizar };
  }

  // ---------- versão leve ----------

  function leve(o) {
    const tela = novaTela();
    const figura = H.criar('div', 'notebook-leve', o.palco);
    figura.setAttribute('aria-hidden', 'true');
    const corpo = H.criar('div', 'notebook-leve-corpo', figura);
    H.criar('div', 'notebook-leve-tela', corpo).appendChild(tela.canvas);
    H.criar('div', 'notebook-leve-base', corpo);
    let pausado = false, raf = 0, antes = 0;
    const animar = o.mov;
    if (!animar) tela.pronto();
    tela.desenhar();
    const passo = (agora) => {
      raf = requestAnimationFrame(passo);
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      if (pausado || document.hidden) return;
      tela.passo(dt);
      tela.desenhar();
    };
    if (animar) raf = requestAnimationFrame((t) => ((antes = t), passo(t)));
    const montar = () => {
      tela.novo();
      if (!animar) tela.pronto();
      tela.desenhar();
      o.anunciar(TEXTO.montou);
    };
    figura.addEventListener('click', montar);
    return {
      montar,
      pausar() {
        pausado = !pausado;
        o.mudou({ pausado });
      },
    };
  }

  // ---------- 3D ----------

  // Medidas em unidades da cena: a base de 3,2 por 2,2 e a tampa de 2,1 de altura, aberta 15° para trás.
  const BASE = { l: 3.2, p: 2.2, e: 0.09 };
  const TAMPA = { a: 2.1, e: 0.05, aberta: -0.26 };
  const TOPO_BASE = BASE.e + 0.04;
  const REPOUSO = -0.42; // virado para o título, à esquerda

  function forma(THREE, l, a, r) {
    const s = new THREE.Shape();
    const x = -l / 2, y = -a / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + l - r, y);
    s.quadraticCurveTo(x + l, y, x + l, y + r);
    s.lineTo(x + l, y + a - r);
    s.quadraticCurveTo(x + l, y + a, x + l - r, y + a);
    s.lineTo(x + r, y + a);
    s.quadraticCurveTo(x, y + a, x, y + a - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  // Sombra macia embaixo do notebook: um degradê num plano, mais barato que sombra de luz.
  function sombra(THREE) {
    const c = H.tela(256, 256, (ctx, l, a) => {
      const g = ctx.createRadialGradient(l / 2, a / 2, 0, l / 2, a / 2, l / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.7)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, l, a);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = -0.03;
    return m;
  }

  async function montar(o) {
    const THREE = o.THREE;
    const cena = o.cena3d;
    const mov = o.mov;
    if (matchMedia('(pointer: coarse)').matches) o.dica.textContent = TEXTO.dicaToque;
    o.renderer.toneMappingExposure = 1.05;
    const chave = new THREE.DirectionalLight(0xffffff, 1.3);
    chave.position.set(-3, 5, 4);
    const recorte = new THREE.DirectionalLight(0xffffff, 0.9);
    recorte.position.set(4, 2, -4);
    cena.add(chave, recorte, new THREE.AmbientLight(0xffffff, 0.2));

    // Meio metálico: todo metal, a chapa reta refletiria só o estúdio escuro e sairia cinza-chumbo.
    const aluminio = new THREE.MeshStandardMaterial({ color: 0xd3d6db, metalness: 0.6, roughness: 0.3, envMapIntensity: 1.3 });
    const touchpad = new THREE.MeshStandardMaterial({ color: 0xbfc2c7, metalness: 0.6, roughness: 0.22, envMapIntensity: 1.2 });
    const vidro = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, metalness: 0.1, roughness: 0.18, envMapIntensity: 1 });
    const tecla = new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0, roughness: 0.55, envMapIntensity: 0.35 });
    const vao = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.8, envMapIntensity: 0.2 });

    const tela = novaTela();
    tela.desenhar();
    const textura = new THREE.CanvasTexture(tela.canvas);
    textura.encoding = THREE.sRGBEncoding;
    textura.anisotropy = o.renderer.capabilities.getMaxAnisotropy();
    // A tela acende sozinha, sem a luz da cena e sem o tom do filme: as cores do site saem como são.
    const luzDaTela = new THREE.MeshBasicMaterial({ map: textura, toneMapped: false, color: 0x000000 });

    const raiz = new THREE.Group();
    const modelo = new THREE.Group();
    modelo.position.set(0, -0.95, 0.3);
    raiz.add(modelo);
    cena.add(raiz);
    modelo.add(sombra(THREE));

    // Base: a chapa de alumínio, o vão do teclado, as teclas e o touchpad.
    const geoBase = new THREE.ExtrudeGeometry(forma(THREE, BASE.l, BASE.p, 0.16), { depth: BASE.e, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 10 });
    geoBase.rotateX(-Math.PI / 2);
    geoBase.translate(0, 0.02, 0);
    const base = new THREE.Mesh(geoBase, aluminio);
    modelo.add(base);
    const plano = (l, a, r, mat, z) => {
      const g = new THREE.ShapeGeometry(forma(THREE, l, a, r), 6);
      g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, mat);
      m.position.set(0, TOPO_BASE + 0.001, z);
      modelo.add(m);
      return m;
    };
    plano(2.78, 0.98, 0.05, vao, -0.5);
    plano(1.25, 0.72, 0.06, touchpad, 0.45);
    await H.fatiar();

    const posicoes = [];
    for (let r = 0; r < 5; r++) {
      const z = -0.86 + r * 0.18;
      for (let i = 0; i < 14; i++) {
        if (r === 4 && i >= 4 && i <= 9) continue;
        posicoes.push([-1.235 + i * 0.19, z, 1]);
      }
    }
    posicoes.push([0, -0.86 + 4 * 0.18, 6.2]); // a barra de espaço, no lugar de seis teclas
    const teclas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.022, 0.15), tecla, posicoes.length);
    const m4 = new THREE.Matrix4();
    posicoes.forEach(([x, z, l], i) => {
      m4.makeScale(l, 1, 1).setPosition(x, TOPO_BASE + 0.004, z);
      teclas.setMatrixAt(i, m4);
    });
    modelo.add(teclas);
    await H.fatiar();

    // Tampa: gira na dobradiça, no fundo da base. Fechada, fica deitada sobre o teclado.
    const dobradica = new THREE.Group();
    dobradica.position.set(0, TOPO_BASE + 0.01, -BASE.p / 2 + 0.06);
    modelo.add(dobradica);
    const geoTampa = new THREE.ExtrudeGeometry(forma(THREE, BASE.l, TAMPA.a, 0.16), { depth: TAMPA.e, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 10 });
    geoTampa.translate(0, TAMPA.a / 2, -TAMPA.e - 0.012);
    dobradica.add(new THREE.Mesh(geoTampa, aluminio));
    const geoVidro = new THREE.ShapeGeometry(forma(THREE, BASE.l - 0.06, TAMPA.a - 0.06, 0.13), 6);
    geoVidro.translate(0, TAMPA.a / 2, 0.001);
    dobradica.add(new THREE.Mesh(geoVidro, vidro));
    const display = new THREE.Mesh(new THREE.PlaneGeometry(2.96, 1.85), luzDaTela);
    display.position.set(0, TAMPA.a / 2 + 0.04, 0.003);
    dobradica.add(display);
    // Reflexo do vidro: faixas claras e inclinadas, somadas à tela, que correm de lado quando o notebook gira.
    const brilho = new THREE.CanvasTexture(H.tela(512, 256, (ctx, l, a) => {
      const g = ctx.createLinearGradient(0, 0, l, a * 0.6);
      [[0.34, 0], [0.45, 0.06], [0.5, 0.1], [0.55, 0.06], [0.62, 0], [0.66, 0], [0.69, 0.04], [0.72, 0]].forEach(([p, o]) => g.addColorStop(p, 'rgba(255,255,255,' + o + ')'));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, l, a);
    }));
    brilho.repeat.x = 0.5;
    const vidroDaTela = new THREE.MeshBasicMaterial({ map: brilho, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const reflexo = new THREE.Mesh(new THREE.PlaneGeometry(BASE.l - 0.06, TAMPA.a - 0.06), vidroDaTela);
    reflexo.position.set(0, TAMPA.a / 2, 0.005);
    dobradica.add(reflexo);
    dobradica.rotation.x = Math.PI / 2;
    await H.fatiar();

    // Alvo invisível do toque, do tamanho do notebook aberto. O Raycaster não olha visible.
    const alvo = new THREE.Mesh(new THREE.BoxGeometry(BASE.l, 2.3, BASE.p + 0.6));
    alvo.position.set(0, 1.1, -0.2);
    alvo.visible = false;
    modelo.add(alvo);

    const giro = new H.Giro({ pitchMin: -0.3, pitchMax: 0.35 });
    let tempo = 0, entrada = 0, pausado = false, sujo = true;

    function novoSite(avisar) {
      tela.novo();
      giro.mexeu();
      sujo = true;
      if (avisar) o.anunciar(TEXTO.montou);
    }

    return {
      montar: () => novoSite(true),
      acionar: () => novoSite(true),
      pausar() {
        pausado = !pausado;
        o.mudou({ pausado });
      },
      arrastar(dx, dy, dt) {
        giro.arrastar(dx, dy, dt);
      },
      soltar(parado) {
        giro.soltar(parado);
      },
      clicar(pt) {
        if (o.tocar(pt, [alvo])) novoSite(true);
      },
      mover(pt, arrastando) {
        return !arrastando && !!o.tocar(pt, [alvo]);
      },
      // Sem calmo(): o notebook balança e a tela muda sem parar, e a 30 quadros por segundo os dois saíam travados.
      quadro(dt) {
        tempo += dt;
        if (entrada < 1) entrada = Math.min(1, entrada + dt / 1.8);
        giro.passo(dt, mov);
        if (performance.now() - giro.ultima > 2500 && !giro.arrastando) giro.yaw += (Math.round(giro.yaw / (2 * Math.PI)) * 2 * Math.PI - giro.yaw) * (1 - Math.exp(-dt * 1.2));
        const e = 1 - Math.pow(1 - lim(entrada / 0.45), 3);
        raiz.position.y = Math.sin(tempo * 0.9) * 0.04 - (1 - e) * 0.4;
        raiz.rotation.set(giro.pitch + Math.sin(tempo * 0.45) * 0.03, REPOUSO + giro.yaw + Math.sin(tempo * 0.5) * 0.12 - (1 - e) * 0.9, 0);
        // A tampa abre depois de o notebook chegar, e a tela acende no fim da abertura.
        const abre = suave((entrada - 0.35) / 0.55);
        dobradica.rotation.x = Math.PI / 2 + (TAMPA.aberta - Math.PI / 2) * abre;
        luzDaTela.color.setScalar(lim((abre - 0.6) / 0.4));
        // Parado, a faixa fica à direita da tela; girar para a direita a leva para a esquerda, e o contrário.
        vidroDaTela.opacity = abre;
        brilho.offset.x = H.limitar(0.12 - (raiz.rotation.y - REPOUSO) * 0.3 + raiz.rotation.x * 0.15, 0, 0.5);

        // A tela é redesenhada a cada quadro enquanto o site é montado; parada (antes de abrir ou pausada), só quando muda.
        if (entrada >= 1 && !pausado) {
          tela.passo(dt);
          sujo = true;
        }
        if (sujo) {
          sujo = false;
          tela.desenhar();
          textura.needsUpdate = true;
        }

        // Distância para o notebook caber no lugar da cena, sem a sobra, que fica para girar.
        const cam = o.camera, tanH = Math.tan((cam.fov / 2) * Math.PI / 180);
        const fh = 1 - (2 * o.sangra) / o.altura, fw = 1 - (2 * o.sangra) / o.largura;
        // Sem a sobra (celular), nada esconde o que passa do quadro: a altura toda, com a quina da frente, tem de caber.
        const D = Math.max(1.62 / (tanH * fh), 2.05 / (tanH * cam.aspect * fw), o.sangra ? 0 : 2 / tanH);
        cam.position.set(0, D * Math.sin(0.32), D * Math.cos(0.32));
        // Mira um pouco abaixo do centro: a quina da frente, mais perto da câmera, desce mais do que a tampa sobe.
        cam.lookAt(0, -0.16, 0);
      },
    };
  }

  H.registrar('notebook', {
    rotulo: TEXTO.rotulo,
    descricao: TEXTO.descricao,
    dica: TEXTO.dica,
    fov: 30,
    ler() {
      return {};
    },
    controles,
    leve,
    montar,
  });
})();
