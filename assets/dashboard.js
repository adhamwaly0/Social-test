"use strict";
/* Massar placement tests — live analytics dashboard (password protected through the Apps Script backend) */
const TOKEN_KEY = "massar-dash-token";
const POLL_MS = 15000;
const LEVEL_ORDER = ["senior","mid","junior","none"];
const LEVEL_LEGEND = "على النسبة من كل الأسئلة (اللي ماتجاوبش = غلط): أقل من 50% أقل من Junior · 50–79% Junior · 80–89% Mid · 90–100% Senior";
const levelOfScore = s => s >= 90 ? "senior" : s >= 80 ? "mid" : s >= 50 ? "junior" : "none";
const COMBOS = { "combo:media": { name:"Media Buying — مجمّع", basic:"media", adv:"mediapro" }, "combo:social": { name:"Social Media — مجمّع", basic:"social", adv:"socialpro" } };
const LEVEL_NAME = { senior:"Senior", mid:"Mid Level", junior:"Junior", none:"أقل من Junior" };
const DIFF_NAME = { J:"أسئلة مستوى Junior", M:"أسئلة مستوى Mid", S:"أسئلة مستوى Senior" };
let D = { token: store.get(TOKEN_KEY), data:null, test: store.get("massar-dash-test") || "media", sel:null, q:"", level:"all", sort:"date", ansFilter:"all", showAllQ:false, lastFetch:0, err:"", loading:false, known:null };
let pollId = null, tickId = null;

/* ---------------- data ---------------- */
async function load(manual){
  if (D.loading) return;
  D.loading = true; if (manual) paintLive();
  try{
    const j = await api({ action:"list", token:D.token });
    const fresh = [];
    const ids = new Set();
    Object.entries(j.rows).forEach(([t, rows]) => rows.forEach(r => { if (r.status === "submitted"){ ids.add(t + r.id); if (D.known && !D.known.has(t + r.id)) fresh.push({ t, r }); } }));
    D.known = ids; D.data = j; D.lastFetch = Date.now(); D.err = "";
    D.loading = false; render();
    fresh.slice(0, 3).forEach(({ t, r }) => toast(`وصل تسليم جديد في ${j.tests[t].name}: <b>${esc(r.name)}</b> · ${esc(LEVEL_NAME[r.result?.level] || "")} · <bdi dir="ltr">${r.result ? r.result.score.toFixed(0) : 0}%</bdi>`));
  }catch(e){
    D.loading = false;
    if (e.message === "unauthorized" || e.message === "locked"){ store.del(TOKEN_KEY); D.token = null; D.data = null; stopPolling(); renderLogin(e.message === "locked" ? "محاولات كتير غلط. استنى 10 دقايق وجرّب تاني." : "اسم المستخدم أو الباسورد غلط."); return; }
    D.err = e.message === "no_api" ? "الداشبورد مش متوصّلة بالـ Google Sheet: حط رابط الـ Web app في API_URL." : "مقدرتش أحدّث البيانات. هحاول تاني تلقائيًا.";
    if (D.data) paintLive(); else render();
  }
}
function startPolling(){
  stopPolling();
  pollId = setInterval(() => { if (!document.hidden) load(false); }, POLL_MS);
  tickId = setInterval(paintLive, 1000);
}
function stopPolling(){ clearInterval(pollId); clearInterval(tickId); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && D.token && D.data && Date.now() - D.lastFetch > 5000) load(false); });

/* ---------------- analytics helpers ---------------- */
const T = () => D.data.tests[D.test];
const rowsAll = () => D.data.rows[D.test] || [];
const done = () => rowsAll().filter(r => r.status === "submitted" && r.result);
const live = () => rowsAll().filter(r => r.status === "in_progress");
const qList = t => { const b = window.BANKS[t]; return [...b.singles.map(q => ({ ...q, caseId:null })), ...b.cases.flatMap(c => c.qs.map(q => ({ ...q, caseId:c.id })))]; };
const seen = (r, id) => !r.qset || r.qset.indexOf(id) >= 0;
const qListOf = (t, r) => qList(t).filter(q => seen(r, q.id));
const caseOf = (t, id) => window.BANKS[t].cases.find(c => c.id === id);
const diffsOf = () => ["J","M","S"].filter(k => Object.values(T().q).some(q => q.diff === k));
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const pct = x => `${Math.round(x)}%`;
function liveScore(r){
  const q = T().q; let c = 0, n = 0;
  Object.entries(r.answers || {}).forEach(([id, v]) => { if (q[id] && seen(r, id) && q[id].a === v) c++; });
  n = qListOf(D.test, r).length;
  return { c, n, pct: n ? c / n * 100 : 0 };
}
function flagsOf(r){
  const f = [];
  if (r.tabs > 3) f.push(`خرج من الصفحة ${r.tabs} مرات`);
  if (r.left) f.push("الاختبار اتقفل لأنه خرج من الصفحة");
  if (r.late) f.push("سلّم متأخر");
  if (r.result && r.result.durationSec < T().mins * 60 * 0.25 && r.result.correct > r.result.total * 0.7) f.push("خلّص بسرعة غير طبيعية");
  return f;
}
function hbar(label, value, opts = {}){
  const v = Math.max(0, Math.min(100, value));
  return `<div class="hbar" title="${esc(opts.title || `${label}: ${Math.round(value)}%`)}"><span>${rich(label)}</span><span class="track"><i style="width:${v}%"></i>${opts.mark != null ? `<u style="inset-inline-start:${opts.mark}%" title="الحد المطلوب ${opts.mark}%"></u>` : ""}</span><b>${opts.text ?? pct(value)}</b></div>`;
}

