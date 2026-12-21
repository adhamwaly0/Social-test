"use strict";
/* Massar placement test — candidate app. The page sets window.TEST_ID ("media" | "social"). */
const BANK = window.BANKS[window.TEST_ID];
const DRAFT_KEY = `massar-${BANK.id}-draft-v2`;
/* الأسئلة اللي طلعت للمرشح ده (السيرفر بيختار 25 من البنك لكل واحد) */
const inSet = q => !S.draft || !S.draft.qset || S.draft.qset.indexOf(q.id) >= 0;
const mySingles = () => BANK.singles.filter(inSet);
const myCases = () => BANK.cases.map(c => ({ ...c, qs: c.qs.filter(inSet) })).filter(c => c.qs.length);
const W = BANK.writing || null;
const totalQ = () => mySingles().length + myCases().reduce((n, c) => n + c.qs.length, 0) + (W ? W.tasks.length : 0);
/* التيست العملي: كل مرشح بياخد brief واحد من الموجودين حسب محاولته */
function myBrief(){ if (!W) return null; const i = Math.floor(seeded("brief:" + S.draft.attemptId)() * W.briefs.length); return W.briefs[i]; }
const textDone = v => String(v || "").trim().length >= 20;
const DEMO = !API_URL;
const LOCK_KEY = `massar-${BANK.id}-lock`;
const LOCK_MIN = 60;
let S = { view:"start", draft: store.get(DRAFT_KEY), busy:false, err:"", send:null };
/* معرّف ثابت للجهاز (المتصفح)، السيرفر بيقفل بيه الجهاز ساعة بعد التسليم */
function deviceId(){
  let id = store.get("massar-device");
  if (!id){ id = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); store.set("massar-device", id); }
  return id;
}
function lockUntil(){ if (DEMO) return 0; const l = store.get(LOCK_KEY); return l && l > Date.now() ? l : 0; }
let lockTimer = null;
function lockBox(until){
  return `<section class="card lockbox" id="lockBox">
    <span class="sec-tag">الجهاز مقفول مؤقتًا</span>
    <p style="margin:0">فيه اختبار اتسلّم من الجهاز ده. تقدر تبدأ اختبار جديد عليه بعد <b><bdi dir="ltr" id="lockLeft" data-until="${until}">--:--</bdi></b>.</p>
    <p class="small muted" style="margin:0">لو المسؤول عن الاختبار موجود، يكتب باسورد المسؤول تحت في خانة «باسورد المسؤول» عشان يفتح الجهاز دلوقتي.</p>
  </section>`;
}
function tickLock(){
  const el = $("#lockLeft"); if (!el){ clearInterval(lockTimer); return; }
  const left = (Number(el.dataset.until) - Date.now()) / 1000;
  if (left <= 0){ clearInterval(lockTimer); store.del(LOCK_KEY); S.err = ""; S.lock = 0; if (S.view === "start") render(); return; }
  el.textContent = fmtTime(left);
}

/* order: single questions and the two cases mixed per candidate; options shuffled per candidate */
function blocksFor(seed){
  const rnd = seeded(seed);
  const blocks = shuffled([...mySingles().map(q => ({ type:"q", q })), ...myCases().map(c => ({ type:"case", c }))], rnd);
  if (blocks[0].type === "case"){ const k = blocks.findIndex(b => b.type === "q"); [blocks[0], blocks[k]] = [blocks[k], blocks[0]]; }
  return blocks;
}
function allQs(){ return [...mySingles(), ...myCases().flatMap(c => c.qs)]; }
function demoPick(){
  const cases = shuffled(BANK.cases.slice(), Math.random).slice(0, BANK.cases.length > 2 ? 3 : 2);
  const ids = cases.flatMap(c => c.qs.map(q => q.id));
  return ids.concat(shuffled(BANK.singles.map(q => q.id), Math.random).slice(0, 25 - ids.length));
}
function optOrder(q){ return shuffled([0,1,2,3], seeded(q.id + ":" + S.draft.attemptId)); }
function answeredCount(){ const t = S.draft.texts || {}; return Object.keys(S.draft.answers || {}).length + (W ? W.tasks.filter(x => textDone(t[x.id])).length : 0); }

