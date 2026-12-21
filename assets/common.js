"use strict";
/* Massar placement tests — shared helpers */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const LTR_RUN = /[A-Za-z0-9$(][A-Za-z0-9$%×÷=+\-−–\/().,:;~≈#_'’→≤≥&?|@ ]*[A-Za-z0-9%)$]|[A-Za-z0-9]/g;
function rich(t){
  t = String(t ?? ""); let out = "", last = 0, m;
  LTR_RUN.lastIndex = 0;
  while ((m = LTR_RUN.exec(t))){
    let run = m[0], start = m.index;
    const cnt = ch => run.split(ch).length - 1;
    while (cnt("(") > cnt(")")){ const k = run.lastIndexOf("("); if (k === 0){ run = run.slice(1); start++; } else run = run.slice(0, k).replace(/\s+$/,""); }
    while (cnt(")") > cnt("(")){ const k = run.indexOf(")"); if (k === run.length - 1) run = run.slice(0, -1); else { run = run.slice(k + 1).replace(/^\s+/, m2 => { start += m2.length; return ""; }); start += k + 1; } }
    LTR_RUN.lastIndex = Math.max(start + run.length, m.index + 1);
    if (!run.trim()) continue;
    out += esc(t.slice(last, start)).replace(/\n/g,"<br>") + `<bdi dir="ltr"${run.length <= 24 ? ' class="nw"' : ""}>${esc(run)}</bdi>`; last = start + run.length;
  }
  return out + esc(t.slice(last)).replace(/\n/g,"<br>");
}
function qBody(q){
  return `${q.ctx ? `<div class="ctx">${rich(q.ctx)}</div>` : ""}${q.g ? `<ul class="givens">${q.g.map(x => `<li>${rich(x)}</li>`).join("")}</ul>` : ""}<div class="qtext">${q.g ? `<span class="ask">المطلوب:</span> ` : ""}${rich(q.q)}</div>`;
}
const store = {
  get(k){ try{ return JSON.parse(localStorage.getItem(k)); }catch(e){ return null; } },
  set(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} },
  del(k){ try{ localStorage.removeItem(k); }catch(e){} }
};
const API_URL = ((window.MASSAR_CONFIG || {}).API_URL || "").trim();
async function api(payload, opts = {}){
  if (!API_URL) throw new Error("no_api");
  let r;
  try{
    r = await fetch(API_URL, { method:"POST", headers:{ "Content-Type":"text/plain;charset=utf-8" }, body: JSON.stringify(payload), keepalive: !!opts.keepalive });
  }catch(e){ throw new Error("network"); }
  let j; try{ j = await r.json(); }catch(e){ throw new Error("network"); }
  if (!j.ok){ const e = new Error(j.error || "error"); e.data = j; throw e; }
  return j;
}
const LETTERS = ["أ","ب","ج","د"];
const OPT_IDS = ["a","b","c","d"];
const normDigits = s => String(s ?? "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));
const fmtTime = s => { s = Math.max(0, Math.round(s)); const m = Math.floor(s/60), r = s % 60; return `${m}:${String(r).padStart(2,"0")}`; };
const fmtDate = t => t ? new Date(t).toLocaleString("ar-EG",{ dateStyle:"medium", timeStyle:"short" }) : "—";
/* deterministic RNG from a string seed */
function seeded(str){
  let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
}
function shuffled(arr, rnd){ const a = arr.slice(); for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const REDUCED = (() => { try{ return matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; } })();
let lastEnterKey = null, enterTimer = null;
function markEnter(key){
  const app = $("#app"); const on = key !== lastEnterKey; lastEnterKey = key;
  if (!on || REDUCED){ app.classList.remove("enter"); return false; }
  let i = 0;
  app.querySelectorAll("header,.card,.sec-head,.tile,.note").forEach(el => el.style.setProperty("--i", Math.min(i++, 14)));
  app.classList.add("enter");
  clearTimeout(enterTimer); enterTimer = setTimeout(() => app.classList.remove("enter"), 1700);
  return true;
}
function confetti(){
  if (REDUCED) return;
  const c = document.createElement("canvas"); c.id = "confetti"; document.body.appendChild(c);
  const ctx = c.getContext("2d"), dpr = window.devicePixelRatio || 1;
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cs = getComputedStyle(document.documentElement);
  const cols = ["--accent","--good","--warn","--ink"].map(v => cs.getPropertyValue(v).trim() || "#d40546");
  const P = Array.from({length:140}, () => ({ x: innerWidth/2 + (Math.random()-.5)*120, y: innerHeight*0.35, vx:(Math.random()-.5)*12, vy: -Math.random()*12 - 4, r: Math.random()*6+3, a: Math.random()*Math.PI, va:(Math.random()-.5)*.3, col: cols[Math.floor(Math.random()*cols.length)] }));
  const t0 = performance.now();
  (function frame(now){
    const t = now - t0; ctx.clearRect(0,0,innerWidth,innerHeight);
    P.forEach(p => { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.globalAlpha = Math.max(0, 1 - t/2200); ctx.translate(p.x,p.y); ctx.rotate(p.a); ctx.fillStyle = p.col; ctx.fillRect(-p.r/2,-p.r/4,p.r,p.r/2); ctx.restore(); });
    if (t < 2200) requestAnimationFrame(frame); else c.remove();
  })(t0);
}