/* ---------------- login ---------------- */
function renderLogin(msg){
  stopPolling();
  $("#app").innerHTML = `<div class="wrap" style="max-width:440px;padding-top:60px">
    <form id="loginForm" class="card">
      <img class="brandlogo" src="assets/logo.png" alt="Massar Group" width="180" height="47">
      <h2>داشبورد الاختبارات</h2>
      ${!API_URL ? `<div class="note warn">الداشبورد لسه مش متوصّلة بالـ Google Sheet. حط رابط الـ Web app في سطر <bdi dir="ltr">API_URL</bdi> (في أول الملف، أو في config.js لو رافعها على GitHub).</div>` : ""}
      <label class="field" for="user">اسم المستخدم<input id="user" type="text" autocomplete="username" required dir="ltr" style="text-align:right"></label><label class="field" for="pw">الباسورد<input id="pw" type="password" autocomplete="current-password" required></label>
      <div class="row"><button class="primary" type="submit" id="loginBtn">دخول</button><span class="small" id="loginMsg" style="color:var(--bad)">${esc(msg || "")}</span></div>
    </form></div>`;
  $("#user").focus();
  $("#loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const pw = $("#user").value.trim() + ":" + $("#pw").value; $("#loginBtn").disabled = true; $("#loginMsg").textContent = "";
    try{ await api({ action:"login", token:pw }); D.token = pw; store.set(TOKEN_KEY, pw); D.known = null; await load(true); startPolling(); }
    catch(err){ $("#loginBtn").disabled = false; $("#loginMsg").textContent = err.message === "unauthorized" ? "اسم المستخدم أو الباسورد غلط." : err.message === "locked" ? "محاولات كتير غلط. استنى 10 دقايق." : err.message === "no_api" ? "رابط الـ API_URL فاضي." : "مقدرتش أوصل للسيرفر."; }
  });
}

/* ---------------- main ---------------- */
function render(){
  if (!D.token){ renderLogin(); return; }
  if (!D.data){ $("#app").innerHTML = `<div class="wrap"><div class="card"><p class="muted" style="margin:0">${esc(D.err || "بيحمّل البيانات…")}</p></div></div>`; return; }
  const y = window.scrollY, focused = document.activeElement && document.activeElement.id, selStart = focused === "search" ? document.activeElement.selectionStart : null;
  const tests = Object.keys(D.data.tests);
  if (!D.data.tests[D.test] && !COMBOS[D.test]) D.test = tests[0];
  if (COMBOS[D.test]) D.sel = null;
  $("#app").innerHTML = `<div class="wrap wide">
    <header class="dash-head">
      <div style="display:flex;flex-direction:column;gap:6px"><img class="brandlogo" src="assets/logo.png" alt="Massar Group" width="180" height="47"><span class="sec-tag">لوحة المتابعة</span><h1>نتائج اختبارات تحديد المستوى</h1></div>
      <div class="row"><span class="live" id="liveInd"></span><button id="refreshBtn">تحديث</button><button id="csvBtn">تصدير CSV</button><button id="logoutBtn">خروج</button></div>
    </header>
    <nav class="tabs" role="tablist">${tests.map(t => { const rs = D.data.rows[t] || []; const lv = rs.filter(r => r.status === "in_progress").length; return `<button role="tab" data-t="${t}" class="${t === D.test ? "on" : ""}" aria-selected="${t === D.test}">${esc(D.data.tests[t].name)}<span class="cnt">${rs.filter(r => r.status === "submitted").length}</span>${lv ? `<span class="cnt live-c" dir="rtl">● ${lv} شغال</span>` : ""}</button>`; }).join("")}${Object.entries(COMBOS).map(([k, c]) => `<button role="tab" data-t="${k}" class="combo ${k === D.test ? "on" : ""}" aria-selected="${k === D.test}">${esc(c.name)}<span class="cnt">${comboRows(k).filter(x => x.b && x.a).length}</span></button>`).join("")}</nav>
    ${COMBOS[D.test] ? renderCombo() : D.sel ? renderDetail() : renderOverview()}
  </div><div id="toasts"></div>`;
  bind();
  paintLive();
  window.scrollTo(0, y);
  if (focused === "search"){ const s = $("#search"); if (s){ s.focus(); try{ s.setSelectionRange(selStart, selStart); }catch(e){} } }
  markEnter("dash:" + D.test + ":" + (D.sel || ""));
}
function paintLive(){
  const el = $("#liveInd"); if (!el) return;
  const s = Math.round((Date.now() - D.lastFetch) / 1000);
  el.className = "live" + (D.err ? " off" : "");
  el.innerHTML = `<i></i>${D.loading ? "بيحدّث…" : D.err ? esc(D.err) : `مباشر · آخر تحديث من ${s < 5 ? "لحظات" : s + " ث"}`}`;
  document.querySelectorAll("[data-left]").forEach(n => { const left = Number(n.dataset.left) - (Date.now() - Number(n.dataset.at)) / 1000; n.textContent = left > 0 ? fmtTime(left) : "خلص"; });
}

