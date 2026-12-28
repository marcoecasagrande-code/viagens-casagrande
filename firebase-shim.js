/* Viagens e Eventos Casagrande — versão independente do Claude.
   Faz o papel de window.claude.use("db" | "user" | "assets") usando o Firebase (Firestore + login Google),
   para que o mesmo código do app funcione fora do Claude. Usa o mesmo projeto do Treinos e do Financeiro,
   com o mesmo login da família. Os dados das viagens ficam nas coleções com prefixo "vg_". */
(() => {
  const CFG = {
    apiKey: "AIzaSyBajf8IHC6VQ_NSrksyMHCkTfdHM-Zki6o",
    authDomain: "treinos-casagrande.firebaseapp.com",
    projectId: "treinos-casagrande",
    storageBucket: "treinos-casagrande.firebasestorage.app",
    messagingSenderId: "784923030606",
    appId: "1:784923030606:web:bae344cc4d2477819dff1f"
  };
  const GOOGLE_CLIENT_ID = "784923030606-n7g9udsuq4dihor1hn1et2trih3pdf3j.apps.googleusercontent.com";
  const PFX = "vg_";
  firebase.initializeApp(CFG);
  const auth = firebase.auth(), fs = firebase.firestore();
  try { fs.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch {}
  window.__fbLogin = true;

  // O Firestore não aceita lista dentro de lista: guarda como objeto e desfaz na leitura.
  const enc = v => Array.isArray(v) ? (v.some(Array.isArray) ? { __lista: v.map(x => Array.isArray(x) ? { __lista: x.map(enc) } : enc(x)) } : v.map(enc))
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, enc(x)])) : v;
  const dec = v => Array.isArray(v) ? v.map(dec) : v && typeof v === "object" ? ("__lista" in v && Object.keys(v).length === 1 ? dec(v.__lista) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)]))) : v;
  const erro = e => { const x = new Error(e && e.message || "erro"); x.code = e && e.code === "permission-denied" ? "invalid_argument" : e && e.code === "resource-exhausted" ? "quota_exceeded" : e && e.code === "unavailable" ? "unavailable" : (e && e.code) || "erro"; return x; };
  const snap = s => ({ id: s.id, exists: s.exists, data: () => s.exists ? dec(s.data()) : undefined, metadata: s.metadata });
  const qsnap = q => ({ docs: q.docs.map(snap), size: q.size, empty: q.empty, metadata: q.metadata });
  const docApi = ref => ({ id: ref.id,
    get: async () => { try { return snap(await ref.get()); } catch (e) { throw erro(e); } },
    set: async d => { try { await ref.set(enc(d)); } catch (e) { throw erro(e); } },
    update: async d => { try { const x = enc(d || {}); const ks = Object.keys(x); if (ks.length) await ref.set(x, { mergeFields: ks }); } catch (e) { throw erro(e); } }, /* troca cada campo inteiro (não mistura mapas antigos com os novos) */
    delete: async () => { try { await ref.delete(); } catch (e) { throw erro(e); } },
    onSnapshot: (fn, err) => ref.onSnapshot({ includeMetadataChanges: true }, s => fn(snap(s)), e => err && err(erro(e))) });
  const queryApi = (q, col) => ({
    where: (...a) => queryApi(q.where(...a), col), orderBy: (...a) => queryApi(q.orderBy(...a), col), limit: n => queryApi(q.limit(n), col),
    get: async () => { try { return qsnap(await q.get()); } catch (e) { throw erro(e); } },
    onSnapshot: (fn, err) => q.onSnapshot({ includeMetadataChanges: true }, s => fn(qsnap(s)), e => err && err(erro(e))),
    doc: id => docApi(id ? col.doc(id) : col.doc()) });
  const nomeCol = c => PFX + String(c).replace(/^\/+/, "");
  const db = { collection: c => { const r = fs.collection(nomeCol(c)); return queryApi(r, r); }, doc: p => docApi(fs.doc(nomeCol(p))) };
  let atual = null;
  const NOMES = { "marcoecasagrande@gmail.com": "Marco", "moemapina@gmail.com": "Moema", "alicecarvalhocasagrande@gmail.com": "Alice" };
  const nomeDe = u => (u && (NOMES[(u.email || "").toLowerCase()] || (u.displayName || "").split(" ")[0])) || "";
  const user = { id: async () => atual && atual.uid, me: async () => ({ id: atual && atual.uid, name: nomeDe(atual), email: atual && atual.email || "" }),
    isOwner: () => true, canEdit: () => true, can: () => true, profiles: async ids => Object.fromEntries((ids || []).map(i => [i, { name: i === (atual && atual.uid) ? nomeDe(atual) : "" }])) };

  /* ---------- arquivos (fotos e documentos da aba "Problemas na viagem") ----------
     Ficam no próprio Firestore, em pedaços de até 700 KB (coleção vg_arquivos), e só a família lê.
     O endereço guardado no app é "arq:<id>"; ao tocar no link, o arquivo é montado e aberto. */
  const PED = 700000;
  const b64 = buf => { let s = ""; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const assets = {
    upload: async blob => {
      if (blob.size > 10e6) throw new Error("Arquivo com mais de 10 MB");
      const data = b64(await blob.arrayBuffer()); const n = Math.ceil(data.length / PED) || 1;
      const ref = fs.collection(PFX + "arquivos").doc(); const id = ref.id;
      for (let i = 1; i < n; i++) await fs.collection(PFX + "arquivos").doc(id + "_" + i).set({ parte: data.slice(i * PED, (i + 1) * PED) });
      await ref.set({ tipo: blob.type || "application/octet-stream", nome: blob.name || "", tamanho: blob.size, partes: n, parte: data.slice(0, PED), criado: Date.now() });
      return { id, url: "arq:" + id, sizeBytes: blob.size, contentType: blob.type || "" };
    },
    list: async () => ({ assets: [], usage: {} }),
    delete: async id => { try { const d = await fs.collection(PFX + "arquivos").doc(id).get(); const n = d.exists ? d.data().partes || 1 : 1; for (let i = 1; i < n; i++) await fs.collection(PFX + "arquivos").doc(id + "_" + i).delete(); await fs.collection(PFX + "arquivos").doc(id).delete(); } catch {} }
  };
  const cacheArq = {};
  async function abreArq(id) {
    if (cacheArq[id]) return cacheArq[id];
    const d = await fs.collection(PFX + "arquivos").doc(id).get(); if (!d.exists) throw new Error("arquivo não encontrado");
    const m = d.data(); let s = m.parte || "";
    for (let i = 1; i < (m.partes || 1); i++) { const p = await fs.collection(PFX + "arquivos").doc(id + "_" + i).get(); s += p.exists ? p.data().parte : ""; }
    const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return cacheArq[id] = URL.createObjectURL(new Blob([a], { type: m.tipo || "application/octet-stream" }));
  }
  document.addEventListener("click", async e => {
    const a = e.target.closest && e.target.closest('a[href^="arq:"]'); if (!a) return;
    e.preventDefault(); const w = window.open("", "_blank");
    try { const u = await abreArq(a.getAttribute("href").slice(4)); if (w) w.location = u; else location.href = u; } catch (x) { if (w) w.close(); alert("Não consegui abrir o arquivo."); }
  }, true);
  const trocaImgs = root => (root.querySelectorAll ? root.querySelectorAll('img[src^="arq:"]') : []).forEach(async im => {
    const id = im.getAttribute("src").slice(4); im.removeAttribute("src"); try { im.src = await abreArq(id); } catch {} });
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && (n.matches && n.matches('img[src^="arq:"]') ? trocaImgs(n.parentNode || n) : trocaImgs(n))))).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- caixa de entrada (novidades das tarefas automáticas) ----------
     As tarefas que leem o Gmail e o status dos voos publicam em inbox/caixa.json itens cifrados (AES-GCM).
     A chave fica só na configuração da família no Firestore (vg_config/inbox). Cada item é uma gravação:
     {op: "set" | "update" | "delete", col, id, data}. O app aplica os itens novos (ts maior que o último aplicado). */
  const deB64u = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((t.length + 3) % 4)), c => c.charCodeAt(0));

  /* importação única de fotos de documentos (passaportes/vistos): link .../#docs=<chave>&arq=<arquivo>.
     A chave vem só no link, não é guardada; cada foto vai para vg_arquivos e o endereço para vg_docfotos/<id do Drive>. */
  async function importaDocs() {
    const m = location.hash.match(/docs=([A-Za-z0-9_-]{20,})&arq=([A-Za-z0-9_.-]+\.json)/); if (!m) return 0;
    history.replaceState(null, "", location.pathname + location.search);
    const r = await fetch("inbox/" + m[2] + "?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) throw new Error("arquivo de importação não encontrado");
    const lista = await r.json();
    const key = await crypto.subtle.importKey("raw", deB64u(m[1]), "AES-GCM", false, ["decrypt"]);
    let n = 0;
    for (const it of lista) {
      const bin = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64u(it.iv) }, key, deB64u(it.ct));
      const blob = new Blob([bin], { type: it.tipo || "image/jpeg" });
      const up = await assets.upload(blob);
      await fs.collection(PFX + "docfotos").doc(it.id).set({ arq: up.url, nome: it.nome || "", em: new Date().toISOString(), por: "importação" });
      n++;
    }
    return n;
  }
  /* tripMatch: {nome, ini, fim, datasDaViagem} liga a gravação à viagem do app cujo nome contém "nome" e cujas datas
     cruzam ini–fim (ou, se a viagem tiver data aproximada, o mesmo ano). Sem viagem achada, vai para as avulsas. */
  let viagensCx = null;
  const semAc = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  async function ligaViagem(o) {
    const m = o.tripMatch || {}; delete o.tripMatch;
    if (!viagensCx) { try { viagensCx = (await fs.collection(PFX + "viagens").get()).docs.map(d => ({ id: d.id, ...d.data() })); } catch { viagensCx = []; } }
    const nm = semAc(m.nome), ini = m.ini || "", fim = m.fim || ini;
    const cand = viagensCx.filter(v => semAc(v.nome).includes(nm));
    const cruza = v => !ini || (!v.aprox && (v.inicio || "") <= fim && (v.fim || v.inicio || "") >= ini);
    const mesmoAno = v => !ini || (v.inicio || "").slice(0, 4) === ini.slice(0, 4);
    const v = cand.find(cruza) || cand.filter(mesmoAno).sort((a, b) => (b.inicio || "").localeCompare(a.inicio || ""))[0];
    o.data = o.data || {};
    if (!v) { o.col = "avulsas"; o.data.tripId = null; return; }
    o.data.tripId = v.id;
    if (m.datasDaViagem && v.inicio && !v.aprox) { o.data.inicio = v.inicio; o.data.fim = v.fim || v.inicio; }
  }
  async function lerCaixa() {
    viagensCx = null;
    const cfgRef = fs.collection(PFX + "config").doc("inbox");
    // a chave chega uma vez pelo link .../#chave=XXXX e fica guardada para a família
    const m = location.hash.match(/chave=([A-Za-z0-9_-]{20,})/);
    if (m) { await cfgRef.set({ key: m[1] }, { merge: true }); history.replaceState(null, "", location.pathname + location.search); }
    const cs = await cfgRef.get(); const cfg = cs.exists ? cs.data() : {};
    if (!cfg.key) return 0;
    let lista; try { const r = await fetch("inbox/caixa.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return 0; lista = await r.json(); } catch { return 0; }
    const ult = cfg.ts || 0; const novos = (lista || []).filter(x => (x.ts || 0) > ult).sort((a, b) => a.ts - b.ts);
    if (!novos.length) return 0;
    const key = await crypto.subtle.importKey("raw", deB64u(cfg.key), "AES-GCM", false, ["decrypt"]);
    let feitos = 0, maior = ult, lote = fs.batch(), noLote = 0;
    for (const it of novos) {
      try {
        const txt = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64u(it.iv) }, key, deB64u(it.ct)));
        const o = JSON.parse(txt);
        if (o.tripMatch && o.op !== "delete") await ligaViagem(o);
        const ref = fs.collection(PFX + o.col).doc(String(o.id));
        if (o.op === "delete") lote.delete(ref); else if (o.op === "update") { const x = enc(o.data || {}); if (Object.keys(x).length) lote.set(ref, x, { mergeFields: Object.keys(x) }); } else lote.set(ref, enc(o.data || {}));
        feitos++; noLote++; maior = Math.max(maior, it.ts || 0);
        if (noLote >= 400) { await lote.commit(); lote = fs.batch(); noLote = 0; await cfgRef.set({ ts: maior }, { merge: true }); }
      } catch (e) { maior = Math.max(maior, it.ts || 0); }
    }
    if (noLote) await lote.commit();
    await cfgRef.set({ ts: maior, aplicadoEm: new Date().toISOString(), aplicadoPor: atual && atual.email || "" }, { merge: true });
    return feitos;
  }

  /* ---------- tela de entrada (login Google) — só a família tem acesso (regras do Firestore) ---------- */
  const css = `#fb-login{position:fixed;inset:0;z-index:99999;background:#0B1019;background-image:radial-gradient(circle,#222C3D 1.1px,transparent 1.5px);background-size:9px 9px;display:flex;align-items:center;justify-content:center;padding:24px;font-family:Inter,system-ui,sans-serif;color:#E8ECF4;color-scheme:dark}
  #fb-login .box{background:#1D2636;border:1px solid #323E54;border-radius:22px;padding:28px 24px;max-width:360px;width:100%;text-align:center;box-shadow:0 12px 40px rgba(0,0,0,.45)}
  #fb-login img{width:88px;height:88px;border-radius:20px}#fb-login h1{font:700 26px "Bricolage Grotesque",Inter,sans-serif;margin:12px 0 4px;color:#E8ECF4;letter-spacing:-.02em;line-height:1.1}#fb-login h1 span{color:#FF9A4D}
  #fb-login p{color:#A3ADBF;font-size:14px;margin:0 0 18px}#fb-login button{width:100%;border:0;border-radius:14px;padding:14px;font:600 16px Inter,sans-serif;background:linear-gradient(140deg,#FFD3AE 0%,#FDBA87 55%,#F6A06A 100%);color:#5A2A0C;cursor:pointer}
  #fb-login .sec{background:#273144;color:#E8ECF4;margin-top:10px}#fb-login #fb-gis{display:flex;justify-content:center;min-height:44px}#fb-login .err{color:#FF8A80;font-size:13px;margin-top:12px;min-height:1em}`;
  let tela = null;
  function mostrarLogin(msg, sair) {
    if (!tela) { const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st); tela = document.createElement("div"); tela.id = "fb-login"; document.body.appendChild(tela); }
    tela.innerHTML = `<div class="box"><img src="icon-192.png" alt=""><h1>Viagens e Eventos <span>Casagrande</span></h1><p>Entre com a sua conta Google da família.</p>
      ${sair ? `<button id="fb-sair">Entrar com outra conta</button>` : `<div id="fb-gis"></div><button id="fb-entrar" class="sec">Outra forma de entrar</button>`}<div class="err"></div></div>`;
    tela.querySelector(".err").textContent = msg || "";
    tela.hidden = false;
    if (!sair) botaoGoogle();
    const b = tela.querySelector("#fb-entrar"); if (b) b.onclick = entrar;
    const s = tela.querySelector("#fb-sair"); if (s) s.onclick = () => auth.signOut();
  }
  let gisPronto = null;
  function botaoGoogle() {
    gisPronto ||= new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
    gisPronto.then(() => {
      google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, ux_mode: "popup", auto_select: false, itp_support: true,
        callback: async r => { try { await auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(r.credential)); }
          catch (e) { mostrarLogin("Não deu para entrar (" + ((e && e.code) || "erro") + "). Tente de novo."); } } });
      const alvo = document.getElementById("fb-gis");
      if (alvo) google.accounts.id.renderButton(alvo, { theme: "filled_blue", size: "large", shape: "pill", text: "signin_with", locale: "pt-BR", width: Math.min(312, alvo.clientWidth || 300) });
    }).catch(() => { const e = tela && tela.querySelector(".err"); if (e) e.textContent = "Não consegui carregar o botão do Google. Use “Outra forma de entrar”."; });
  }
  async function entrar() {
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
    try { await auth.signInWithPopup(p); }
    catch (e) { if (e && /popup-blocked|operation-not-supported|popup-closed-by-browser/.test(e.code || "")) return auth.signInWithRedirect(p); mostrarLogin(e && e.code === "auth/popup-closed-by-user" ? "" : "Não deu para entrar. Tente de novo."); }
  }
  let liberar; const pronto = new Promise(r => liberar = r); let aberto = false;
  auth.getRedirectResult().catch(() => {});
  auth.onAuthStateChanged(async u => {
    if (!u) { if (aberto) location.reload(); return document.readyState === "loading" ? addEventListener("DOMContentLoaded", () => mostrarLogin()) : mostrarLogin(); }
    try { await fs.collection(PFX + "viagens").limit(1).get(); }
    catch (e) { if (e && e.code === "permission-denied") return mostrarLogin(`A conta ${u.email} não tem acesso às viagens da família.`, true); }
    atual = u;
    // o app lembra quem está usando pelo nome (saudação, aniversários)
    const n = nomeDe(u); if (n) { window.__QUEM = n; try { localStorage.setItem("cv.quem", n); } catch {} }
    if (tela) tela.hidden = true;
    try { await lerCaixa(); } catch (e) {}
    try { const n = await importaDocs(); if (n) { const d = document.createElement("div"); d.textContent = n + " foto(s) de documentos guardada(s) no app."; d.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;background:#1D2638;color:#fff;padding:10px 16px;border-radius:10px;font:500 14px system-ui"; document.body.appendChild(d); setTimeout(() => d.remove(), 6000); } } catch (e) { console.error("importação de documentos", e); }
    aberto = true; liberar();
    setTimeout(mostraInstalar, 1500); addSair(u);
  });
  // botão "Instalar app": usa o instalador do próprio navegador (Chrome/Edge no PC e no Android)
  let pedidoInstalar = null;
  const jaInstalado = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedidoInstalar = e; mostraInstalar(); });
  addEventListener("appinstalled", () => { pedidoInstalar = null; const b = document.getElementById("fb-inst"); if (b) b.remove(); });
  const btnCss = "border:1px solid #ffffff2e;background:#ffffff14;color:inherit;border-radius:999px;padding:6px 12px;font:600 12.5px Inter,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px";
  function lugarBotoes() { let w = document.getElementById("fb-btns"); if (w) return w; const h = document.getElementById("hello"); if (!h) return null;
    w = document.createElement("span"); w.id = "fb-btns"; w.style.cssText = "display:inline-flex;gap:6px;margin-left:auto;align-items:center"; h.after(w); return w; }
  function mostraInstalar() {
    if (!pedidoInstalar || jaInstalado() || document.getElementById("fb-inst")) return;
    const w = lugarBotoes(); if (!w) return setTimeout(mostraInstalar, 800);
    const b = document.createElement("button"); b.id = "fb-inst"; b.type = "button"; b.style.cssText = btnCss;
    b.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg>Instalar app';
    b.title = "Instalar o Viagens e Eventos neste computador ou celular";
    b.onclick = async () => { const p = pedidoInstalar; if (!p) return; pedidoInstalar = null; p.prompt(); try { const r = await p.userChoice; if (r && r.outcome === "accepted") b.remove(); else { pedidoInstalar = p; } } catch (e) {} };
    w.prepend(b);
  }
  function addSair(u) {
    if (document.getElementById("fb-out")) return;
    const w = lugarBotoes(); if (!w) return setTimeout(() => addSair(u), 800);
    const b = document.createElement("button"); b.id = "fb-out"; b.type = "button"; b.style.cssText = btnCss; b.textContent = "Sair";
    b.title = "Conectado como " + (u.email || ""); b.onclick = () => auth.signOut();
    w.append(b);
  }
  // volta ao app depois de um tempo: confere se chegaram novidades na caixa de entrada
  let escondidoEm = 0;
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden) { escondidoEm = Date.now(); return; }
    if (aberto && escondidoEm && Date.now() - escondidoEm > 5 * 60 * 1000) { try { await lerCaixa(); } catch {} }
  });

  window.claude = { use: async name => { await pronto; return name === "db" ? db : name === "user" ? user : name === "assets" ? assets : null; } };
  if ("serviceWorker" in navigator) addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
})();
