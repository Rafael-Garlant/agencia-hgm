# Site da Agência HGM

HTML, CSS e JS puros, sem build e sem servidor. Abre com duplo clique no `index.html`, no GitHub Pages e no domínio.

## Acrescentar um projeto
1. Ponha a pasta com as imagens em WebP (lado maior até 2000 px) dentro de `web\PORTFÓLIO\<ÁREA>\<CATEGORIA>\`.
   - Identidade visual: `pagina-01.webp`, `pagina-02.webp`... para páginas separadas; `fatia-01.webp`, `fatia-02.webp`... para uma página alta cortada em pedaços (o site emenda as fatias).
   - Uniformes: a pasta `JERSEY <TIME>`, com `FRENTE`/`COSTAS` e `BRANCA`/`PRETA` no nome dos arquivos.
   - Fotografia: as fotos direto na pasta da categoria (cada categoria é uma galeria).
2. Na raiz do site, rode `node ferramentas\gerar-portfolio.mjs`. Ele reescreve `dados\portfolio.js`.
3. Nome de exibição diferente do nome da pasta: acrescente em `NOMES`, no topo do gerador, e rode de novo.

## Acrescentar um vídeo
1. Ponha a versão leve em `web\PORTFÓLIO\AUDIOVISUAL\<CATEGORIA>\`: MP4 vertical 720×1280, H.264, com faststart, e ao lado a capa `.webp` com o mesmo nome.
2. Acrescente o arquivo e o nome de exibição em `VIDEOS`, no topo do gerador, e rode de novo. Se faltar o MP4 ou a capa, o gerador avisa e deixa o vídeo fora do site.

Nenhum vídeo baixa sozinho: cartões e listas mostram a capa; no computador, a prévia muda começa depois de ~400 ms com o mouse parado em cima e para ao sair; na página do vídeo, o player só baixa ao tocar.

## Formulário
A chave do Web3Forms fica em `js\config.js`, no campo `WEB3FORMS`. A HGM cria a conta grátis em web3forms.com com o e-mail que vai receber as mensagens. Sem a chave, o formulário confere os campos e avisa que o envio ainda não está ligado.

## Acrescentar um país
Em `globo\paises.js`, copie uma linha da lista e troque o código de duas letras e o nome. Se o país passar de cinco, troque também o `+5` em `index.html` (`data-conta="5"`).

## Câmera da Fotografia
`camera\camera.js` e `camera\camera.css` montam a câmera 3D no topo de `projetos.html?area=fotografia` (o `js\projetos.js` só a carrega nessa página). As fotos saem de `dados\portfolio.js`, área fotografia: foto nova na galeria entra sozinha na câmera.
Usa o Three.js do globo (`globo\lib\three.min.js`), baixado só no computador; no celular, no tablet e sem WebGL aparece a versão leve, em SVG.

## Logo 3D da abertura
`js\logo-3d.js` troca a imagem do logo, no topo do início, por um logo 3D com espessura, que gira de leve com o mouse, pode ser arrastado (solto, volta devagar) e balança devagar. Usa o Three.js do globo, baixado depois que a página carrega. No celular gira com o dedo de lado (o arrasto vertical continua rolando a página); sem WebGL e com movimento reduzido fica a imagem.
O contorno vem de `dados\logo-3d.js`. Se o logo mudar, troque `drive\LOGOTIPO HGM\só ícone.png` (PNG transparente) e, na raiz do site, rode `node ferramentas\gerar-logo-3d.mjs`.

## Ao ir para hgmdesign.com.br
- Tire `<meta name="robots" content="noindex">` de todas as páginas (`index`, `projetos`, `sobre`, `contato`, `privacidade`).
- Troque `https://rafael-garlant.github.io/agencia-hgm/` por `https://hgmdesign.com.br/` no `og:image` das mesmas páginas.
- A política de privacidade é provisória: a HGM revisa o texto em `privacidade.html`.
