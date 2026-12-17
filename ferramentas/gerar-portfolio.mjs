// Gera dados/portfolio.js a partir das pastas de web/PORTFÓLIO/.
// Uso, na raiz do site: node ferramentas/gerar-portfolio.mjs
// Sem dependências. O site lê o arquivo gerado; rodar só quando entrar ou sair imagem.
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORTFOLIO = join(RAIZ, 'web', 'PORTFÓLIO');
const VERSOES_800 = join(RAIZ, 'web', '800'); // feita por ferramentas/gerar-versoes-800.py
const SAIDA = join(RAIZ, 'dados', 'portfolio.js');
const DRIVE_VIDEOS = join(RAIZ, 'drive', 'PORTFÓLIO', 'AUDIOVISUAL');

// Ordem das áreas no site; pasta nova que não estiver aqui entra no fim.
const AREAS = ['DESIGN', 'AUDIOVISUAL', 'FOTOGRAFIA'];
// Ordem das categorias dentro da área; as outras seguem em ordem alfabética, depois destas.
const CATEGORIAS = ['CRIAÇÃO DE IDENTIDADE VISUAL', 'DESIGN DE UNIFORMES', 'ARTES PARA MÍDIAS SOCIAIS'];

// Nome de exibição quando a regra geral (caixa normal) não serve.
const NOMES = {
  // áreas e categorias
  DESIGN: 'Design',
  AUDIOVISUAL: 'Audiovisual',
  FOTOGRAFIA: 'Fotografia',
  ESPORTS: 'Esports',
  // identidade visual (nomes tirados das próprias apresentações)
  PF: 'Presepada Futebol Clube',
  'Alza Izidorio Boutique': 'Alda Izidorio Boutique', // o logo diz ALDA; a HGM vai confirmar
  'Drivers Den': "Driver's Den",
  'Branca Marketing e Publicidade': 'Branca Marketing & Publicidade',
  'Studios P.marinho': 'Studios P.marinho',
  'Havoc Esports': 'Havoc Esports',
  // uniformes
  DUX: 'Dux',
  FG7: 'FG7',
  'GHOSTS TEAM BRASIL': 'Ghosts Team Brasil',
  NATION: 'Nation',
  NTP: 'NTP',
  OFFSIDE: 'Offside',
  SCFC: 'SCFC',
  VIVAZ: 'Vivaz',
  VORTEX: 'Vortex',
  WFX: 'WFX',
};

// Como cada categoria mostra os projetos. As que não estão aqui viram grade de imagens.
const MODOS = {
  'CRIAÇÃO DE IDENTIDADE VISUAL': 'apresentacao',
  'DESIGN DE UNIFORMES': 'camisas',
};

// Capas escolhidas pela HGM, na pasta CAPAS da área (que não vira categoria). Arquivo, sem extensão => o que ele cobre,
// pelos nomes das pastas: [] a área, [categoria] ou [categoria, projeto]. Os nomes dos arquivos não seguem os das pastas,
// por isso a tabela. Capa nova: acrescente a linha, ponha o .webp em web/PORTFÓLIO/<área>/CAPAS/ e rode o gerador.
const PASTA_CAPAS = 'CAPAS';
const CAPAS = {
  'CAPA CATEGORIA DESIGN': [],
  'CAPA CATEGORIA CRIAÇÃO DE IDENTIDADE VISUAL': ['CRIAÇÃO DE IDENTIDADE VISUAL'],
  'CAPA DESIGN DE UNIFORME': ['DESIGN DE UNIFORMES'],
  'CAPA DESIGN PARA MÍDIAS SOCIAIS': ['ARTES PARA MÍDIAS SOCIAIS'],
  'CAPA EMPRESARIAL': ['ARTES PARA MÍDIAS SOCIAIS', 'EMPRESARIAL'],
  'CAPA AUDIOVISUAL': [],
  // Capas dos projetos de identidade visual. A da Presepada cobre a pasta PF.
  'capa alda izidorio': ['CRIAÇÃO DE IDENTIDADE VISUAL', 'Alza Izidorio Boutique'],
  'Capa branca': ['CRIAÇÃO DE IDENTIDADE VISUAL', 'Branca Marketing e Publicidade'],
  'Capa Drivers Den': ['CRIAÇÃO DE IDENTIDADE VISUAL', 'Drivers Den'],
  'Capa havoc': ['CRIAÇÃO DE IDENTIDADE VISUAL', 'Havoc Esports'],
  'Capa Presepada': ['CRIAÇÃO DE IDENTIDADE VISUAL', 'PF'],
  'capa studios': ['CRIAÇÃO DE IDENTIDADE VISUAL', 'Studios P.marinho'],
};

