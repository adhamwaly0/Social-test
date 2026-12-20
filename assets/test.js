"use strict";
/* Massar placement test — candidate app. The page sets window.TEST_ID ("media" | "social"). */
const BANK = window.BANKS[window.TEST_ID];
const DRAFT_KEY = `massar-${BANK.id}-draft-v2`;
const TOTAL_Q = BANK.singles.length + BANK.cases.reduce((n, c) => n + c.qs.length, 0);
const DEMO = !API_URL;
let S = { view:"start", draft: store.get(DRAFT_KEY), busy:false, err:"", send:null };

/* order: single questions and the two cases mixed per candidate; options shuffled per candidate */
function blocksFor(seed){
  const rnd = seeded(seed);
  const blocks = shuffled([...BANK.singles.map(q => ({ type:"q", q })), ...BANK.cases.map(c => ({ type:"case", c }))], rnd);
  if (blocks[0].type === "case"){ const k = blocks.findIndex(b => b.type === "q"); [blocks[0], blocks[k]] = [blocks[k], blocks[0]]; }
  return blocks;
}
function allQs(){ return [...BANK.singles, ...BANK.cases.flatMap(c => c.qs)]; }
function optOrder(q){ return shuffled([0,1,2,3], seeded(q.id + ":" + S.draft.attemptId)); }
function answeredCount(){ return Object.keys(S.draft.answers || {}).length; }

