#!/usr/bin/env python3
"""Publica gravações cifradas na caixa de entrada do app (inbox/caixa.json).

Uso: INBOX_KEY=<chave> python3 tools/caixa-add.py '<json>'   ou   ... @arquivo.json
<json> é uma lista de gravações, aplicadas em ordem pelo app na próxima vez que alguém da família abrir:
  {"op": "set" | "update" | "delete", "col": "reservas", "id": "mil-mirai", "data": {...campos...}}
Coleções: viagens, reservas, agenda, lugares, tarefas, avulsas, problemas.
- "set" grava o documento inteiro; "update" junta só os campos enviados; "delete" apaga.
- Datas como texto "2027-01-12" e horas como texto "06:55".
A chave fica só na configuração da família no app (Firestore) e nas tarefas; nunca grave a chave no repositório.
O arquivo só tem ts, iv e texto cifrado (AES-GCM). Itens com mais de 90 dias são retirados."""
import base64, json, os, sys, time
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def b64e(b): return base64.urlsafe_b64encode(b).decode().rstrip("=")
def b64d(t): return base64.urlsafe_b64decode(t + "=" * (-len(t) % 4))

key = b64d(os.environ["INBOX_KEY"].strip())
arg = sys.argv[1]
novos = json.load(open(arg[1:])) if arg.startswith("@") else json.loads(arg)
caminho = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "inbox", "caixa.json")
lista = json.load(open(caminho)) if os.path.exists(caminho) else []
agora = int(time.time() * 1000)
ts = max([agora] + [x.get("ts", 0) + 1 for x in lista])
manter = [x for x in lista if x.get("ts", 0) > agora - 90 * 86400000 or x.get("fixo")]
for o in novos:
    assert o.get("op") in ("set", "update", "delete") and o.get("col") and o.get("id"), o
    iv = os.urandom(12)
    ct = AESGCM(key).encrypt(iv, json.dumps(o, ensure_ascii=False).encode(), None)
    manter.append({"ts": ts, "iv": b64e(iv), "ct": b64e(ct)}); ts += 1
json.dump(manter, open(caminho, "w"), separators=(",", ":"))
print(f"{len(novos)} gravação(ões) publicada(s); {len(manter)} na caixa")
