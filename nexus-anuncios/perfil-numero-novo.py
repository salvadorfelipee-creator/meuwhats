# 01/12/2026: foto do perfil do WhatsApp da Nexus, desenhada a partir da marca (fundo verde, quadro claro, "n" e ponto).
# Uso: python nexus-anuncios/perfil-numero-novo.py <saida.png>
import sys
from playwright.sync_api import sync_playwright

SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640">
<rect width="640" height="640" fill="#243b30"/>
<rect x="100" y="100" width="440" height="440" rx="96" fill="#f5f5ef"/>
<path d="M190 420V228H254V260C272 235 300 222 333 222C388 222 418 258 418 318V420H352V326C352 297 336 280 308 280C276 280 256 302 256 336V420Z" fill="#243b30"/>
<circle cx="458" cy="392" r="28" fill="#ef7457"/>
</svg>"""

with sync_playwright() as p:
    navegador = p.chromium.launch()
    pagina = navegador.new_page(viewport={"width": 640, "height": 640})
    pagina.set_content('<body style="margin:0">' + SVG)
    pagina.screenshot(path=sys.argv[1])
    navegador.close()
print("ok")