function renderOverview(){
  const t = T(), d = done(), lv = live(), cats = t.cats;
  const lvCount = {}; LEVEL_ORDER.forEach(k => lvCount[k] = d.filter(r => r.result.level === k).length);
  const flagged = d.filter(r => flagsOf(r).length).length;
  const avgScore = avg(d.map(r => r.result.score)), avgDur = avg(d.map(r => r.result.durationSec));
  const today = d.filter(r => new Date(r.submittedAt).toDateString() === new Date().toDateString()).length;
  // per question correct rate
  const qs = qList(D.test).map(q => { const got = d.filter(r => seen(r, q.id)); const ans = got.filter(r => r.answers[q.id]); const right = got.filter(r => r.answers[q.id] === t.q[q.id].a).length; return { q, n: got.length, rate: got.length ? right / got.length * 100 : 0, skipped: got.length - ans.length }; }).filter(x => x.n);
  const hardest = qs.slice().sort((a, b) => a.rate - b.rate);
  const bins = Array(10).fill(0); d.forEach(r => bins[Math.min(9, Math.floor(r.result.score / 10))]++);
  const maxBin = Math.max(1, ...bins);
  const rules = t.rules || {};
  return `
    <section class="kpis">
      <div class="tile hero"><span class="small">اتقدّموا</span><b>${d.length}</b><span class="small">${today} النهارده</span></div>
      <div class="tile"><span class="small muted">شغالين دلوقتي</span><b>${lv.length}</b><span class="sub">بيحلّوا في اللحظة دي</span></div>
      <div class="tile"><span class="small muted">متوسط النتيجة</span><b>${d.length ? pct(avgScore) : "—"}</b><span class="sub">من ${(t.pick && t.pick.total) || qList(D.test).length} سؤال (بنك ${qList(D.test).length})</span></div>
      <div class="tile"><span class="small muted">متوسط الوقت</span><b><bdi dir="ltr">${d.length ? fmtTime(avgDur) : "—"}</bdi></b><span class="sub">من ${t.mins} دقيقة</span></div>
      <div class="tile"><span class="small muted">محتاجين انتباه</span><b>${flagged}</b><span class="sub">خروج كتير، تأخير، أو سرعة غريبة</span></div>
    </section>
    ${lv.length ? `<section class="card livecard"><h3>شغالين دلوقتي</h3>${lv.map(r => `<div class="liverow"><a href="#" data-open="${esc(r.id)}">${esc(r.name)}</a><span class="sbar"><span class="track"><i style="width:${r.answered / qList(D.test).length * 100}%"></i></span><b>${r.answered}/${qList(D.test).length}</b></span><span class="small muted" data-left="${t.mins * 60 - (D.data.now - r.startedAt) / 1000}" data-at="${D.lastFetch}"></span></div>`).join("")}</section>` : ""}
    ${!d.length ? `<section class="card"><p class="empty">لسه محدش سلّم في الاختبار ده. أول ما حد يسلّم هيظهر هنا خلال ثواني.</p></section>` : `
    <section class="grid3">
      <div class="card"><h3>توزيع المستويات</h3><p class="small muted" style="margin:0 0 8px">${LEVEL_LEGEND}</p><div class="hbars">${LEVEL_ORDER.map(k => hbar(LEVEL_NAME[k], d.length ? lvCount[k] / d.length * 100 : 0, { text: `${lvCount[k]}`, title: `${LEVEL_NAME[k]}: ${lvCount[k]} مرشح` })).join("")}</div></div>
      <div class="card"><h3>متوسط كل محور</h3><div class="hbars">${Object.entries(cats).map(([k, name]) => hbar(name, avg(d.map(r => r.result.cat[k] || 0)))).join("")}</div></div>
      <div class="card"><h3>متوسط حسب صعوبة السؤال</h3><div class="hbars">${diffsOf().map(k => hbar(DIFF_NAME[k], avg(d.map(r => r.result.diff[k] || 0)))).join("")}</div><span class="small muted">الأسئلة متلخبطة للمرشح، والتصنيف ده بيظهر هنا بس.</span></div>
    </section>
    <section class="grid2b">
      <div class="card"><h3>توزيع النتايج</h3><div class="hist" role="img" aria-label="توزيع النتايج">${bins.map((b, i) => `<div class="col" title="${i * 10}–${i * 10 + 10}%: ${b} مرشح"><em>${b || ""}</em><i style="height:${b / maxBin * 100}%"></i><span>${i * 10}</span></div>`).join("")}</div><span class="small muted">النسبة المئوية للإجابات الصح، كل عمود = 10%.</span></div>
      <div class="card"><div class="row" style="justify-content:space-between"><h3>أصعب الأسئلة</h3><button id="allQBtn" class="small">${D.showAllQ ? "اعرض أصعب 6 بس" : `كل الأسئلة (${qs.length})`}</button></div>
        <div>${(D.showAllQ ? hardest : hardest.slice(0, 6)).map(x => `<div class="qrow" title="${esc(x.q.q)}"><span class="qid">${esc(x.q.id)}</span><span>${rich(x.q.q.length > 90 ? x.q.q.slice(0, 90) + "…" : x.q.q)} <span class="qcat">${esc(cats[t.q[x.q.id].cat])}</span></span><span class="mini"><span class="track"><i style="width:${x.rate}%"></i></span><b>${pct(x.rate)}</b></span></div>`).join("")}</div>
        <span class="small muted">النسبة = المرشحين اللي جاوبوا صح.</span></div>
    </section>`}
    ${renderTable()}`;
}

