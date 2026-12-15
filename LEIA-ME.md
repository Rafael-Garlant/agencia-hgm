# Site da Agência HGM

HTML, CSS e JS puros, sem build e sem servidor. Abre com duplo clique no `index.html`, no GitHub Pages e no domínio.

## Acrescentar um projeto
1. Ponha a pasta com as imagens em WebP (lado maior até 2000 px) dentro de `web\PORTFÓLIO\<ÁREA>\<CATEGORIA>\`.
   - Identidade visual: `pagina-01.webp`, `pagina-02.webp`... para páginas separadas; `fatia-01.webp`, `fatia-02.webp`... para uma página alta cortada em pedaços (o site emenda as fatias).
   - Uniformes: a pasta `JERSEY <TIME>`, com `FRENTE`/`COSTAS` e `BRANCA`/`PRETA` no nome dos arquivos.
   - Fotografia: as fotos direto na pasta da categoria (cada categoria é uma galeria).
2. Na raiz do site, rode `python ferramentas\gerar-versoes-800.py` e depois `node ferramentas\gerar-portfolio.mjs`, que reescreve `dados\portfolio.js` (ver "Versões de 800 px das imagens").
3. Nome de exibição diferente do nome da pasta: acrescente em `NOMES`, no topo do gerador, e rode de novo.
4. Fica fora do site, a pedido, mesmo estando no Drive: `FOTOGRAFIA\EVENTOS\EMI 1 (2)`.

## Versões de 800 px das imagens
Cada imagem de `web\PORTFÓLIO\` com mais de 800 px de largura tem uma versão de 800 px em `web\800\`, no mesmo caminho (sempre `.webp`), para o celular não baixar 300 KB por cartão. O site usa `srcset`: a versão pequena nos cartões e a original onde a imagem aparece grande (apresentações) e no visualizador. Imagem de até 800 px usa a original.
Ao acrescentar ou trocar qualquer imagem, rode, nesta ordem e na raiz do site:
1. `python ferramentas\gerar-versoes-800.py` (precisa do Pillow; só refaz o que mudou, e apaga a versão de imagem que saiu);
2. `node ferramentas\gerar-portfolio.mjs`, que grava o caminho da versão no campo `m` de `dados\portfolio.js`. Se faltar a versão, ele avisa.
O tamanho que o navegador deve esperar de cada imagem (`sizes`) fica em `js\portfolio.js` (`TAMANHO_CARTAO`) e, nas imagens grandes, em `js\projetos.js` (opção `tamanhos`).

## Trocar uma capa
As capas que a HGM escolhe ficam na pasta `CAPAS` da área, no Drive (`DESIGN\CAPAS`), e não viram categoria. As dos projetos de identidade visual (Branca, Driver's Den e Havoc) vieram numa pasta própria, `PORTFÓLIO\IDENTIDADE VISUAL`; no site, ficam com as outras, em `DESIGN\CAPAS`. Ponha o `.webp` (até 1200 px de largura) em `web\PORTFÓLIO\<ÁREA>\CAPAS\`, diga em `CAPAS`, no topo do gerador, o que ele cobre (a área, uma categoria ou um projeto) e rode o gerador. Sem capa, vale a primeira imagem.

## Acrescentar um vídeo
1. Ponha a versão leve em `web\PORTFÓLIO\AUDIOVISUAL\<CATEGORIA>\`: MP4 vertical 720×1280, H.264, com faststart, e ao lado a capa `.webp` com o mesmo nome.
2. Acrescente o arquivo e o nome de exibição em `VIDEOS`, no topo do gerador, e rode de novo. Se faltar o MP4 ou a capa, o gerador avisa e deixa o vídeo fora do site.

Nenhum vídeo baixa sozinho: cartões e listas mostram a capa; no computador, a prévia muda começa depois de ~400 ms com o mouse parado em cima e para ao sair; na página do vídeo, o player só baixa ao tocar.

## Acrescentar um site
A lista fica em `dados/sites.js`, que a página `sites.html`, o cartão do início e o bloco de Projetos leem. Para cada site:
1. Tire os prints: a primeira tela do computador em 1600×1000 (o cartão de Projetos), a página inteira na mesma largura (a janela da página Sites, que desce sozinha) e a primeira tela do celular em 390×664 com escala 2 (780×1328). A 1440 px, o logo do Studio R Decor sai cortado no próprio site. Antes do print da página inteira, role até o fim, para o que aparece ao rolar estar na tela, e corte o que sair vazio: a parte presa da Z4U (que corre de lado enquanto se rola) e o feed do Instagram do Studio R Decor, cujas fotos o Instagram recusa (erro 403), saíam em branco. Reduza a página inteira para 1200 px de largura.
2. Salve em `web\SITES\<id>-pc.webp`, `web\SITES\<id>-pagina.webp` e `web\SITES\<id>-celular.webp` e rode `python ferramentas\gerar-versoes-800.py`, que faz a versão de 800 px em `web\800\SITES\`.
3. Copie um item em `dados/sites.js` e troque o id (o mesmo dos nomes das imagens), o nome, o tipo, o texto e o endereço.

A capa do cartão do início é a `CAPA CRIAÇÃO DE SITES` do Drive (`PORTFÓLIO\CRIAÇÃO DE SITES`), em `web\SITES\capa.webp` (até 1200 px de largura). Trocou, rode o script das versões de 800 px e, se a altura mudar, acerte `HGM_SITES_CAPA` em `dados/sites.js`.

## Formulário
A chave do Web3Forms fica em `js\config.js`, no campo `WEB3FORMS`. A HGM cria a conta grátis em web3forms.com com o e-mail que vai receber as mensagens. Sem a chave, o formulário confere os campos e avisa que o envio ainda não está ligado.

## Acrescentar um país
Em `globo\paises.js`, copie uma linha da lista e troque o código de duas letras e o nome. Se o país passar de cinco, troque também o `+5` em `index.html` (`data-conta="5"`).

## Câmera da Fotografia
`camera\camera.js` e `camera\camera.css` montam a câmera 3D na capa de `projetos.html?area=fotografia`, sem fundo, à direita do título (abaixo de 900 px, sob ele); o `js\projetos.js` só a carrega nessa página.
As fotos saem de `dados\portfolio.js`, área fotografia: foto nova na galeria entra sozinha na câmera.
Usa o Three.js do globo (`globo\lib\three.min.js`). Monta em 3D em qualquer aparelho, com resolução de no máximo 1,5 vez no toque (arrastar de lado gira, o arrasto vertical rola a página); sem WebGL aparece a versão leve, em SVG.

## 3D da capa do Design, do Audiovisual e de Sites
`capa-3d\` monta, no mesmo lugar e do mesmo jeito que a câmera, a Pen Tool, a ferramenta Caneta (`caneta.js`), no Design e a linha do tempo de edição (`linha.js`, vídeos e capas de `dados\portfolio.js`) no Audiovisual; `nucleo.js` é o comum aos dois. Na Pen Tool, arrastar gira, e "Traçar curva" (ou o clique e o toque na caneta) clica a âncora e puxa as alças da curva de Bézier para outra direção. A linha do tempo veio da proposta em `opcoes-3d\`, mas não depende dela.

Na página Sites, o notebook (`notebook.js`, baixado por `js\sites.js`) monta na tela um site inventado: o endereço, o esboço tracejado e um bloco por vez, com a seleção e o cursor de um programa de design; pronto, fica uns 4 s e outro começa, com outro layout (`LAYOUTS`), outras cores (`PALETAS`) e outra marca (`MARCAS`), as três listas no topo do arquivo. "Montar outro site" (ou o clique no notebook) recomeça; o botão ao lado pausa. A tela é desenhada pelo código, sem imagem de fora, e por isso funciona também por file://. Sem 3D, o notebook vira um de frente, em 2D, com a mesma montagem; com movimento reduzido, esse notebook mostra o site já pronto, sem a pausa.
Por file://, os blocos da linha do tempo ficam sem a capa (o navegador barra imagem no 3D); o monitor mostra a capa, e no site publicado ela aparece também nos blocos. Montam em 3D também no celular e no tablet, com resolução de no máximo 1,5 vez no toque; com movimento reduzido e sem WebGL fica a versão leve, sem baixar o Three.js.
Parados (só balançando ou girando sozinhos), o logo do início, o globo, a câmera e a caneta desenham a 30 quadros por segundo e voltam ao ritmo da tela quando alguém mexe; animação nova num deles precisa marcar o quadro como ativo, senão roda a 30. Nas capas, o objeto define `calmo()` para isso, e `ambiente: false` dispensa o reflexo de estúdio. A linha do tempo e o notebook ficam a 60, porque andam sozinhos; a tela do notebook é desenhada pelo processador (`willReadFrequently`), porque a cópia de uma tela acelerada para o 3D a cada quadro travava a placa de vídeo. As faixas do topo do início (`js\inicio.js`) também caem para 30 sem mouse em cima ou com ele parado há 1 s.
O tamanho dos três objetos fica em `.capa-objeto`, no `css\site.css`: `--objeto-altura` é a altura da cena e `--objeto-sangra` o quanto o desenho passa dela sem ocupar espaço, para girar sem cortar. Os botões de baixo (`.objeto-rodape`) são os mesmos nos três.

## Logo 3D da abertura
`js\logo-3d.js` troca a imagem do logo, no topo do início, por um logo 3D com espessura, que gira de leve com o mouse, pode ser arrastado (solto, volta devagar) e balança devagar. Usa o Three.js do globo, baixado depois que a página carrega. No celular gira com o dedo de lado (o arrasto vertical continua rolando a página); sem WebGL e com movimento reduzido fica a imagem.
O contorno vem de `dados\logo-3d.js`. Se o logo mudar, troque `drive\LOGOTIPO HGM\só ícone.png` (PNG transparente) e, na raiz do site, rode `node ferramentas\gerar-logo-3d.mjs`.

## Tela de carregamento
O script curto no `<head>` de cada página escolhe a versão antes do primeiro desenho; `js\carregamento.js` (no começo do `<body>`) faz o resto.
- **Completa:** quando a pessoa não passou pelo site nas últimas 24 horas (a hora da visita fica no navegador, em `hgm-visita`). O ícone se desenha, o nome do logo Extenso aparece ao lado e a barra mostra o progresso real (página, fonte, imagens, `load`). Dura de 1,5 s a 3,5 s, e mais ~1 s de saída. Para ver quando quiser: acrescente `?intro` ao endereço (`index.html?intro`).
- **Rápida:** nas outras aberturas, ao recarregar e na troca de página. Ícone pequeno e uma linha; no máximo ~0,7 s.
- Clique, toque, tecla ou rolagem pulam. Com movimento reduzido, ou sem JS, não há tela. Se o JS falhar, o CSS tira a tela sozinho (4,5 s na completa, 1,4 s na rápida).
- O ícone vem do contorno de `dados\logo-3d.js`: trocou o logo, rode o gerador do logo 3D e a tela acompanha.

## Barra de rolagem
As cores e a largura ficam no `:root` de `css\site.css`: `--rolagem-largura`, `--rolagem-largura-firefox`, `--rolagem-trilho`, `--rolagem-polegar` e `--rolagem-polegar-foco`.

## Ao ir para hgmdesign.com.br
- Tire `<meta name="robots" content="noindex">` de todas as páginas (`index`, `projetos`, `sobre`, `contato`, `privacidade`). O `404.html` fica com ele: é a página de endereço que não existe.
- Troque `https://rafael-garlant.github.io/agencia-hgm/` por `https://hgmdesign.com.br/` no `og:image` das mesmas páginas.
- A política de privacidade é provisória: a HGM revisa o texto em `privacidade.html`.