// Vídeos. Pasta do Drive => arquivo => nome de exibição. O site usa a versão leve, em web/PORTFÓLIO/AUDIOVISUAL/<pasta>/:
// o MP4 com o mesmo nome e, ao lado, a capa .webp. Vídeo novo: acrescente a linha aqui, ponha os dois em web/ e rode o gerador.
const VIDEOS = {
  'VÍDEOS DE APRESENTAÇÃO': {
    'apresentação_espaço_fest_-_capriata_fest_-_by_agência_hgm_v1 (1080p).mp4': 'Espaço Fest, Capriata Fest',
  },
  'VÍDEOS PARA IMOBILIÁRIA': {
    'Mergulho decorado aman.mp4': 'Mergulho decorado Aman',
    'PLENO SANTA CRUZ - STAR HOUSE.mp4': 'Pleno Santa Cruz, Star House',
    'Starhouse may cloub.mp4': 'Starhouse may cloub', // grafia em aberto com a HGM
    'Área de lazer Star House.mp4': 'Área de lazer Star House',
  },
  'VÍDEOS PARA INFLUENCERS': {
    'NINA NO BAIRRO OSMAR CABRAL 12.08.mp4': 'Nina no Bairro, Osmar Cabral',
    'NINA NO BAIRRO PEDRA 90 02.09.mp4': 'Nina no Bairro, Pedra 90',
    'NINA NO BAIRRO VÁRZEA GRANDE.mp4': 'Nina no Bairro, Várzea Grande',
    'propaganda_moto_uber_-_influenciadora_ana_contti_-_by_agência_hgm_v1 (1080p).mp4': 'Propaganda moto Uber, Ana Contti',
  },
  'VÍDEOS PARA MARCAS': {
    'Reels Z4U 1.mp4': 'Reels Z4U',
  },
};

const IMAGEM = new Set(['.webp', '.jpg', '.jpeg', '.png', '.avif']);
const avisos = [];

// ---------- nomes ----------

function tirarCopia(nome) {
  return nome.replace(/^Cópia de\s+/i, '').trim();
}

function caixaNormal(texto) {
  const t = texto.toLocaleLowerCase('pt-BR');
  return t.charAt(0).toLocaleUpperCase('pt-BR') + t.slice(1);
}

function nomeDeExibicao(pasta) {
  const limpo = tirarCopia(pasta).replace(/^JERSEY\s+/i, '');
  if (NOMES[limpo]) return NOMES[limpo];
  // Pasta toda em maiúsculas vira caixa normal; a que já tem minúsculas fica como está.
  return limpo === limpo.toLocaleUpperCase('pt-BR') ? caixaNormal(limpo) : limpo;
}

function idDe(texto) {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, 'e')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function rotuloDoArquivo(arquivo) {
  let n = tirarCopia(basename(arquivo, extname(arquivo)));
  n = n.replace(/\s+-\s+(FEED|STORY)(\s|$)/i, '$2').replace(/_0?(\d+)$/, ' $1').replace(/_/g, ' ');
  n = n.replace(/\s*\(\d+\)$/, '').trim();
  return n === n.toLocaleUpperCase('pt-BR') ? caixaNormal(n) : n;
}

// ---------- imagens ----------

// Lê largura e altura do cabeçalho do WebP (VP8, VP8L e VP8X), sem biblioteca.
function medidaWebp(caminho) {
  const b = readFileSync(caminho);
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const tipo = b.toString('ascii', 12, 16);
  if (tipo === 'VP8X') return { l: 1 + b.readUIntLE(24, 3), a: 1 + b.readUIntLE(27, 3) };
  if (tipo === 'VP8L') {
    const v = b.readUInt32LE(21);
    return { l: (v & 0x3fff) + 1, a: ((v >> 14) & 0x3fff) + 1 };
  }
  if (tipo === 'VP8 ') return { l: b.readUInt16LE(26) & 0x3fff, a: b.readUInt16LE(28) & 0x3fff };
  return null;
}

function caminhoWeb(absoluto) {
  const relativo = absoluto.slice(RAIZ.length + 1).split(/[\\/]/);
  return relativo.map(encodeURIComponent).join('/');
}

