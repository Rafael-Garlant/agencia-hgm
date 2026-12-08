// Países com atuação da Agência HGM, mostrados no globo.
// Um país por linha: o código ISO 3166-1 de duas letras, em maiúsculas, e o nome que aparece na tela.
// Para acrescentar, copie a linha abaixo para dentro da lista e troque XX e o nome:
//   { codigo: 'XX', nome: 'Nome do país' },
// Só entra país confirmado pela agência. Código errado não quebra o globo: o nome aparece na lista, mas o país não acende.
window.HGM_PAISES = [
  { codigo: 'BR', nome: 'Brasil' },
  { codigo: 'AR', nome: 'Argentina' },
  { codigo: 'MX', nome: 'México' },
  { codigo: 'US', nome: 'Estados Unidos' },
  { codigo: 'CA', nome: 'Canadá' },
  { codigo: 'IN', nome: 'Índia' },
];

// Base da agência: ponto de partida das linhas até cada país.
window.HGM_BASE = { nome: 'São Paulo', codigoPais: 'BR', lat: -23.55, lon: -46.63 };