/* ---------------- start ---------------- */
function renderStart(){
  const d = S.draft;
  const resume = d && !d.submittedAt;
  $("#app").innerHTML = `
  <div class="wrap">
    <header style="display:flex;flex-direction:column;gap:10px">
      <img class="brandlogo" src="assets/logo.png" alt="Massar Group" width="180" height="47">
      <div style="display:flex;flex-direction:column;gap:2px"><span class="sec-tag" style="direction:ltr;align-self:flex-start">${esc(BANK.tag)}</span><h1>اختبار تحديد المستوى</h1></div>
    </header>
    ${DEMO ? `<div class="note warn"><b>وضع تجربة:</b> الملف ده لسه مش متوصّل بالـ Google Sheet، فتقدر تجرّب الاختبار بس الإجابات مش هتتبعت. للتوصيل: حط رابط الـ Web app في سطر <bdi dir="ltr">API_URL</bdi> (في أول الملف، أو في config.js لو رافعه على GitHub).</div>` : ""}
    ${resume ? `<div class="note warn row" style="justify-content:space-between"><span>فيه اختبار مبدوء على الجهاز ده باسم <b>${esc(d.name)}</b>.</span><span class="row"><button id="resumeBtn" class="primary">كمّل الاختبار</button><button id="notMeBtn">مش أنا</button></span></div>` : ""}
    <section class="card">
      <h2>قبل ما تبدأ</h2>
      <ul class="muted" style="margin:0;padding-inline-start:20px">
        <li>${TOTAL_Q} سؤال اختيار من متعدد في ${BANK.mins} دقيقة، منهم ${BANK.cases.length === 2 ? "حالتين" : BANK.cases.length + " حالات"} عملي (Case) عليهم أسئلة.</li>
        <li>الأسئلة متنوعة في المواضيع والصعوبة ومش مترتبة. جاوب على قد ما تقدر، ومفيش خصم على الإجابة الغلط.</li>
        <li>الوقت بيبدأ أول ما تضغط «ابدأ»، وبيتسلّم تلقائيًا لما يخلص. لو الصفحة اتقفلت ارجع للينك وكمّل بنفس الرقم.</li>
        <li>${esc(BANK.note)} الخروج من الصفحة بيتسجل.</li>
        <li>كل رقم موبايل ليه محاولة واحدة بس. النتيجة بتوصل لفريق Massar مباشرة.</li>
      </ul>
    </section>
    <form id="startForm" class="card" novalidate>
      <h2>بياناتك</h2>
      <div class="grid2">
        <label class="field" for="fName">الاسم بالكامل<input id="fName" type="text" required autocomplete="name" maxlength="80"></label>
        <label class="field" for="fPhone">رقم الموبايل<input id="fPhone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="مثلًا 05xxxxxxxx أو 01xxxxxxxxx" dir="ltr" style="text-align:right" maxlength="20"></label>
      </div>
      <p id="formErr" class="err" role="alert">${esc(S.err)}</p>
      <div class="row"><button class="primary" type="submit" id="startBtn" ${S.busy ? "disabled" : ""}>${S.busy ? "بيجهّز الاختبار…" : "ابدأ الاختبار"}</button></div>
    </form>
  </div>`;
  $("#startForm").addEventListener("submit", onStart);
  if (resume){
    $("#resumeBtn").onclick = () => { S.view = "test"; render(); };
    $("#notMeBtn").onclick = () => { store.del(DRAFT_KEY); S.draft = null; render(); };
  }
  markEnter("start");
}
const ERRORS = {
  already_done: "الرقم ده عمل الاختبار ده قبل كده. لو فيه مشكلة كلّم المسؤول عن الاختبار.",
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
  S.busy = true; S.err = ""; const keep = { name, phone };
  $("#startBtn").disabled = true; $("#startBtn").textContent = "بيجهّز الاختبار…"; $("#formErr").textContent = "";
  try{
    const r = DEMO ? { attemptId: "demo" + Date.now().toString(36), startedAt: Date.now(), now: Date.now(), mins: BANK.mins } : await api({ action:"start", test: BANK.id, name, phone });
    S.draft = { v:2, attemptId:r.attemptId, name, phone, startedAt:r.startedAt, offset:r.now - Date.now(), mins:r.mins || BANK.mins, answers: r.answers || {}, tabSwitches:0 };
    store.set(DRAFT_KEY, S.draft);
    S.busy = false; S.view = "test"; render();
  }catch(err){
    S.busy = false; render();
    $("#fName").value = keep.name; $("#fPhone").value = keep.phone;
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
  $("#app").innerHTML = `
  <div class="topbar"><div class="in">
    <div style="display:flex;flex-direction:column"><b>${esc(d.name)}</b><span class="small muted">Massar Group · ${esc(BANK.name)} Test</span></div>
    <div class="row" style="flex:1;max-width:340px"><div class="bar"><i id="progBar" style="width:0%"></i></div><span id="progTxt" class="small muted"></span></div>
    <span id="timer" class="timer" aria-live="off">--:--</span>
  </div></div>
  <div class="wrap">${body}</div>
  <div class="footer"><div class="in"><span id="footTxt" class="small muted"></span><button id="submitBtn" class="primary">تسليم الاختبار</button></div></div>
  <div id="modal"></div>`;
  allQs().forEach(q => document.querySelectorAll(`input[name="${q.id}"]`).forEach(r => r.addEventListener("change", () => {
    S.draft.answers[q.id] = r.value;
    document.querySelectorAll(`#q-${q.id} .opt`).forEach(el => el.classList.toggle("on", el.querySelector("input").checked));
    document.getElementById("q-" + q.id).classList.add("done");
    saveSoon(); updateProgress();
  })));
  updateProgress();
  $("#submitBtn").onclick = askSubmit;
  clearInterval(timerId); timerId = setInterval(tick, 1000); tick();
  clearInterval(syncTimer); syncTimer = setInterval(() => sync(false), 20000);
  markEnter("test");
}
function saveSoon(){ dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(DRAFT_KEY, S.draft), 250); }
async function sync(keepalive){
  if (DEMO || !dirty || !S.draft || S.draft.submittedAt) return;
  dirty = false;
  try{ await api({ action:"progress", test:BANK.id, attemptId:S.draft.attemptId, answers:S.draft.answers, tabSwitches:S.draft.tabSwitches || 0 }, { keepalive }); }
  catch(e){ dirty = true; }
}
function updateProgress(){
  const a = answeredCount(), pct = Math.round(a / TOTAL_Q * 100);
  const bar = $("#progBar"); if (bar) bar.style.width = pct + "%";
  const t = $("#progTxt"); if (t) t.textContent = `${a} / ${TOTAL_Q}`;
  const f = $("#footTxt"); if (f) f.textContent = a === TOTAL_Q ? "جاوبت على كل الأسئلة" : `فاضل ${TOTAL_Q - a} سؤال`;
}
function tick(){
  if (S.view !== "test"){ clearInterval(timerId); return; }
  const r = remaining(), el = $("#timer");
  if (el){ el.textContent = fmtTime(r); el.classList.toggle("low", r < 300); }
  if (r <= 0){ clearInterval(timerId); finalize(true); }
}
function askSubmit(){
  const left = TOTAL_Q - answeredCount();
  $("#modal").innerHTML = `<div class="modal-bg" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="card modal">
    <h2 id="mt">تسليم الاختبار؟</h2>
    <p class="muted" style="margin:0">${left ? `لسه فيه <b>${left}</b> سؤال من غير إجابة.` : "جاوبت على كل الأسئلة."} بعد التسليم مش هتقدر تعدّل.</p>
    <div class="row"><button id="mYes" class="primary">سلّم</button><button id="mNo">ارجع للأسئلة</button></div></div></div>`;
  $("#mNo").onclick = () => $("#modal").innerHTML = "";
  $("#mYes").onclick = () => finalize(false);
  $("#mYes").focus();
}
function finalize(auto){
  clearInterval(timerId); clearInterval(syncTimer);
  const d = S.draft;
  d.submittedAt = now(); d.auto = !!auto;
  store.set(DRAFT_KEY, d);
  S.justSubmitted = true; S.view = "done";
  sendSubmission();
}
async function sendSubmission(){
  const d = S.draft;
  if (DEMO){ d.sent = true; store.set(DRAFT_KEY, d); S.send = "ok"; render(); return; }
  S.send = "sending"; render();
  for (let attempt = 0; attempt < 4; attempt++){
    try{
      await api({ action:"submit", test:BANK.id, attemptId:d.attemptId, answers:d.answers, tabSwitches:d.tabSwitches || 0, auto:!!d.auto });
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
      <span class="sec-tag">${d.auto ? "الوقت خلص واتسلّم تلقائيًا" : "اتسلّم"}</span>
      <h1>شكرًا يا ${esc(d.name.split(" ")[0])}</h1>
      ${st === "ok" && DEMO ? `<div class="note warn"><b>وضع تجربة:</b> الاختبار اتسلّم، بس الإجابات ماتبعتتش لأن الملف مش متوصّل بالـ Google Sheet.</div>` : st === "ok" ? `<div class="note">إجاباتك وصلت لفريق Massar، وهيتواصلوا معاك. تقدر تقفل الصفحة.</div>`
        : st === "sending" ? `<div class="note">بنبعت إجاباتك… متقفلش الصفحة.</div>`
        : `<div class="note warn">الإجابات لسه موصلتش، غالبًا بسبب النت. إجاباتك محفوظة على الجهاز ده، اتأكد من النت ودوس «ابعت تاني».</div>
           <div class="row"><button class="primary" id="retryBtn">ابعت تاني</button></div>`}
    </section>
  </div>`;
  if (st === "ok") $("#app .wrap").insertAdjacentHTML("beforeend", `<p class="small muted" style="margin:0">مرشح تاني هيعمل الاختبار على نفس الجهاز؟ <a href="#" id="newCand">ابدأ من الأول</a></p>`);
  const nc = $("#newCand"); if (nc) nc.onclick = e => { e.preventDefault(); store.del(DRAFT_KEY); S.draft = null; S.view = "start"; render(); };
  const rb = $("#retryBtn"); if (rb) rb.onclick = sendSubmission;
  if (st === "ok" && markEnter("done") && S.justSubmitted){ S.justSubmitted = false; confetti(); }
}

document.addEventListener("visibilitychange", () => {
  if (S.view !== "test" || !S.draft || S.draft.submittedAt) return;
  if (document.hidden){ S.draft.tabSwitches = (S.draft.tabSwitches || 0) + 1; store.set(DRAFT_KEY, S.draft); dirty = true; sync(true); }
});

function render(){
  if (!BANK){ document.body.textContent = "Missing question bank"; return; }
  if (S.view === "test" && S.draft && !S.draft.submittedAt){ renderTest(); return; }
  if (S.draft && S.draft.submittedAt && S.view !== "start"){ renderDone(); return; }
  S.view = "start"; renderStart();
}
if (S.draft && S.draft.v !== 2){ store.del(DRAFT_KEY); S.draft = null; }
if (S.draft && S.draft.submittedAt){ S.view = "done"; if (!S.draft.sent) sendSubmission(); else render(); }
else render();
