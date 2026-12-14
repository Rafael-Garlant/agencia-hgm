# Gera web/800/: a versão de 800 px de largura de cada imagem de web/PORTFÓLIO/, no mesmo caminho, e das de web/SITES/, em web/800/SITES/.
# Uso, na raiz do site: python ferramentas/gerar-versoes-800.py   (depois, node ferramentas/gerar-portfolio.mjs)
# Precisa do Pillow com WebP. Só refaz o que mudou (data do arquivo ou ausência da versão).
import sys
from pathlib import Path
from PIL import Image

RAIZ = Path(__file__).resolve().parent.parent
DESTINO = RAIZ / 'web' / '800'
# Pasta de origem => onde ficam as versões dela.
ORIGENS = {RAIZ / 'web' / 'PORTFÓLIO': DESTINO, RAIZ / 'web' / 'SITES': DESTINO / 'SITES'}
LARGURA = 800
QUALIDADE = 80
EXTENSOES = {'.webp', '.jpg', '.jpeg', '.png'}

feitas = puladas = sem_versao = 0
esperadas = set()

imagens = [(o, d / o.relative_to(r)) for r, d in ORIGENS.items() for o in sorted(r.rglob('*'))]
for origem, destino in imagens:
    if not origem.is_file() or origem.suffix.lower() not in EXTENSOES:
        continue
    destino = destino.with_suffix('.webp')
    with Image.open(origem) as im:
        # Imagem que já cabe em 800 px usa a original: o site só põe o campo quando a versão existe.
        if im.width <= LARGURA:
            sem_versao += 1
            continue
        esperadas.add(destino)
        if destino.exists() and destino.stat().st_mtime >= origem.stat().st_mtime:
            puladas += 1
            continue
        altura = round(im.height * LARGURA / im.width)
        pequena = im.convert('RGBA' if 'A' in im.getbands() else 'RGB').resize((LARGURA, altura), Image.LANCZOS)
        destino.parent.mkdir(parents=True, exist_ok=True)
        pequena.save(destino, 'WEBP', quality=QUALIDADE, method=6)
        feitas += 1

# Versão de imagem que saiu de web/PORTFÓLIO/ não fica órfã.
removidas = 0
if DESTINO.exists():
    for velha in DESTINO.rglob('*.webp'):
        if velha not in esperadas:
            velha.unlink()
            removidas += 1

total = sum(f.stat().st_size for f in DESTINO.rglob('*.webp')) if DESTINO.exists() else 0
print(f'web/800: {feitas} feitas, {puladas} em dia, {sem_versao} já cabem em {LARGURA} px, {removidas} órfãs removidas, {total / 1e6:.1f} MB.')