function sortedRows(){
  let rs = rowsAll().slice();
  const q = D.q.trim().toLowerCase();
  if (q) rs = rs.filter(r => (r.name || "").toLowerCase().includes(q) || String(r.phone).includes(normDigits(q)));
  if (D.level === "live") rs = rs.filter(r => r.status === "in_progress");
  else if (D.level !== "all") rs = rs.filter(r => r.result && r.result.level === D.level);
  const key = { date: r => -(r.submittedAt || r.startedAt), score: r => -(r.result ? r.result.score : -1), name: r => r.name || "" }[D.sort];
  return rs.sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
}
function renderTable(){
  const t = T(), rs = sortedRows(), cats = Object.entries(t.cats);
  const counts = { all: rowsAll().length, live: live().length }; LEVEL_ORDER.forEach(k => counts[k] = done().filter(r => r.result.level === k).length);
  return `<section class="card">
    <div class="row" style="justify-content:space-between"><h3>المرشحين</h3>
      <div class="toolbar"><input type="search" id="search" placeholder="دوّر بالاسم أو الرقم" value="${esc(D.q)}" aria-label="بحث">
        <select id="sortSel" aria-label="ترتيب"><option value="date" ${D.sort === "date" ? "selected" : ""}>الأحدث</option><option value="score" ${D.sort === "score" ? "selected" : ""}>الأعلى نتيجة</option><option value="name" ${D.sort === "name" ? "selected" : ""}>الاسم</option></select></div></div>
    <div class="chips" role="group" aria-label="فلتر المستوى">${[["all","الكل"],["senior","Senior"],["mid","Mid"],["junior","Junior"],["none","أقل من Junior"],["live","شغالين"]].map(([k, n]) => `<button data-lv="${k}" class="${D.level === k ? "on" : ""}">${n} (${counts[k]})</button>`).join("")}</div>
    ${rs.length ? `<div class="ctable"><table><thead><tr><th>المرشح</th><th>المستوى</th><th>النتيجة</th>${cats.map(([, n]) => `<th>${rich(n.replace(" & Updates", ""))}</th>`).join("")}<th>الوقت</th><th>التاريخ</th><th>تنبيهات</th></tr></thead><tbody>
      ${rs.map(r => { const res = r.result, isLive = r.status === "in_progress", ls = isLive ? liveScore(r) : null; return `<tr data-open="${esc(r.id)}" tabindex="0">
        <td><b>${esc(r.name)}</b><br><span class="small muted" dir="ltr">${esc(r.phone)}</span></td>
        <td>${isLive ? `<span class="pill lv-live">● شغال · ${r.answered}/${qList(D.test).length}</span>` : `<span class="pill lv-${res.level}">${esc(LEVEL_NAME[res.level])}</span>`}</td>
        <td>${isLive ? `<span class="small muted">${ls.n ? `${ls.c}/${ls.n} صح لحد دلوقتي` : "لسه بادئ"}</span>` : `<span class="sbar"><span class="track"><i style="width:${res.score}%"></i></span><b>${pct(res.score)}</b></span>`}</td>
        ${cats.map(([k]) => `<td><bdi dir="ltr">${res ? pct(res.cat[k] || 0) : "—"}</bdi></td>`).join("")}
        <td><bdi dir="ltr">${res ? fmtTime(res.durationSec) : "—"}</bdi></td>
        <td class="small">${fmtDate(r.submittedAt || r.startedAt)}</td>
        <td>${flagsOf(r).map(f => `<span class="flag">${esc(f)}</span>`).join(" ") || `<span class="muted small">—</span>`}</td></tr>`; }).join("")}
    </tbody></table></div>` : `<p class="empty">${rowsAll().length ? "مفيش نتايج بالفلتر ده." : "لسه مفيش مرشحين."}</p>`}
  </section>`;
}