function listar(pasta) {
  const itens = readdirSync(pasta).sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const pastas = [];
  const imagens = [];
  for (const nome of itens) {
    const c = join(pasta, nome);
    if (statSync(c).isDirectory()) pastas.push(nome);
    else if (IMAGEM.has(extname(nome).toLowerCase())) imagens.push(nome);
  }
  return { pastas, imagens };
}

function imagem(pasta, arquivo) {
  const c = join(pasta, arquivo);
  const medida = extname(arquivo).toLowerCase() === '.webp' ? medidaWebp(c) : null;
  if (!medida) avisos.push('Sem medida (só WebP é lido): ' + c.slice(RAIZ.length + 1));
  const saida = { src: caminhoWeb(c), l: medida ? medida.l : 1600, a: medida ? medida.a : 1200, nome: rotuloDoArquivo(arquivo) };
  // m: versão de 800 px, só quando existe (imagem que já cabe em 800 px usa a original).
  const pequena = join(VERSOES_800, c.slice(PORTFOLIO.length + 1)).replace(/\.[^.\\/]+$/, '.webp');
  if (existsSync(pequena)) saida.m = caminhoWeb(pequena);
  else if (saida.l > 800) avisos.push('Sem versão de 800 px, rode ferramentas/gerar-versoes-800.py: ' + c.slice(RAIZ.length + 1));
  return saida;
}

// ---------- projetos por modo ----------

// Apresentação de marca: fatia-NN são pedaços de uma página só (emendados no site); pagina-NN, páginas separadas.
function apresentacao(pasta, imagens) {
  const fatias = imagens.filter((n) => /^fatia-\d+/i.test(n));
  const paginas = imagens.filter((n) => /^pagina-\d+/i.test(n));
  if (fatias.length && paginas.length) avisos.push('Fatias e páginas juntas; valem as fatias: ' + pasta.slice(RAIZ.length + 1));
  const usadas = fatias.length ? fatias : paginas.length ? paginas : imagens;
  return { forma: fatias.length ? 'continua' : 'paginas', imagens: usadas.map((n) => imagem(pasta, n)) };
}

// Camisa: frente antes de costas; branca, depois sem cor, depois preta.
function camisas(pasta, imagens) {
  const lado = (n) => (/costas|back/i.test(n) ? 'Costas' : /frente|front/i.test(n) ? 'Frente' : '');
  const cor = (n) => (/branca|white/i.test(n) ? 'branca' : /preta|black/i.test(n) ? 'preta' : '');
  const peso = (n) => ({ branca: 0, '': 1, preta: 2 })[cor(n)] * 10 + (lado(n) === 'Costas' ? 1 : 0);
  const lista = [...imagens].sort((a, b) => peso(a) - peso(b));
  return {
    imagens: lista.map((n) => {
      const i = imagem(pasta, n);
      i.nome = [lado(n), cor(n)].filter(Boolean).join(' ') || i.nome;
      i.lado = lado(n).toLowerCase();
      i.cor = cor(n);
      return i;
    }),
  };
}

// ---------- montagem ----------

function videos(pasta) {
  if (existsSync(DRIVE_VIDEOS)) {
    for (const sub of listar(DRIVE_VIDEOS).pastas.filter((p) => p !== PASTA_CAPAS)) {
      for (const arq of readdirSync(join(DRIVE_VIDEOS, sub))) {
        if (!(VIDEOS[sub] && VIDEOS[sub][arq])) avisos.push('Vídeo no Drive fora da lista VIDEOS do gerador: ' + sub + '/' + arq);
      }
    }
  }
  return Object.entries(VIDEOS).map(([sub, lista]) => {
    const nome = nomeDeExibicao(sub);
    return {
      id: idDe(nome),
      nome,
      modo: 'videos',
      projetos: Object.entries(lista)
        .map(([arq, v]) => {
          const pastaV = join(pasta, sub);
          const capa = basename(arq, extname(arq)) + '.webp';
          const faltam = [arq, capa].filter((n) => !existsSync(join(pastaV, n)));
          if (faltam.length) {
            faltam.forEach((n) => avisos.push('Vídeo fora do site, falta em web/: ' + join(pastaV, n).slice(RAIZ.length + 1)));
            return null;
          }
          return { id: idDe(v), nome: v, video: caminhoWeb(join(pastaV, arq)), capa: imagem(pastaV, capa), imagens: [] };
        })
        .filter(Boolean),
    };
  });
}

