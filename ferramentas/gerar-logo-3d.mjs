// Gera dados/logo-3d.js, o contorno do logo usado pelo logo 3D da abertura (js/logo-3d.js).
// Uso, na raiz do site: node ferramentas/gerar-logo-3d.mjs [imagem.png]
// Sem dependências. Lê o PNG original do Drive (a mesma arte de web/LOGOTIPO HGM/só ícone.webp); rodar só quando o logo mudar.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRADA = process.argv[2] || join(RAIZ, 'drive', 'LOGOTIPO HGM', 'só ícone.png');
const SAIDA = join(RAIZ, 'dados', 'logo-3d.js');
const TOLERANCIA = 0.3; // em pixels da imagem: quanto o contorno simplificado pode se afastar do traçado

// PNG RGBA de 8 bits, sem entrelaçamento (o formato do logo).
function lerPng(arquivo) {
  const b = readFileSync(arquivo);
  let pos = 8, W = 0, A = 0;
  const partes = [];
  while (pos < b.length) {
    const tam = b.readUInt32BE(pos);
    const tipo = b.toString('latin1', pos + 4, pos + 8);
    const dados = b.subarray(pos + 8, pos + 8 + tam);
    if (tipo === 'IHDR') {
      W = dados.readUInt32BE(0);
      A = dados.readUInt32BE(4);
      if (dados[8] !== 8 || dados[9] !== 6 || dados[12] !== 0) throw new Error('Só PNG RGBA de 8 bits, sem entrelaçamento.');
    } else if (tipo === 'IDAT') partes.push(dados);
    pos += 12 + tam;
  }
  const bruto = inflateSync(Buffer.concat(partes));
  const linha = W * 4, px = new Uint8Array(W * A * 4);
  for (let y = 0; y < A; y++) {
    const f = bruto[y * (linha + 1)], o = y * (linha + 1) + 1;
    for (let x = 0; x < linha; x++) {
      const a = x >= 4 ? px[y * linha + x - 4] : 0;
      const c = y ? px[(y - 1) * linha + x] : 0;
      const ac = x >= 4 && y ? px[(y - 1) * linha + x - 4] : 0;
      let v = bruto[o + x];
      if (f === 1) v += a;
      else if (f === 2) v += c;
      else if (f === 3) v += (a + c) >> 1;
      else if (f === 4) {
        const p = a + c - ac, pa = Math.abs(p - a), pc = Math.abs(p - c), pac = Math.abs(p - ac);
        v += pa <= pc && pa <= pac ? a : pc <= pac ? c : ac;
      }
      px[y * linha + x] = v & 255;
    }
  }
  return { W, A, px };
}

