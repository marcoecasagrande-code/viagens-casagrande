# Gera o index.html do site a partir do arquivo do app (caderno-viagem.html, a versão do Claude).
# Uso: python3 tools/gerar-index.py caminho/para/caderno-viagem.html
import sys, pathlib, re
src = pathlib.Path(sys.argv[1]).read_text(encoding="utf-8")
sw = pathlib.Path("sw.js"); swt = sw.read_text(encoding="utf-8")
n = int(re.search(r"viagens-v(\d+)", swt).group(1)) + 1
ver = "viagens-v%d" % n
sw.write_text(re.sub(r"viagens-v\d+", ver, swt, count=1), encoding="utf-8")
title = "<title>Viagens e Eventos Casagrande</title>"
src = re.sub(r"<title>.*?</title>", "", src, count=1).replace('<meta name="claude:viewport-fit-sides" content="cover">', "", 1)
head = """<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
""" + title + """
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="app-ver" content="@@VER@@"><meta name="theme-color" content="#0E131D"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Viagens"><meta name="mobile-web-app-capable" content="yes">
<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png?v=2"><link rel="apple-touch-icon" href="apple-touch-icon.png?v=2">
<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script><script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script><script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
<script src="firebase-shim.js"></script>
</head>
<body>
""".replace("@@VER@@", ver)
out = head + src + "\n</body>\n</html>\n"
pathlib.Path("index.html").write_text(out, encoding="utf-8")
print("index.html gerado:", len(out), "bytes ·", ver)
