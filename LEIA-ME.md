# Site da Agência HGM

HTML, CSS e JS puros, sem build e sem servidor. Abre com duplo clique no `index.html`, no GitHub Pages e no domínio.

## Acrescentar um projeto
1. Ponha a pasta com as imagens em WebP (lado maior até 2000 px) dentro de `web\PORTFÓLIO\<ÁREA>\<CATEGORIA>\`.
   - Identidade visual: `pagina-01.webp`, `pagina-02.webp`... para páginas separadas; `fatia-01.webp`, `fatia-02.webp`... para uma página alta cortada em pedaços (o site emenda as fatias).
   - Uniformes: a pasta `JERSEY <TIME>`, com `FRENTE`/`COSTAS` e `BRANCA`/`PRETA` no nome dos arquivos.
   - Fotografia: as fotos direto na pasta da categoria (cada categoria é uma galeria).
2. Na raiz do site, rode `node ferramentas\gerar-portfolio.mjs`. Ele reescreve `dados\portfolio.js`.
3. Nome de exibição diferente do nome da pasta: acrescente em `NOMES`, no topo do gerador, e rode de novo.

Vídeo novo: acrescente o arquivo e o nome em `VIDEOS`, no topo do gerador, e rode de novo. Os vídeos ainda aparecem só como espaço reservado.

## Formulário
A chave do Web3Forms fica em `js\config.js`, no campo `WEB3FORMS`. A HGM cria a conta grátis em web3forms.com com o e-mail que vai receber as mensagens. Sem a chave, o formulário confere os campos e avisa que o envio ainda não está ligado.

## Acrescentar um país
Em `globo\paises.js`, copie uma linha da lista e troque o código de duas letras e o nome. Se o país passar de cinco, troque também o `+5` em `index.html` (`data-conta="5"`).

## Ao ir para hgmdesign.com.br
- Tire `<meta name="robots" content="noindex">` de todas as páginas (`index`, `projetos`, `sobre`, `contato`, `privacidade`).
- Troque `https://rafael-garlant.github.io/agencia-hgm/` por `https://hgmdesign.com.br/` no `og:image` das mesmas páginas.
- A política de privacidade é provisória: a HGM revisa o texto em `privacidade.html`.