/* ---------------- start ---------------- */
function renderStart(){
  const d = S.draft;
  const resume = false;
  const lock = Math.max(lockUntil(), S.lock || 0);
  $("#app").innerHTML = `
  <div class="wrap">
    <header style="display:flex;flex-direction:column;gap:10px">
      <img class="brandlogo" src="assets/logo.png" alt="Massar Group" width="180" height="47">
      <div style="display:flex;flex-direction:column;gap:2px"><span class="sec-tag" style="direction:ltr;align-self:flex-start">${esc(BANK.tag)}</span><h1>اختبار تحديد المستوى</h1></div>
    </header>
    ${DEMO ? `<div class="note warn"><b>وضع تجربة:</b> الملف ده لسه مش متوصّل بالـ Google Sheet، فتقدر تجرّب الاختبار بس الإجابات مش هتتبعت. للتوصيل: حط رابط الـ Web app في سطر <bdi dir="ltr">API_URL</bdi> (في أول الملف، أو في config.js لو رافعه على GitHub).</div>` : ""}
    ${resume ? `<div class="note warn row" style="justify-content:space-between"><span>فيه اختبار مبدوء على الجهاز ده باسم <b>${esc(d.name)}</b>.</span><span class="row"><button id="resumeBtn" class="primary">كمّل الاختبار</button><button id="notMeBtn">مش أنا</button></span></div>` : ""}
    ${lock ? lockBox(lock) : ""}
    <form id="startForm" class="card" novalidate>
      <h2>بياناتك</h2>
      <div class="grid2">
        <label class="field" for="fName">الاسم بالكامل<input id="fName" type="text" required autocomplete="name" maxlength="80"></label>
        <label class="field" for="fPhone">رقم الموبايل<input id="fPhone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="مثلًا 05xxxxxxxx أو 01xxxxxxxxx" dir="ltr" style="text-align:right" maxlength="20"></label>
      </div>
      <label class="field" for="fEntry">باسورد الاختبار<input id="fEntry" type="password" autocomplete="off" required dir="ltr" style="text-align:right;max-width:220px" maxlength="20"><span class="small muted">هتاخده من المسؤول عن الاختبار.</span></label>
      ${lock || S.needAdmin ? `<label class="field" for="fAdmin">باسورد المسؤول<input id="fAdmin" type="password" autocomplete="off" dir="ltr" style="text-align:right;max-width:220px" maxlength="20"><span class="small muted">بيكتبه المسؤول عن الاختبار بس.</span></label>` : ""}
      <p id="formErr" class="err" role="alert">${esc(S.err)}</p>
      <div class="row"><button class="primary" type="submit" id="startBtn" ${S.busy ? "disabled" : ""}>${S.busy ? "بيجهّز الاختبار…" : "ابدأ الاختبار"}</button></div>
    </form>
  </div>`;
  $("#startForm").addEventListener("submit", onStart);
  clearInterval(lockTimer); if (lock){ lockTimer = setInterval(tickLock, 1000); tickLock(); }
  markEnter("start");
}
const ERRORS = {
  already_done: "الرقم ده عمل الاختبار ده قبل كده. لإعادة الاختبار لازم المسؤول يكتب باسورد المسؤول.",
  device_locked: "فيه اختبار اتسلّم من الجهاز ده من أقل من ساعة. استنى لحد ما العداد يخلص، أو خلي المسؤول يكتب باسورده.",
  bad_override: "باسورد المسؤول غلط.",
  bad_entry: "باسورد الاختبار غلط. اتأكد منه من المسؤول عن الاختبار.",
  need_entry: "اكتب باسورد الاختبار.",
  entry_locked: "محاولات غلط كتير لباسورد الاختبار. جرّب بعد نص ساعة.",
  override_locked: "محاولات غلط كتير لباسورد المسؤول. جرّب بعد نص ساعة.",
  bad_phone: "اكتب رقم موبايل صحيح.",
  bad_name: "اكتب اسمك بالكامل.",
  no_api: "الاختبار لسه مش متوصّل بالسيرفر. بلّغ المسؤول عن الاختبار.",
  network: "مقدرناش نوصل للسيرفر. اتأكد من النت وجرّب تاني."
};
async function onStart(e){
  e.preventDefault();
  if (S.busy) return;
  const name = $("#fName").value.trim().replace(/\s+/g, " ");
  const phone = normDigits($("#fPhone").value).replace(/[^\d+]/g, "");
  const digits = phone.replace(/\D/g, "").replace(/^00/, "");
  const fail = m => { S.err = m; $("#formErr").textContent = m; };
  if (name.length < 3 || !/\s/.test(name)) return fail("اكتب اسمك بالكامل (الاسم الأول والأخير).");
  if (digits.length < 9 || digits.length > 15) return fail(ERRORS.bad_phone);
  const adminEl = $("#fAdmin"), override = adminEl ? adminEl.value.trim() : "";
  const entry = normDigits($("#fEntry").value).trim();
  if (!DEMO && !entry) return fail("اكتب باسورد الاختبار.");
  S.busy = true; S.err = ""; const keep = { name, phone };
  $("#startBtn").disabled = true; $("#startBtn").textContent = "بيجهّز الاختبار…"; $("#formErr").textContent = "";
  try{
    const r = DEMO ? { attemptId: "demo" + Date.now().toString(36), startedAt: Date.now(), now: Date.now(), mins: BANK.mins } : await api({ action:"start", test: BANK.id, name, phone, deviceId: deviceId(), entry, override: override || undefined });
    S.draft = { v:2, attemptId:r.attemptId, name, phone, startedAt:r.startedAt, offset:r.now - Date.now(), mins:r.mins || BANK.mins, answers: r.answers || {}, tabSwitches:0, qset: r.qset || (DEMO ? demoPick() : null) };
    if (W) S.draft.texts = { BR: myBrief().id };
    store.set(DRAFT_KEY, S.draft); store.del(LOCK_KEY); S.lock = 0; S.needAdmin = false;
    S.busy = false; S.view = "test"; render();
  }catch(err){
    S.busy = false;
    if (err.message === "device_locked" && err.data && err.data.until){ S.lock = Date.now() + (err.data.until - err.data.now); store.set(LOCK_KEY, S.lock); }
    if (err.message === "already_done" || err.message === "bad_override") S.needAdmin = true;
    render();
    $("#fName").value = keep.name; $("#fPhone").value = keep.phone; if (!/entry/.test(err.message)) $("#fEntry").value = entry;
    fail(ERRORS[err.message] || ERRORS.network);
  }
}