// Contornos na metade da transparência (marching squares): a borda suavizada da arte dá a posição
// entre os pixels, e o contorno sai liso, sem a escada dos pixels.
function contornos({ W, A, px }) {
  const v = (x, y) => (x < 0 || y < 0 || x >= W || y >= A ? 0 : px[(y * W + x) * 4 + 3] / 255);
  const ISO = 0.5;
  const pontos = new Map(), vizinhos = new Map();
  // Ponto do corte numa aresta entre dois centros de pixel; a chave identifica a aresta.
  const corte = (x1, y1, x2, y2) => {
    const k = x1 + ',' + y1 + ',' + x2 + ',' + y2;
    if (!pontos.has(k)) {
      const a = v(x1, y1), b = v(x2, y2), t = (ISO - a) / (b - a);
      pontos.set(k, [x1 + 0.5 + (x2 - x1) * t, y1 + 0.5 + (y2 - y1) * t]);
    }
    return k;
  };
  const ligar = (p, q) => {
    (vizinhos.get(p) || vizinhos.set(p, []).get(p)).push(q);
    (vizinhos.get(q) || vizinhos.set(q, []).get(q)).push(p);
  };
  for (let y = -1; y < A; y++) for (let x = -1; x < W; x++) {
    const a = v(x, y) > ISO, b = v(x + 1, y) > ISO, c = v(x + 1, y + 1) > ISO, d = v(x, y + 1) > ISO;
    const caso = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0);
    if (caso === 0 || caso === 15) continue;
    const topo = () => corte(x, y, x + 1, y), dir = () => corte(x + 1, y, x + 1, y + 1);
    const baixo = () => corte(x, y + 1, x + 1, y + 1), esq = () => corte(x, y, x, y + 1);
    const meio = (v(x, y) + v(x + 1, y) + v(x + 1, y + 1) + v(x, y + 1)) / 4 > ISO;
    switch (caso) {
      case 1: case 14: ligar(esq(), baixo()); break;
      case 2: case 13: ligar(baixo(), dir()); break;
      case 3: case 12: ligar(esq(), dir()); break;
      case 4: case 11: ligar(topo(), dir()); break;
      case 6: case 9: ligar(topo(), baixo()); break;
      case 7: case 8: ligar(esq(), topo()); break;
      // Cantos opostos: o valor do meio decide se as duas regiões se tocam.
      case 5: if (meio) { ligar(esq(), topo()); ligar(baixo(), dir()); } else { ligar(esq(), baixo()); ligar(topo(), dir()); } break;
      case 10: if (meio) { ligar(esq(), baixo()); ligar(topo(), dir()); } else { ligar(esq(), topo()); ligar(baixo(), dir()); } break;
    }
  }
  const usados = new Set(), laços = [];
  for (const inicio of vizinhos.keys()) {
    if (usados.has(inicio)) continue;
    const laço = [];
    let antes = null, atual = inicio;
    while (atual && !usados.has(atual)) {
      usados.add(atual);
      laço.push(pontos.get(atual));
      const [p, q] = vizinhos.get(atual);
      const prox = p !== antes && !usados.has(p) ? p : q;
      antes = atual;
      atual = usados.has(prox) ? null : prox;
    }
    laços.push(laço);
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

const img = lerPng(ENTRADA);
const laços = contornos(img).map((l) => simplificar(l, TOLERANCIA)).filter((l) => l.length >= 3 && Math.abs(area(l)) > 4);
// Quantos laços envolvem cada um: par é peça, ímpar é buraco da peça que o envolve mais de perto.
const fundura = laços.map((l) => laços.filter((o) => o !== l && dentroDe(l[0], o)).length);
const formas = [];
laços.forEach((l, i) => {
  if (fundura[i] % 2 === 0) formas.push({ laço: l, i, buracos: [] });
});
laços.forEach((l, i) => {
  if (fundura[i] % 2 === 0) return;
  const dona = formas.filter((f) => fundura[f.i] === fundura[i] - 1 && dentroDe(l[0], f.laço))[0];
  if (dona) dona.buracos.push(l);
});
// Coordenadas da imagem (y para baixo), em décimos de pixel, num vetor só por laço.
const plano = (l) => l.flatMap((p) => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
const dados = {
  largura: img.W,
  altura: img.A,
  formas: formas.map((f) => ({ contorno: plano(f.laço), buracos: f.buracos.map(plano) })),
};
const pontos = laços.reduce((s, l) => s + l.length, 0);
writeFileSync(SAIDA,
  '// Gerado por ferramentas/gerar-logo-3d.mjs de ' + relative(RAIZ, ENTRADA).replace(/\\/g, '/') + '. Não edite à mão: rode o gerador de novo.\n' +
  '// Script comum (não JSON) para abrir também por file://, onde o navegador não deixa o 3D ler a imagem.\n' +
  'window.HGM_LOGO_3D = ' + JSON.stringify(dados) + ';\n');
console.log(formas.length + ' peças, ' + (laços.length - formas.length) + ' buracos, ' + pontos + ' pontos → ' + relative(RAIZ, SAIDA));
