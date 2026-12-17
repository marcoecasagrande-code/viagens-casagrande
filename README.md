# Viagens e Eventos Casagrande

App da família para viagens e eventos: viagens, reservas (voos, hotéis, shows), cronograma dia a dia, mapa e globo dos lugares visitados, sugestões, documentos e problemas na viagem.
Site: https://marcoecasagrande-code.github.io/viagens-casagrande

- `index.html`: o app (gerado a partir da versão do Claude com `tools/gerar-index.py`).
- `firebase-shim.js`: liga o app ao Firebase (login Google + Firestore), no mesmo projeto do Treinos e do Financeiro. Os dados ficam nas coleções `vg_*`, protegidas pelas regras de acesso da família (`firestore-regras.txt`); não ficam neste repositório.
- `inbox/caixa.json`: caixa de entrada cifrada (AES-GCM). As tarefas automáticas (reservas do Gmail, shows, status dos voos) publicam aqui com `tools/caixa-add.py`, e o app aplica as novidades quando alguém da família abre. A chave fica só na configuração da família no Firestore e nas tarefas; nunca neste repositório.

## Fonte
- `src/caderno-viagem.html`: fonte do app. Depois de editar, rode `python3 tools/gerar-index.py src/caderno-viagem.html` para gerar o `index.html`.
- `src/gas-Index.html`: a mesma página na versão antiga (Google Apps Script), guardada como referência.