/* ---------------- candidate detail ---------------- */
function renderDetail(){
  const t = T(), r = rowsAll().find(x => x.id === D.sel);
  if (!r) return `<button class="backbtn" id="backBtn">→ كل المرشحين</button><div class="card"><p class="muted" style="margin:0">المرشح ده اتمسح.</p></div>`;
  const res = r.result, isLive = r.status === "in_progress", ls = liveScore(r), total = qListOf(D.test, r).length;
  const flags = flagsOf(r), rules = t.rules || {};
  const qs = qListOf(D.test, r);
  const shown = qs.filter(q => D.ansFilter === "all" || (D.ansFilter === "wrong" ? r.answers[q.id] !== t.q[q.id].a : !r.answers[q.id]));
  let lastCase = null;
  const wa = String(r.phone).replace(/\D/g, "").replace(/^0+/, "");
  return `<button class="backbtn" id="backBtn">→ كل المرشحين</button>
  <section class="card">
    <div class="row" style="justify-content:space-between;align-items:flex-start">
      <div style="display:flex;flex-direction:column;gap:2px"><h2>${esc(r.name)}</h2><span class="small muted"><bdi dir="ltr">${esc(r.phone)}</bdi> · <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a> · ${esc(t.name)} · ${fmtDate(r.submittedAt || r.startedAt)}</span></div>
      ${isLive ? `<span class="pill big lv-live">● بيحل دلوقتي</span>` : `<span class="pill big lv-${res.level}">${esc(LEVEL_NAME[res.level])}</span>`}
    </div>
    <div class="tiles">
      <div class="tile hero"><span class="small">${isLive ? "الحالة" : "المستوى"}</span><b class="placement">${isLive ? "شغال" : esc(LEVEL_NAME[res.level])}</b><span class="small">${isLive ? `جاوب ${r.answered} من ${total}` : "اتحدد تلقائيًا"}</span></div>
      <div class="tile"><span class="small muted">${isLive ? "صح لحد دلوقتي" : "النتيجة"}</span><b>${isLive ? pct(ls.pct) : pct(res.score)}</b><span class="small muted">${isLive ? `${ls.c} صح من ${ls.n} لحد دلوقتي` : `${res.correct} صح من ${res.total}`}</span></div>
      <div class="tile"><span class="small muted">${isLive ? "الوقت الفاضل" : "الوقت"}</span><b><bdi dir="ltr" ${isLive ? `data-left="${t.mins * 60 - (D.data.now - r.startedAt) / 1000}" data-at="${D.lastFetch}"` : ""}>${isLive ? "" : fmtTime(res.durationSec)}</bdi></b><span class="small muted">من ${t.mins} دقيقة${r.left && !isLive ? " · اتسلّم لأنه خرج من الصفحة" : r.auto && !isLive ? " · اتسلّم تلقائيًا" : ""}</span></div>
      <div class="tile"><span class="small muted">خروج من الصفحة</span><b>${r.tabs}</b><span class="small muted">${r.tabs > 3 ? "كتير، اسأله عنه" : "طبيعي"}</span></div>
    </div>
    ${flags.length ? `<div class="note warn">${flags.map(esc).join(" · ")}</div>` : ""}
    ${res ? `<div class="grid2b">
      <div><h3 style="margin-bottom:10px">حسب المحور</h3><div class="hbars">${Object.entries(t.cats).map(([k, n]) => hbar(n, res.cat[k] || 0)).join("")}</div></div>
      <div><h3 style="margin-bottom:10px">حسب صعوبة السؤال</h3><div class="hbars">${diffsOf().map(k => { const lvKey = { J:"junior", M:"mid", S:"senior" }[k]; return hbar(DIFF_NAME[k], res.diff[k] || 0, { mark: rules[lvKey] ? rules[lvKey][k] : null }); }).join("")}</div></div>
    </div>` : ""}
    <div class="row"><button id="copySum">انسخ الملخص</button><button id="delBtn">حذف المرشح</button><span id="detMsg" class="small muted"></span></div>
  </section>
  ${writtenOf(r)}
  <div class="row filters ansfilter" role="group" aria-label="فلتر الإجابات">
    ${[["all","كل الأسئلة"],["wrong","الغلط بس"],["skip","اللي ماجاوبش عليها"]].map(([k, n]) => `<button data-af="${k}" class="${D.ansFilter === k ? "on" : ""}">${n}</button>`).join("")}
  </div>
  ${shown.map((q, i) => {
    const k = t.q[q.id], pick = r.answers[q.id], ok = pick === k.a;
    let head = "";
    if (q.caseId && q.caseId !== lastCase){ const c = caseOf(D.test, q.caseId); head = `<section class="card case-card"><span class="case-label">CASE STUDY</span><h3>${rich(c.title)}</h3><details><summary>اعرض بيانات الحالة</summary><div class="muted">${c.intro}</div></details></section>`; }
    lastCase = q.caseId;
    return head + `<article class="review st-${!pick ? "pending" : ok ? "ok" : "no"}">
      <div class="qhead"><span class="qnum">${esc(q.id)}</span><div style="flex:1;display:flex;flex-direction:column;gap:6px">${qBody(q)}<span class="small muted">${esc(t.cats[k.cat])} · ${esc(DIFF_NAME[k.diff])}</span></div><span class="status ${!pick ? "pending" : ok ? "ok" : "no"}">${!pick ? "ماجاوبش" : ok ? "صح" : "غلط"}</span></div>
      <ul class="mcq-review">${q.o.map((o, j) => { const id = OPT_IDS[j], picked = pick === id, right = k.a === id; return `<li class="${right ? "right" : ""} ${picked && !right ? "wrongpick" : ""}"><span class="mark">${right ? "✓" : picked ? "✗" : ""}</span><span class="otext">${rich(o)}</span>${picked ? `<span class="tag">اختيار المرشح</span>` : ""}${right ? `<span class="tag good">الإجابة الصح</span>` : ""}</li>`; }).join("")}</ul>
      ${k.why ? `<p class="why"><b>ليه:</b> ${rich(k.why)}</p>` : ""}
    </article>`;
  }).join("") || `<div class="card"><p class="empty">مفيش أسئلة في الفلتر ده.</p></div>`}`;
}
function summaryText(r){
  const t = T(), res = r.result;
  if (!res) return `${r.name} (${r.phone}) — لسه بيحل: ${r.answered}/${qList(D.test).length}`;
  const lines = [`المرشح: ${r.name} (${r.phone})`, `الاختبار: ${t.name}`, `المستوى: ${LEVEL_NAME[res.level]}`, `النتيجة: ${res.score}% (${res.correct}/${res.total})`, ""];
  Object.entries(t.cats).forEach(([k, n]) => lines.push(`- ${n}: ${Math.round(res.cat[k] || 0)}%`));
  lines.push(`- الوقت: ${fmtTime(res.durationSec)} من ${t.mins}:00 · خروج من الصفحة: ${r.tabs}`);
  const f = flagsOf(r); if (f.length) lines.push(`- تنبيهات: ${f.join("، ")}`);
  return lines.join("\n");
}