function area(nomePasta) {
  const pasta = join(PORTFOLIO, nomePasta);
  const nome = nomeDeExibicao(nomePasta);
  const saida = { id: idDe(nome), nome, categorias: [] };
  if (nomePasta === 'AUDIOVISUAL') {
    saida.categorias = videos(pasta);
    return comCapas(saida, pasta);
  }
  const ordem = (n) => (CATEGORIAS.includes(n) ? CATEGORIAS.indexOf(n) : CATEGORIAS.length);
  for (const sub of listar(pasta).pastas.filter((p) => p !== PASTA_CAPAS).sort((a, b) => ordem(a) - ordem(b))) {
    const pastaSub = join(pasta, sub);
    const { pastas, imagens } = listar(pastaSub);
    const cat = { id: idDe(nomeDeExibicao(sub)), nome: nomeDeExibicao(sub) };
    if (!pastas.length) {
      // Sem subpastas: a categoria é uma galeria só (como as de fotografia).
      cat.modo = 'galeria';
      cat.imagens = imagens.map((n) => imagem(pastaSub, n));
    } else {
      cat.modo = MODOS[sub] || 'grade';
      if (imagens.length) avisos.push('Imagens soltas fora de projeto, ignoradas: ' + pastaSub.slice(RAIZ.length + 1) + ' (' + imagens.join(', ') + ')');
      cat.projetos = pastas
        .map((p) => {
          const pastaP = join(pastaSub, p);
          const lista = listar(pastaP).imagens;
          if (!lista.length) {
            avisos.push('Projeto sem imagem, fora do site: ' + pastaP.slice(RAIZ.length + 1));
            return null;
          }
          const nomeP = nomeDeExibicao(p);
          const corpo = cat.modo === 'apresentacao' ? apresentacao(pastaP, lista) : cat.modo === 'camisas' ? camisas(pastaP, lista) : { imagens: lista.map((n) => imagem(pastaP, n)) };
          return { id: idDe(nomeP), nome: nomeP, ...corpo };
        })
        .filter(Boolean);
    }
    saida.categorias.push(cat);
  }
  return comCapas(saida, pasta);
}

// Põe em .capa da área, da categoria ou do projeto cada imagem da pasta CAPAS, pela tabela CAPAS.
function comCapas(saida, pasta) {
  const pastaCapas = join(pasta, PASTA_CAPAS);
  if (!existsSync(pastaCapas)) return saida;
  const achar = (lista, nomePasta) => (lista || []).find((x) => x.id === idDe(nomeDeExibicao(nomePasta)));
  for (const arq of listar(pastaCapas).imagens) {
    const alvo = CAPAS[basename(arq, extname(arq)).normalize('NFC')];
    const onde = join(pastaCapas, arq).slice(RAIZ.length + 1);
    if (!alvo) {
      avisos.push('Capa fora da tabela CAPAS, ignorada: ' + onde);
      continue;
    }
    const cat = alvo[0] && achar(saida.categorias, alvo[0]);
    const dono = !alvo.length ? saida : alvo.length === 1 ? cat : cat && achar(cat.projetos, alvo[1]);
    if (dono) dono.capa = imagem(pastaCapas, arq);
    else avisos.push('Capa sem a pasta que ela cobre (' + alvo.join(' > ') + '): ' + onde);
  }
  return saida;
}

const pastasAreas = existsSync(PORTFOLIO) ? listar(PORTFOLIO).pastas : [];
const ordem = [...AREAS, ...pastasAreas.filter((p) => !AREAS.includes(p))];
const dados = { gerado: new Date().toISOString().slice(0, 10), areas: ordem.filter((p) => pastasAreas.includes(p) || p === 'AUDIOVISUAL').map(area) };

const texto =
  '// Gerado por ferramentas/gerar-portfolio.mjs em ' + dados.gerado + '. Não edite à mão: rode o gerador de novo.\n' +
  '// Script comum (não JSON) para o site abrir também com duplo clique, por file://.\n' +
  'window.HGM_PORTFOLIO = ' + JSON.stringify(dados, null, 1) + ';\n';
writeFileSync(SAIDA, texto);

let projetos = 0;
let imagens = 0;
for (const a of dados.areas)
  for (const c of a.categorias) {
    imagens += (c.imagens || []).length;
    for (const p of c.projetos || []) {
      projetos++;
      imagens += p.imagens.length;
    }
  }
console.log('dados/portfolio.js: ' + dados.areas.length + ' áreas, ' + projetos + ' projetos e vídeos, ' + imagens + ' imagens.');
avisos.forEach((a) => console.log('Aviso: ' + a));
