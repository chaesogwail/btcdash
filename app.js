// Static version: fetches Binance endpoints directly from the browser (no local server).
// If your network blocks Binance domains, the page may fail to load data.

const N = 4;
const TFS = ["1h", "15m", "5m"];
const REFRESH_MS = 10_000;

// Futures (Perp) first; then Spot fallbacks.
// Note: CORS availability depends on Binance/network. We try multiple endpoints.
const ENDPOINTS = [
  { mode: "futures", base: "https://fapi.binance.com/fapi/v1/klines?symbol=BTCUSDT" },
  { mode: "spot",   base: "https://api.binance.com/api/v3/klines?symbol=BTCUSDT" },
  { mode: "spot",   base: "https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT" },
];

function $(id){ return document.getElementById(id); }
function setStatus(s){ $("status").textContent = s; }

function kstHHmm(ms){
  const d = new Date(Number(ms));
  // convert to KST by formatting with timeZone option
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}
function fmtVol(v){
  const x = Number(v);
  if (!isFinite(x)) return String(v);
  if (x >= 1e6) return (x/1e6).toFixed(1) + "M";
  if (x >= 1e3) return (x/1e3).toFixed(1) + "k";
  return x.toFixed(0);
}
function sign(open, close){
  const o = Number(open), c = Number(close);
  if (!isFinite(o) || !isFinite(c)) return "–";
  return (c - o) >= 0 ? "+" : "−";
}
function dir(open, close){
  const o = Number(open), c = Number(close);
  if (!isFinite(o) || !isFinite(c)) return null;
  return (c - o) >= 0 ? "up" : "down";
}
function lastDirs(klines, k){
  const arr = klines.slice(-k);
  return arr.map(x => dir(x[1], x[4]));
}
function setAlert(elId, msg, cls){
  const el = $(elId);
  if (!el) return;
  el.textContent = msg || "";
  el.classList.remove("pos","neg");
  if (cls) el.classList.add(cls);
}

function buildTable(klines){
  const vols = klines.map(k => Number(k[5])).filter(v => isFinite(v));
  const maxVol = vols.length ? Math.max(...vols) : NaN;

  const cells = klines.map(k => {
    const vnum = Number(k[5]);
    const isMax = isFinite(maxVol) && isFinite(vnum) && vnum === maxVol;
    return {
      t: kstHHmm(k[0]),
      s: sign(k[1], k[4]),
      v: fmtVol(k[5]),
      cls: (Number(k[4]) - Number(k[1])) >= 0 ? "pos" : "neg",
      vcls: isMax ? "volhi" : ""
    };
  });

  let html = `<table class="mono"><tr>`;
  for (const c of cells){
    html += `<td><div class="t">${c.t}</div><div class="s ${c.cls}">${c.s}</div><div class="v ${c.vcls}">${c.v}</div></td>`;
  }
  html += `</tr></table>`;
  return html;
}

async function fetchKlines(base, tf, n){
  const url = `${base}&interval=${encodeURIComponent(tf)}&limit=${n}`;
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.json();
}

async function fetchAll(){
  setStatus("FETCH…");
  let lastErr = null;

  for (const ep of ENDPOINTS){
    try{
      const data = {};
      for (const tf of TFS){
        data[tf] = await fetchKlines(ep.base, tf, N);
      }
      return { mode: ep.mode, data, ts: Date.now() };
    }catch(e){
      lastErr = e;
      continue;
    }
  }
  throw lastErr || new Error("All endpoints failed");
}

function render(j){
  $("c1h").innerHTML  = buildTable(j.data["1h"]);
  $("c15m").innerHTML = buildTable(j.data["15m"]);
  $("c5m").innerHTML  = buildTable(j.data["5m"]);

  const up = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour:"2-digit", minute:"2-digit", second:"2-digit", hour12:false }).format(new Date());
  $("u1h").textContent  = `upd ${up}`;
  $("u15m").textContent = `upd ${up}`;
  $("u5m").textContent  = `upd ${up}`;

  // ===== Alert logic (per your rules) =====
  const d1h2  = lastDirs(j.data["1h"], 2);
  const d15m2 = lastDirs(j.data["15m"], 2);

  const allDown_1h2 = d1h2.length === 2 && d1h2.every(x => x === "down");
  const allUp_1h2   = d1h2.length === 2 && d1h2.every(x => x === "up");
  const allDown_15m2 = d15m2.length === 2 && d15m2.every(x => x === "down");
  const allUp_15m2   = d15m2.length === 2 && d15m2.every(x => x === "up");

  if (allDown_1h2 && allDown_15m2) {
    setAlert("a1h", "1hr 롱 진입 조건 충족 중. 거래량 확인", "pos");
  } else if (allUp_1h2 && allUp_15m2) {
    setAlert("a1h", "1hr 숏 진입 조건 충족 중. 거래량 확인", "neg");
  } else {
    setAlert("a1h", "", null);
  }

  const d15m3 = lastDirs(j.data["15m"], 3);
  const d5m1  = lastDirs(j.data["5m"], 1);

  const allDown_15m3 = d15m3.length === 3 && d15m3.every(x => x === "down");
  const allUp_15m3   = d15m3.length === 3 && d15m3.every(x => x === "up");
  const down_5m1 = d5m1.length === 1 && d5m1[0] === "down";
  const up_5m1   = d5m1.length === 1 && d5m1[0] === "up";

  if (allDown_15m3 && down_5m1) {
    setAlert("a15m", "15m 롱 진입 조건 충족 중. 거래량 확인", "pos");
  } else if (allUp_15m3 && up_5m1) {
    setAlert("a15m", "15m 숏 진입 조건 충족 중. 거래량 확인", "neg");
  } else {
    setAlert("a15m", "", null);
  }
}

async function run(){
  try{
    const j = await fetchAll();
    render(j);
    setStatus(`OK (${j.mode})`);
  }catch(e){
    setStatus(`ERR: ${String(e && e.message ? e.message : e)}`);
  }
}

function start(){
  $("refresh").addEventListener("click", run);

  // Notes persistence
  const notesEl = $("notes");
  if (notesEl) {
    notesEl.value = localStorage.getItem("BTC_NOTES") || "";
    let t = null;
    notesEl.addEventListener("input", () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        localStorage.setItem("BTC_NOTES", notesEl.value);
      }, 250);
    });
  }

  run();
  setInterval(run, REFRESH_MS);
}

start();