/* ---------------- events ---------------- */
function bind(){
  $("#refreshBtn").onclick = () => load(true);
  $("#logoutBtn").onclick = () => { store.del(TOKEN_KEY); D.token = null; D.data = null; D.sel = null; stopPolling(); renderLogin(); };
  $("#csvBtn").onclick = () => COMBOS[D.test] ? exportComboCsv() : exportCsv();
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { D.test = b.dataset.t; store.set("massar-dash-test", D.test); D.sel = null; D.level = "all"; render(); });
  document.querySelectorAll("[data-goto]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); const [t, id] = el.dataset.goto.split("|"); D.test = t; D.sel = id; D.ansFilter = "all"; render(); window.scrollTo(0, 0); }));
  document.querySelectorAll("[data-open]").forEach(el => {
    const open = e => { e.preventDefault(); D.sel = el.dataset.open; D.ansFilter = "all"; render(); window.scrollTo(0, 0); };
    el.addEventListener("click", open);
    el.addEventListener("keydown", e => { if (e.key === "Enter") open(e); });
  });
  const back = $("#backBtn"); if (back) back.onclick = () => { D.sel = null; render(); };
  const s = $("#search"); if (s) s.addEventListener("input", () => { D.q = s.value; render(); });
  const ob = $("#onlyBoth"); if (ob) ob.onchange = () => { D.comboOnlyBoth = ob.checked; render(); };
  const so = $("#sortSel"); if (so) so.onchange = () => { D.sort = so.value; render(); };
  document.querySelectorAll("[data-lv]").forEach(b => b.onclick = () => { D.level = b.dataset.lv; render(); });
  document.querySelectorAll("[data-af]").forEach(b => b.onclick = () => { D.ansFilter = b.dataset.af; render(); });
  const aq = $("#allQBtn"); if (aq) aq.onclick = () => { D.showAllQ = !D.showAllQ; render(); };
  const cs = $("#copySum"); if (cs) cs.onclick = async () => { const r = rowsAll().find(x => x.id === D.sel); try{ await navigator.clipboard.writeText(summaryText(r)); $("#detMsg").textContent = "الملخص اتنسخ."; }catch(e){ $("#detMsg").textContent = "النسخ مااشتغلش في المتصفح ده."; } };
  const del = $("#delBtn"); if (del) del.onclick = confirmDelete;
}
function confirmDelete(){
  const r = rowsAll().find(x => x.id === D.sel); if (!r) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="modal-bg" id="delModal" role="dialog" aria-modal="true"><div class="card modal"><h2>حذف ${esc(r.name)}؟</h2><p class="muted" style="margin:0">هيتمسح من الشيت نهائيًا ومش هيرجع، والرقم ده هيقدر يعمل الاختبار تاني.</p><div class="row"><button class="primary" id="delYes">احذف</button><button id="delNo">إلغاء</button></div></div></div>`);
  $("#delNo").onclick = () => $("#delModal").remove();
  $("#delYes").onclick = async () => {
    $("#delYes").disabled = true;
    try{ await api({ action:"remove", token:D.token, test:D.test, attemptId:r.id }); $("#delModal").remove(); D.sel = null; await load(true); toast(`اتمسح <b>${esc(r.name)}</b>.`); }
    catch(e){ $("#delModal").remove(); $("#detMsg").textContent = "الحذف فشل. جرّب تاني."; }
  };
}
function toast(html){
  const box = document.createElement("div"); box.className = "toast"; box.setAttribute("role", "status"); box.innerHTML = html;
  document.body.appendChild(box); setTimeout(() => box.remove(), 6000);
}
function exportCsv(){
  const t = T(), cats = Object.entries(t.cats);
  const head = ["Name","Phone","Status","Level","Score %"].concat(cats.map(([, n]) => n + " %"), ["Junior Qs %","Mid Qs %","Senior Qs %","Duration (min)","Tab switches","Late","Submitted at"]);
  const lines = [head].concat(rowsAll().map(r => { const s = r.result; return [r.name, r.phone, r.status, s ? LEVEL_NAME[s.level] : "", s ? s.score : ""].concat(cats.map(([k]) => s ? s.cat[k] : ""), [s ? s.diff.J : "", s ? s.diff.M : "", s ? s.diff.S : "", s ? Math.round(s.durationSec / 6) / 10 : "", r.tabs, r.late ? "Yes" : "No", r.submittedAt ? new Date(r.submittedAt).toISOString() : ""]); }));
  const csv = "\ufeff" + lines.map(l => l.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type:"text/csv;charset=utf-8" })); a.download = `massar-${D.test}-results.csv`; a.click();
}

/* ---------------- boot ---------------- */
if (D.token){ render(); load(true).then(() => { if (D.token) startPolling(); }); } else renderLogin();

/* التيست العملي: البوستات اللي المرشح كتبها بإيده (مش بتتصحح تلقائي) */
function writtenOf(r){
  const W = (window.BANKS[D.test] || {}).writing; if (!W) return "";
  const t = r.texts || {}, br = W.briefs.find(b => b.id === t.BR);
  const any = W.tasks.some(x => String(t[x.id] || "").trim());
  return `<section class="card case-card"><span class="case-label">PRACTICAL TASK · تقييم يدوي</span><h3>${esc(W.title)}</h3>
    ${br ? `<p class="small muted" style="margin:0"><b>الـ Brief اللي طلعله:</b> ${rich(br.text)}</p>` : ""}
    ${any ? W.tasks.map(x => { const v = String(t[x.id] || "").trim(); const words = v ? v.split(/\s+/).length : 0; return `<div style="display:flex;flex-direction:column;gap:6px"><b class="small">${rich(x.q.split(":")[0])} <span class="muted">· ${words} كلمة</span></b><div class="note" style="white-space:pre-wrap;margin:0">${v ? esc(v) : "<span class='muted'>ماكتبش حاجة</span>"}</div></div>`; }).join("") : `<p class="muted" style="margin:0">${r.status === "in_progress" ? "لسه ماكتبش." : "ماكتبش أي بوست."}</p>`}
    <p class="small muted" style="margin:0">قيّم كل بوست من 5: الـ Hook، وضوح الفايدة، تفصيلة مقنعة، الـ CTA، ومناسبة النبرة والمنصة للجمهور. الجزء ده مش داخل في النسبة اللي فوق.</p>
  </section>`;
}

/* ---------------- تاب مجمّع: الأساسي + المتقدم لنفس المرشح (بالرقم) ---------------- */
function comboRows(k){
  const c = COMBOS[k], key = p => String(p || "").replace(/\D/g, "").slice(-9), map = {};
  [["b", c.basic], ["a", c.adv]].forEach(([slot, t]) => (D.data.rows[t] || []).filter(r => r.status === "submitted" && r.result).forEach(r => {
    const m = map[key(r.phone)] = map[key(r.phone)] || { name:r.name, phone:r.phone };
    if (!m[slot] || r.submittedAt > m[slot].submittedAt) m[slot] = { ...r, test:t };
    if (slot === "a" || !m.name) m.name = r.name;
  }));
  return Object.values(map).map(m => {
    const sc = [m.b, m.a].filter(Boolean).map(x => x.result.score);
    m.avg = sc.reduce((s, x) => s + x, 0) / sc.length; m.level = levelOfScore(m.avg); m.both = !!(m.b && m.a);
    return m;
  });
}
function renderCombo(){
  const c = COMBOS[D.test];
  let rs = comboRows(D.test);
  const q = D.q.trim().toLowerCase();
  if (q) rs = rs.filter(r => (r.name || "").toLowerCase().includes(q) || String(r.phone).includes(normDigits(q)));
  if (D.comboOnlyBoth) rs = rs.filter(r => r.both);
  rs.sort((x, y) => (y.both - x.both) || (y.avg - x.avg));
  const both = rs.filter(r => r.both), lvCount = {}; LEVEL_ORDER.forEach(k => lvCount[k] = both.filter(r => r.level === k).length);
  const cell = x => x ? `<a href="#" data-goto="${x.test}|${esc(x.id)}"><b>${pct(x.result.score)}</b></a> <span class="pill lv-${x.result.level}">${esc(LEVEL_NAME[x.result.level])}</span>` : `<span class="muted">ماعملوش</span>`;
  return `
  <section class="kpis">
    <div class="tile hero"><span class="small">عملوا الاتنين</span><b>${both.length}</b><span class="small">من ${rs.length} مرشح</span></div>
    <div class="tile"><span class="small muted">متوسط الأساسي</span><b>${both.length ? pct(avg(both.map(r => r.b.result.score))) : "—"}</b><span class="sub">للي عملوا الاتنين</span></div>
    <div class="tile"><span class="small muted">متوسط المتقدم</span><b>${both.length ? pct(avg(both.map(r => r.a.result.score))) : "—"}</b><span class="sub">للي عملوا الاتنين</span></div>
    <div class="tile"><span class="small muted">متوسط المجمّع</span><b>${both.length ? pct(avg(both.map(r => r.avg))) : "—"}</b><span class="sub">(الأساسي + المتقدم) ÷ 2</span></div>
  </section>
  <section class="card"><h3>المستوى المجمّع (للي عملوا الاتنين)</h3><p class="small muted" style="margin:0 0 8px">${LEVEL_LEGEND}</p><div class="hbars">${LEVEL_ORDER.map(k => hbar(LEVEL_NAME[k], both.length ? lvCount[k] / both.length * 100 : 0, { text:`${lvCount[k]}` })).join("")}</div></section>
  <section class="card">
    <div class="toolbar"><input type="search" id="search" placeholder="دوّر بالاسم أو الرقم" value="${esc(D.q)}" aria-label="بحث">
      <label class="small row" style="gap:6px"><input type="checkbox" id="onlyBoth" ${D.comboOnlyBoth ? "checked" : ""}> اللي عملوا الاتنين بس</label></div>
    <div class="ctable"><table><thead><tr><th>المرشح</th><th>${esc(D.data.tests[c.basic].name)}</th><th>${esc(D.data.tests[c.adv].name)}</th><th>المتوسط</th><th>المستوى المجمّع</th></tr></thead><tbody>
      ${rs.length ? rs.map(r => `<tr><td><b>${esc(r.name)}</b><br><span class="small muted"><bdi dir="ltr">${esc(r.phone)}</bdi></span></td><td>${cell(r.b)}</td><td>${cell(r.a)}</td><td><b>${pct(r.avg)}</b>${r.both ? "" : `<br><span class="small muted">اختبار واحد بس</span>`}</td><td><span class="pill lv-${r.level}">${esc(LEVEL_NAME[r.level])}</span></td></tr>`).join("") : `<tr><td colspan="5" class="empty">لسه مفيش نتايج.</td></tr>`}
    </tbody></table></div>
    <p class="small muted" style="margin:8px 0 0">المرشح بيتعرف بالرقم. المتوسط = (نسبة الأساسي + نسبة المتقدم) ÷ 2، ولو عمل اختبار واحد بس بيظهر بنسبته لوحده. دوس على أي نسبة تفتح تفاصيله.</p>
  </section>`;
}
function exportComboCsv(){
  const c = COMBOS[D.test], rs = comboRows(D.test);
  const lines = [["Name","Phone","Basic %","Basic level","Advanced %","Advanced level","Average %","Combined level","Both tests"]].concat(rs.map(r => [r.name, r.phone, r.b ? r.b.result.score : "", r.b ? LEVEL_NAME[r.b.result.level] : "", r.a ? r.a.result.score : "", r.a ? LEVEL_NAME[r.a.result.level] : "", Math.round(r.avg * 10) / 10, LEVEL_NAME[r.level], r.both ? "Yes" : "No"]));
  const csv = "\ufeff" + lines.map(l => l.map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type:"text/csv;charset=utf-8" })); a.download = `massar-${D.test.replace(":", "-")}-combined.csv`; a.click();
}