/* ---------------- test ---------------- */
let timerId = null, saveTimer = null, syncTimer = null, dirty = false;
function now(){ return Date.now() + (S.draft.offset || 0); }
function remaining(){ return S.draft.mins * 60 - (now() - S.draft.startedAt) / 1000; }
function renderQ(q, n, inCase){
  const v = S.draft.answers[q.id];
  const opts = optOrder(q).map((i, pos) => `<label class="opt ${v === OPT_IDS[i] ? "on" : ""}" for="${q.id}-${OPT_IDS[i]}"><input type="radio" name="${q.id}" id="${q.id}-${OPT_IDS[i]}" value="${OPT_IDS[i]}" ${v === OPT_IDS[i] ? "checked" : ""}><b class="olet">${LETTERS[pos]}</b><span class="otext">${rich(q.o[i])}</span></label>`).join("");
  return `<article class="card q ${inCase ? "case-q" : ""} ${v ? "done" : ""}" id="q-${q.id}"><div class="qhead"><span class="qnum">${n}</span><div style="flex:1;display:flex;flex-direction:column;gap:8px">${qBody(q)}</div></div><div class="opts" role="radiogroup" aria-label="سؤال ${n}">${opts}</div></article>`;
}
function renderTest(){
  const d = S.draft; let n = 0;
  const body = blocksFor(d.attemptId).map(b => {
    if (b.type === "q") return renderQ(b.q, ++n, false);
    return `<section class="card case-card"><span class="case-label">CASE STUDY</span><h2 class="case-title">${rich(b.c.title.replace(/^Case\s*—\s*/, ""))}</h2><div class="muted intro">${b.c.intro}</div><p class="hint" style="margin:0">الأسئلة اللي تحت على الحالة دي.</p></section>` + b.c.qs.map(q => renderQ(q, ++n, true)).join("");
  }).join("");
  const wb = W ? (() => { const br = myBrief(), t = S.draft.texts || {}; return `<section class="card case-card"><span class="case-label">PRACTICAL TASK</span><h2 class="case-title">${esc(W.title.replace(/^.*—\s*/, ""))}</h2><p class="muted intro" style="margin:0">${esc(W.intro)}</p><div class="note" style="margin:0"><b>الـ Brief:</b> ${rich(br.text)}</div></section>` + W.tasks.map(x => `<article class="card q case-q ${textDone(t[x.id]) ? "done" : ""}" id="q-${x.id}"><div class="qhead"><span class="qnum">${++n}</span><div style="flex:1;display:flex;flex-direction:column;gap:8px"><p class="qt" style="margin:0">${rich(x.q)}</p></div></div><textarea id="tx-${x.id}" data-w="${x.id}" rows="8" maxlength="${x.max}" placeholder="اكتب هنا…" style="resize:vertical;line-height:1.7">${esc(t[x.id] || "")}</textarea><span class="small muted" id="cnt-${x.id}"></span></article>`).join(""); })() : "";
  $("#app").innerHTML = `
  <div class="topbar"><div class="in">
    <div style="display:flex;flex-direction:column"><b>${esc(d.name)}</b><span class="small muted">Massar Group · ${esc(BANK.name)} Test</span></div>
    <div class="row" style="flex:1;max-width:340px"><div class="bar"><i id="progBar" style="width:0%"></i></div><span id="progTxt" class="small muted"></span></div>
    <span id="timer" class="timer" aria-live="off">--:--</span>
  </div></div>
  <div class="wrap">${body}${wb}</div>
  <div class="footer"><div class="in"><span id="footTxt" class="small muted"></span><button id="submitBtn" class="primary">تسليم الاختبار</button></div></div>
  <div id="modal"></div>`;
  allQs().forEach(q => document.querySelectorAll(`input[name="${q.id}"]`).forEach(r => r.addEventListener("change", () => {
    S.draft.answers[q.id] = r.value;
    document.querySelectorAll(`#q-${q.id} .opt`).forEach(el => el.classList.toggle("on", el.querySelector("input").checked));
    document.getElementById("q-" + q.id).classList.add("done");
    saveSoon(); updateProgress();
  })));
  document.querySelectorAll("textarea[data-w]").forEach(el => {
    const id = el.dataset.w, cnt = () => { const w = el.value.trim().split(/\s+/).filter(Boolean).length; $("#cnt-" + id).textContent = `${w} كلمة`; };
    cnt();
    el.addEventListener("input", () => { S.draft.texts = S.draft.texts || {}; S.draft.texts[id] = el.value; S.draft.texts.BR = myBrief().id; document.getElementById("q-" + id).classList.toggle("done", textDone(el.value)); cnt(); saveSoon(); updateProgress(); });
  });
  updateProgress();
  $("#submitBtn").onclick = askSubmit;
  clearInterval(timerId); timerId = setInterval(tick, 1000); tick();
  clearInterval(syncTimer); syncTimer = setInterval(() => sync(false, true), 15000);
  markEnter("test");
}
function saveSoon(){ dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(DRAFT_KEY, S.draft), 250); }
/* بيبعت الإجابات لو اتغيرت، وبيبعت «نبض» كل 15 ثانية عشان السيرفر يعرف إن الصفحة لسه مفتوحة */
async function sync(keepalive, beat){
  if (DEMO || (!dirty && !beat) || !S.draft || S.draft.submittedAt) return;
  dirty = false;
  try{ await api({ action:"progress", test:BANK.id, attemptId:S.draft.attemptId, answers:S.draft.answers, texts:S.draft.texts || null, tabSwitches:S.draft.tabSwitches || 0 }, { keepalive }); }
  catch(e){ dirty = true; return; }
}
function updateProgress(){
  const a = answeredCount(), pct = Math.round(a / totalQ() * 100);
  const bar = $("#progBar"); if (bar) bar.style.width = pct + "%";
  const t = $("#progTxt"); if (t) t.textContent = `${a} / ${totalQ()}`;
  const f = $("#footTxt"); if (f) f.textContent = a === totalQ() ? "جاوبت على كل الأسئلة" : `فاضل ${totalQ() - a} سؤال`;
}
function tick(){
  if (S.view !== "test"){ clearInterval(timerId); return; }
  const r = remaining(), el = $("#timer");
  if (el){ el.textContent = fmtTime(r); el.classList.toggle("low", r < 300); }
  if (r <= 0){ clearInterval(timerId); finalize(true); }
}
function askSubmit(){
  const left = totalQ() - answeredCount();
  $("#modal").innerHTML = `<div class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="card modal">
    <h2 id="mt">تسليم الاختبار؟</h2>
    <p class="muted" style="margin:0">${left ? `لسه فيه <b>${left}</b> سؤال من غير إجابة.` : "جاوبت على كل الأسئلة."} بعد التسليم مش هتقدر تعدّل.</p>
    <div class="row"><button id="mYes" class="primary">سلّم</button><button id="mNo">ارجع للأسئلة</button></div></div></div>`;
  $("#mNo").onclick = () => $("#modal").innerHTML = "";
  $("#mYes").onclick = () => finalize(false);
  $("#mYes").focus();
}
/* auto: true = الوقت خلص، "left" = خرج من الصفحة، false = سلّم بنفسه */
function finalize(auto, keepalive){
  if (!S.draft || S.draft.submittedAt) return;
  clearInterval(timerId); clearInterval(syncTimer);
  const d = S.draft;
  d.submittedAt = now(); d.auto = auto === "left" ? "left" : !!auto;
  store.set(DRAFT_KEY, d);
  store.set(LOCK_KEY, Date.now() + LOCK_MIN * 60000);
  S.justSubmitted = auto !== "left"; S.view = "done";
  sendSubmission(keepalive);
}
async function sendSubmission(keepalive){
  const d = S.draft;
  if (DEMO){ d.sent = true; store.set(DRAFT_KEY, d); S.send = "ok"; render(); return; }
  S.send = "sending"; render();
  for (let attempt = 0; attempt < 4; attempt++){
    try{
      await api({ action:"submit", test:BANK.id, attemptId:d.attemptId, answers:d.answers, texts:d.texts || null, tabSwitches:d.tabSwitches || 0, auto:d.auto }, { keepalive: !!keepalive && attempt === 0 });
      d.sent = true; store.set(DRAFT_KEY, d); S.send = "ok"; render(); return;
    }catch(e){
      if (e.message === "not_found" || e.message === "no_api") break;
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  S.send = "fail"; render();
}

/* ---------------- done ---------------- */
function renderDone(){
  const d = S.draft;
  const st = d.sent ? "ok" : (S.send || "fail");
  $("#app").innerHTML = `<div class="wrap">
    <img class="brandlogo" src="assets/logo.png" alt="Massar Group" width="180" height="47">
    <section class="card">
      ${st === "ok" ? `<svg class="okmark" viewBox="0 0 52 52" width="60" height="60" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="none"/><path d="M15 27 l7 7 l15 -16" fill="none"/></svg>` : ""}
      <span class="sec-tag">${d.auto === "left" ? "اتسلّم لأنك خرجت من الصفحة" : d.auto ? "الوقت خلص واتسلّم تلقائيًا" : "اتسلّم"}</span>
      <h1>شكرًا يا ${esc(d.name.split(" ")[0])}</h1>
      ${st === "ok" && DEMO ? `<div class="note warn"><b>وضع تجربة:</b> الاختبار اتسلّم، بس الإجابات ماتبعتتش لأن الملف مش متوصّل بالـ Google Sheet.</div>` : st === "ok" ? `<div class="note">إجاباتك وصلت لفريق Massar، وهيتواصلوا معاك. تقدر تقفل الصفحة.</div>`
        : st === "sending" ? `<div class="note">بنبعت إجاباتك… متقفلش الصفحة.</div>`
        : `<div class="note warn">الإجابات لسه موصلتش، غالبًا بسبب النت. إجاباتك محفوظة على الجهاز ده، اتأكد من النت ودوس «ابعت تاني».</div>
           <div class="row"><button class="primary" id="retryBtn">ابعت تاني</button></div>`}
    </section>
  </div>`;
  if (st === "ok") $("#app .wrap").insertAdjacentHTML("beforeend", `<p class="small muted" style="margin:0">الجهاز ده مقفول على الاختبار ده لمدة ساعة. لو فيه مرشح تاني والمسؤول موجود: <a href="#" id="newCand">افتح صفحة البداية</a></p>`);
  const nc = $("#newCand"); if (nc) nc.onclick = e => { e.preventDefault(); store.del(DRAFT_KEY); S.draft = null; S.view = "start"; render(); };
  const rb = $("#retryBtn"); if (rb) rb.onclick = sendSubmission;
  if (st === "ok" && markEnter("done") && S.justSubmitted){ S.justSubmitted = false; confetti(); }
}

/* الخروج من الصفحة (تاب تاني، تصغير، قفل التاب، Refresh) = تسليم فوري */
function leave(){
  if (S.view !== "test" || !S.draft || S.draft.submittedAt) return;
  S.draft.tabSwitches = (S.draft.tabSwitches || 0) + 1;
  finalize("left", true);
}
document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
window.addEventListener("pagehide", leave);
window.addEventListener("beforeunload", e => { if (S.view === "test" && S.draft && !S.draft.submittedAt){ e.preventDefault(); e.returnValue = ""; } });

function render(){
  if (!BANK){ document.body.textContent = "Missing question bank"; return; }
  if (S.view === "test" && S.draft && !S.draft.submittedAt){ renderTest(); return; }
  if (S.draft && S.draft.submittedAt && S.view !== "start"){ renderDone(); return; }
  S.view = "start"; renderStart();
}
if (S.draft && S.draft.v !== 2){ store.del(DRAFT_KEY); S.draft = null; }
/* اختبار مبدوء ومتسلّمش = الصفحة اتقفلت أو اتعملها Refresh؛ يتسلّم بالإجابات المحفوظة */
if (S.draft && !S.draft.submittedAt){
  if (DEMO){ store.del(DRAFT_KEY); S.draft = null; }
  else { S.draft.submittedAt = Date.now() + (S.draft.offset || 0); S.draft.auto = "left"; store.set(DRAFT_KEY, S.draft); store.set(LOCK_KEY, Date.now() + LOCK_MIN * 60000); }
}
if (S.draft && S.draft.submittedAt){ S.view = "done"; if (!S.draft.sent) sendSubmission(); else render(); }
else render();
