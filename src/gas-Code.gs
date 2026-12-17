// Caderno de Viagem — app da web que lê e grava na planilha "Caderno de Viagem · dados".
const SHEET_ID = '1SSJU02voTS6lGBMjCktRQUQu5nCnd1ppyCGKqvEcXwY';
const SHEETS = ['viagens', 'reservas', 'avulsas', 'agenda', 'tarefas'];
const DATE_COLS = ['inicio', 'fim', 'cancelarAte', 'data'];
const TIME_COLS = ['horaInicio', 'horaFim', 'hora'];
const JSON_COLS = ['comprovantes'];
const BOOL_COLS = ['feito'];

// Pasta no Drive com a tela do app (caderno-app.html). O app sempre usa a versão mais recente
// desse arquivo, então a tela pode ser atualizada sem mexer neste script.
const APP_FOLDER_ID = '1aN9w-hoEfbucG__z_0qOiAXO0g7AsZ_b';
const APP_FILE_NAME = 'caderno-app.html';

function telaMaisRecente_() {
  try {
    const it = DriveApp.getFolderById(APP_FOLDER_ID).getFilesByName(APP_FILE_NAME);
    let best = null;
    while (it.hasNext()) {
      const f = it.next();
      if (!f.isTrashed() && (!best || f.getDateCreated() > best.getDateCreated())) best = f;
    }
    return best ? best.getBlob().getDataAsString('UTF-8') : null;
  } catch (e) {
    return null;
  }
}

// A página abre com um carregador pequeno, que busca a tela completa com getTela().
// Assim a tela pode ter qualquer tamanho.
const LOADER_ = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;font:14px system-ui,sans-serif;background:#F3F5F8;color:#5A6577}@media (prefers-color-scheme:dark){body{background:#0E131D;color:#9AA4B6}}p{padding:40px 16px;text-align:center}</style></head><body><p>Abrindo Viagens Casagrande…</p><script>'
  + 'google.script.run.withSuccessHandler(function(h){document.open();document.write(h);document.close();})'
  + '.withFailureHandler(function(e){document.body.innerHTML="<p>Não foi possível abrir o app: "+String(e&&e.message||e).replace(/</g,"&lt;")+"</p>";}).getTela();'
  + '</script></body></html>';

function getTela() {
  return telaMaisRecente_() || HtmlService.createHtmlOutputFromFile('Index').getContent();
}

function doGet() {
  return HtmlService.createHtmlOutput(LOADER_)
    .setTitle('Viagens e Eventos Casagrande')
    .setFaviconUrl('https://drive.google.com/uc?export=view&id=1ju2pwcCH7Utqa7FBDU4DRHof0SHiCNng&format=.png')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

// Fotos de passaportes e vistos mostradas no app (só estes arquivos podem ser lidos).
const FOTOS_OK = ['1tdpf9Lv_T4XjgEKV3HpN3E3BVc2-bcEc', '1cYl3LhCQo3dv-ckB1vi0wQXMMUn5i1V-',
  '16G0YnY1sw1J9_40ytlJNiQhQa2K5RWWy', '1AYnEH-Hur48t0kpG3d-aLIcHFi-ljEbT',
  '1SHO1tVUf6z-2mdQOHxlpJ3-6hTdsDJ2d', '1fgDL25XBGR_AQSSMjOgoZyRidD5XGwdi'];

function getFoto(id) {
  if (FOTOS_OK.indexOf(id) < 0) throw new Error('Arquivo não autorizado');
  const f = DriveApp.getFileById(id);
  let b = f.getBlob();
  if (b.getBytes().length > 4500000) { const th = f.getThumbnail(); if (th) b = th; }
  return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
}

function book_() { return SpreadsheetApp.openById(SHEET_ID); }

function sheet_(name) {
  if (SHEETS.indexOf(name) < 0) throw new Error('Coleção desconhecida: ' + name);
  const sh = book_().getSheetByName(name);
  if (!sh) throw new Error('Aba não encontrada: ' + name);
  return sh;
}

function header_(sh) {
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

function toCell_(key, v) {
  if (v === null || v === undefined) return '';
  if (JSON_COLS.indexOf(key) >= 0) return JSON.stringify(v || []);
  if (BOOL_COLS.indexOf(key) >= 0) return v ? 'TRUE' : 'FALSE';
  return v;
}

function fromCell_(key, v) {
  const tz = Session.getScriptTimeZone();
  if (v instanceof Date) {
    if (TIME_COLS.indexOf(key) >= 0) return Utilities.formatDate(v, tz, 'HH:mm');
    return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  }
  if (JSON_COLS.indexOf(key) >= 0) { try { return JSON.parse(v || '[]'); } catch (e) { return []; } }
  if (BOOL_COLS.indexOf(key) >= 0) return v === true || String(v).toUpperCase() === 'TRUE';
  if (v === '') return key === 'valor' || key === 'valorBRL' ? null : '';
  return v;
}

function readAll_(name) {
  const sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const head = header_(sh);
  return sh.getRange(2, 1, last - 1, head.length).getValues()
    .filter(r => String(r[0]).trim() !== '')
    .map(r => { const o = {}; head.forEach((k, i) => o[k] = fromCell_(k, r[i])); o.id = String(o.id); return o; });
}

function getAll() {
  const out = {};
  SHEETS.forEach(n => out[n] = readAll_(n));
  return out;
}

function findRow_(sh, id) {
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function write_(name, id, obj) {
  const sh = sheet_(name);
  const head = header_(sh);
  const row = head.map(k => k === 'id' ? id : toCell_(k, obj[k]));
  let r = findRow_(sh, id);
  if (r < 0) r = sh.getLastRow() + 1;
  const range = sh.getRange(r, 1, 1, head.length);
  // Datas e horas ficam como texto (2026-10-01, 18:45) para não virarem outra coisa.
  head.forEach((k, i) => {
    if (DATE_COLS.indexOf(k) >= 0 || TIME_COLS.indexOf(k) >= 0 || k === 'id' || k === 'confirmacao') {
      sh.getRange(r, i + 1).setNumberFormat('@');
    }
  });
  range.setValues([row]);
}

function setDoc(name, id, data) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { write_(name, id, data || {}); } finally { lock.releaseLock(); }
  return true;
}

function updateDoc(name, id, data) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const cur = readAll_(name).find(o => o.id === String(id)) || {};
    write_(name, id, Object.assign({}, cur, data || {}));
  } finally { lock.releaseLock(); }
  return true;
}

function deleteDoc(name, id) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_(name);
    const r = findRow_(sh, id);
    if (r > 0) sh.deleteRow(r);
  } finally { lock.releaseLock(); }
  return true;
}

// Teste: no editor, escolha "teste" ao lado de Executar e clique em Executar.
// O resultado aparece em "Registro de execução".
function teste() {
  Logger.log(telaMaisRecente_() ? 'Tela carregada do Drive' : 'Tela do Drive não encontrada, usando Index');
  const d = getAll();
  Object.keys(d).forEach(k => Logger.log(k + ': ' + d[k].length + ' linhas'));
  Logger.log(JSON.stringify(d).length + ' caracteres no total');
}
