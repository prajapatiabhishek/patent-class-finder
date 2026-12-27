{
const E = Engine, $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const KEY = "patent-class-finder.v1";
const START = "steerable catheter";
let base = E.parse(CPC_DATA.medical), full = false, shown = 25, last = null, sample = true;
// S is the search being built. words: [text, on]
let S = { q: START, words: [], codes: [], must: "", mode: "focus", field: "tac", sub: true };
let store = { saved: [] };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.saved)) store = s; } catch (e) {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; } };
const say = t => { $("msg").textContent = t; };

const title = i => base.title[i] || "(no title)";
// headings above a class can be very long, so show the first part of each
const brief = i => { const t = title(i).split(/; |, e\.g\.|, i\.e\./)[0]; return t.length > 80 ? t.slice(0, 78).replace(/\s\S*$/, "") + "…" : t; };
const offi = s => "https://worldwide.espacenet.com/patent/cpc-browser#!/CPC=" + s;
const gp = s => "https://patents.google.com/?q=" + encodeURIComponent("CPC=" + s + (s.includes("/") ? "/low" : ""));
function hl(t, words) {      // mark the words that matched
  const w = new Set(words);
  return t.split(/([A-Za-z\u00c0-\u024f]+)/).map(x => w.has(E.stem(E.fold(x))) ? `<mark>${esc(x)}</mark>` : esc(x)).join("");
}
function row(i, words, small) {
  const s = base.sym[i], on = S.codes.includes(s), up = E.path(base, i).slice(3), ipc = base.ipc[i];
  const pick = s.includes("/");
  return `<div class="row${on ? " on" : ""}" data-row="${s}"><label>${pick ? `<input type="checkbox" data-pick="${s}" aria-label="Add ${s}"${on ? " checked" : ""}>` : ""}</label><div class="code">${E.spaced(s)}</div><div>` +
    `<div class="own">${hl(title(i), words)}</div>` + (small || !up.length ? "" : `<div class="up">${up.map(p => hl(brief(p), words)).join(" › ")}</div>`) +
    (small ? "" : `<div class="acts"><button type="button" data-tree="${s}" aria-expanded="false">Nearby classes</button><a href="${offi(s)}" target="_blank" rel="noopener">Definition</a><a href="${gp(s)}" target="_blank" rel="noopener">Patents</a>` +
      (pick ? `<span class="soft">${ipc === "-" ? "No IPC equivalent" : ipc === s ? "Same in IPC" : "IPC " + E.spaced(ipc)}</span>` : "") + `</div>`) + `</div></div>`;
}

function find(q, keepBuild) {
  q = q.trim(); if (!q) return;
  S.q = q; shown = 25;
  const code = E.asCode(q);
  if (code) last = { code, at: base.at.has(code) ? base.at.get(code) : -1 };
  else {
    const t = E.topicsFor(q, CPC_TOPICS), r = E.search(base, q, t.flatMap(x => CPC_TOPICS[x.k][1]), t.length > 0);
    const guide = [], seen = new Set();
    t.forEach(x => { const c = CPC_TOPICS[x.k][2].filter(s => base.at.has(s) && !seen.has(s)); c.forEach(s => seen.add(s)); if (c.length) guide.push([x.k, c]); });
    last = { guide, hits: r.hits.filter(i => !seen.has(base.sym[i])), miss: r.miss, words: r.words, rel: E.related(q, CPC_TOPICS, t.map(x => x.k)) };
    if (!keepBuild) {
      const w = [q, ...(t.length && t[0].score > .6 ? CPC_TOPICS[t[0].k][1] : [])], f = new Set();
      S.words = w.filter(x => { const k = E.fold(x); return !f.has(k) && f.add(k); }).map((x, n) => [x, n < 5]);
    }
  }
  draw(); build();
}

function draw() {
  const R = $("results"), L = last; let h = "";
  const place = full ? "all technologies" : "medical classes";
  if (L.code) {
    if (L.at < 0) h = `<div class="block"><div class="head"><h2>${esc(E.spaced(L.code))} is not in the ${full ? "current CPC list" : "medical classes"}</h2></div><p class="note">${full ? "It may have been withdrawn or mistyped. Try the class above it." : "Switch to All technologies to look it up in every field."}</p>${full ? "" : `<p class="note"><button type="button" data-all>Search all technologies</button></p>`}</div>`;
    else {
      const k = E.kids(base).get(L.at) || [];
      h = `<div class="block"><div class="head"><h2>${E.spaced(L.code)}</h2></div>${row(L.at, [])}</div>`;
      if (k.length) h += `<div class="block"><div class="head"><h2>Directly under it</h2><span class="soft small">${k.length} classes</span></div>${k.slice(0, shown).map(i => row(i, [])).join("")}${more(k.length)}</div>`;
    }
  } else {
    for (const [k, c] of L.guide) h += `<div class="block"><div class="head"><h2>${esc(CPC_TOPICS[k][0])}</h2><span class="soft small">Hand-picked starting classes, best first</span></div>${c.map(s => row(base.at.get(s), L.words)).join("")}</div>`;
    h += `<div class="block"><div class="head"><h2>${L.guide.length ? "More from the official titles" : "Best matches in the official titles"}</h2><span class="soft small">${L.hits.length ? L.hits.length + (L.hits.length > 199 ? "+" : "") + " in " + place : ""}</span></div>`;
    if (L.miss.length) h += `<p class="note soft">Class titles never use ${L.miss.map(m => "“" + esc(m) + "”").join(", ")}${L.guide.length ? ", so the hand-picked list above is the better guide." : ". Try a plainer word for the same thing."}</p>`;
    h += L.hits.slice(0, shown).map(i => row(i, L.words)).join("") + more(L.hits.length);
    if (!L.hits.length) h += `<p class="note">${L.guide.length ? "No other class title matches closely." : "No class title matches in " + place + "."}</p>`;
    if (!full) h += `<p class="note"><button type="button" data-all>Search all technologies</button></p>`;
    h += "</div>";
    if (L.rel.length) h += `<div class="block"><div class="head"><h2>Related topics</h2></div><div class="chips" style="margin-top:12px">${L.rel.map(k => `<button type="button" data-q="${esc(CPC_TOPICS[k][0])}" style="text-decoration:none;color:inherit">${esc(CPC_TOPICS[k][0])}</button>`).join("")}</div></div>`;
  }
  R.innerHTML = h;
}
const more = n => n > shown ? `<p class="note"><button type="button" data-more>Show more</button></p>` : "";

let Q = {}, db = E.DB.some(d => d.id === store.db) ? store.db : "patsnap";
const GO = { inpass: "Paste this into the Title or Abstract box on InPASS.", derwent: "Paste this into Expert Search on Derwent Innovation.", uspto: "Paste this into Advanced Search." };
function showQuery() {
  const d = E.DB.find(x => x.id === db), r = Q[db], link = d.url && r.q ? d.url(r.q) : d.open || "";
  $("db").value = db;
  $("t-q").value = r.q || (d.sep && r.extra ? "" : "Tick a class or switch on a word.");
  const box = $("t-q"); box.style.height = "auto"; box.style.height = Math.min(box.scrollHeight + 4, 420) + "px";   // show the whole query
  const must = S.must.split(",").map(x => x.trim()).filter(Boolean);
  $("mustnote").textContent = must.length ? "Added to the query below: AND " + (must.length > 1 ? "(" + must.join(" OR ") + ")" : must[0]) : "";
  $("copyq").disabled = !r.q;
  $("openq").hidden = !link || link.length > 7000; if (link) $("openq").href = link;
  $("openq").textContent = d.url ? "Open results" : "Open site";
  $("sep").hidden = !r.extra; $("t-sep").value = r.extra; $("seph").textContent = d.sep ? "Then put these in the " + d.sep : "";
  const n = [GO[db], ...r.notes].filter(Boolean); $("dbnote").textContent = n.join(" "); $("dbnote").hidden = !n.length;
}
function build() {
  $("picked").innerHTML = S.codes.map(s => `<li><b>${E.spaced(s)}</b><span title="${esc(base.at.has(s) ? title(base.at.get(s)) : "")}">${esc(base.at.has(s) ? title(base.at.get(s)) : "")}</span><button type="button" data-drop="${s}" aria-label="Remove ${s}">×</button></li>`).join("");
  $("nopick").hidden = S.codes.length > 0;
  $("words").innerHTML = S.words.map((w, i) => `<button type="button" data-word="${i}" aria-pressed="${w[1]}">${esc(w[0])}</button>`).join("");
  for (const k of ["must", "mode", "field"]) if ($(k).value !== S[k]) $(k).value = S[k];
  $("sub").checked = S.sub;
  const ipc = [...new Set(S.codes.map(s => base.at.has(s) ? base.ipc[base.at.get(s)] : "-").filter(x => x !== "-"))].map(E.spaced);
  Q = E.queries({ words: S.words.filter(w => w[1]).map(w => w[0]), must: S.must.split(","), codes: S.codes, all: S.sub ? E.under(base, S.codes) : S.codes, ipc, mode: S.mode, field: S.field, sub: S.sub });
  showQuery();
  $("t-ipc").value = ipc.join("; "); $("copyipc").disabled = !ipc.length;
  $("jumpn").textContent = S.codes.length + (S.codes.length === 1 ? " class picked" : " classes picked");
  document.querySelectorAll("[data-pick]").forEach(c => { const on = S.codes.includes(c.dataset.pick); c.checked = on; c.closest(".row").classList.toggle("on", on); });
}

function saved() {
  $("nosaved").hidden = store.saved.length > 0;
  $("saved").innerHTML = store.saved.map((s, i) => {
    const gone = full ? s.codes.filter(c => !base.at.has(c)) : [];
    return `<li><button type="button" class="open" data-open="${i}">${esc(s.q)}</button><button type="button" class="link" data-del="${i}">Delete</button><span class="soft small">${s.codes.length} classes, saved ${esc(s.date)}${gone.length ? ". No longer in CPC: " + esc(gone.join(", ")) : s.version !== CPC_META.version ? ". Saved with CPC " + esc(s.version) + ", check for changes" : ""}</span></li>`;
  }).join("");
}

async function loadAll() {
  if (full) return true;
  for (const [n, s] of CPC_META.sections.entries()) {
    $("results").innerHTML = `<p class="soft">Loading all technologies, part ${n + 1} of ${CPC_META.sections.length}…</p>`;
    try {
      await new Promise((ok, no) => { if (CPC_DATA[s]) return ok(); const e = document.createElement("script"); e.src = "data/" + s + ".js?v=" + CPC_META.version; e.onload = ok; e.onerror = no; document.body.append(e); });
    } catch (e) { base = E.parse(CPC_DATA.medical); $("scope").value = "medical"; draw(); say("The full list could not be loaded. Check your connection and try again."); return false; }
    E.parse(CPC_DATA[s], base); CPC_DATA[s] = " ";
  }
  full = true; saved(); return true;
}
let med = null;
async function scope(v, q) {
  $("scope").value = v;
  if (v === "all") { if (!full) { med = E.parse(CPC_DATA.medical); if (!await loadAll()) return; med.all = base; } else if (med.all) base = med.all; full = true; }
  else if (full) { base = med; full = false; }
  if (q) find(q, true);
}

let dl = null;
if (window.claude && claude.use) claude.use("downloads").then(d => dl = d).catch(() => {});
async function give(name, bytes, type) {
  try {
    const blob = new Blob([bytes], { type });
    if (dl) await dl.save({ filename: name, data: blob });
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3); }
    say("File ready: " + name);
  } catch (e) { say("The download was stopped. Please try again."); }
}
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };

function excel() {
  const found = last.code ? [] : [...last.guide.flatMap(g => g[1].map(s => [s, "Hand-picked: " + CPC_TOPICS[g[0]][0]])), ...last.hits.slice(0, 100).map(i => [base.sym[i], "Title match"])];
  const list = [...S.codes.map(s => [s, "Yes", (found.find(f => f[0] === s) || [])[1] || "Added by you"]), ...found.filter(f => !S.codes.includes(f[0])).map(f => [f[0], "", f[1]])].filter(x => base.at.has(x[0]));
  const rows = list.map(([s, y, why]) => { const i = base.at.get(s), p = base.ipc[i]; return [E.spaced(s), y, title(i), E.path(base, i).slice(3).map(title).join(" › "), p === "-" ? "None" : E.spaced(p), why, { f: offi(s), t: "Definition" }, { f: gp(s), t: "Patents" }]; });
  const bytes = E.xlsx([
    { name: "Classes", widths: [17, 9, 50, 70, 15, 32, 12, 12], rows: [["CPC class", "Picked", "Title", "Where it sits", "IPC class", "How it was found", "Official text", "Google"], ...rows] },
    { name: "Queries", widths: [20, 110], rows: [["Database", "Query"], ...E.DB.flatMap(d => [[d.name, Q[d.id].q], ...(Q[d.id].extra && !d.ipc ? [[d.name + ", " + d.sep, Q[d.id].extra]] : [])]), ["IPC codes", $("t-ipc").value]] },
    { name: "Search details", widths: [24, 80], rows: [["Item", "Value"], ["Searched for", S.q], ["Words used", S.words.filter(w => w[1]).map(w => w[0]).join("; ")], ["Words switched off", S.words.filter(w => !w[1]).map(w => w[0]).join("; ")], ["Must also contain", S.must], ["CPC version", CPC_META.version], ["Date", today()]] }]);
  give("Classes - " + (S.q.replace(/[^\p{L}\p{N} _-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "search") + ".xlsx", bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

const own = () => { if (sample) { sample = false; S.codes = []; } };   // the opening example gives way to the first real search
$("find").addEventListener("submit", e => { e.preventDefault(); own(); find($("q").value); $("q").blur(); });
$("scope").addEventListener("change", e => scope(e.target.value, S.q));
$("addw").addEventListener("submit", e => { e.preventDefault(); const v = $("neww").value.trim(); if (v) { if (!S.words.some(w => E.fold(w[0]) === E.fold(v))) S.words.push([v, true]); $("neww").value = ""; build(); } });
$("must").addEventListener("input", e => { S.must = e.target.value; build(); });
for (const k of ["mode", "field"]) $(k).addEventListener("change", e => { S[k] = e.target.value; build(); });
$("sub").addEventListener("change", e => { S.sub = e.target.checked; build(); });
$("db").innerHTML = ["Paid", "Free"].map(g => `<optgroup label="${g}">${E.DB.filter(d => d.group === g).map(d => `<option value="${d.id}">${d.name}</option>`).join("")}</optgroup>`).join("");
$("db").addEventListener("change", e => { db = store.db = e.target.value; keep(); showQuery(); });
$("clear").addEventListener("click", () => { sample = false; S = { q: S.q, words: [], codes: [], must: "", mode: "focus", field: "tac", sub: true }; build(); say("Cleared."); });
$("xlsx").addEventListener("click", excel);
$("save").addEventListener("click", () => {
  if (!S.codes.length && !S.words.some(w => w[1])) return say("Pick a class or a word first.");
  store.saved = store.saved.filter(s => s.q !== S.q); store.saved.unshift({ ...JSON.parse(JSON.stringify(S)), date: today(), version: CPC_META.version });
  say(keep() ? "Saved in this browser." : "This browser blocks saving. Use Back up to keep a file."); saved();
});
$("backup").addEventListener("click", () => give("Class finder backup.json", new TextEncoder().encode(JSON.stringify(store, null, 1)), "application/json"));
$("restore").addEventListener("click", () => $("file").click());
$("file").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const ok = JSON.parse(await f.text()).saved.filter(s => typeof s.q === "string" && Array.isArray(s.codes) && s.codes.every(c => /^[A-HY]\d\d[A-Z]\d+\/\d+$/.test(c)) && Array.isArray(s.words) && s.words.every(Array.isArray));
    const names = new Set(ok.map(s => s.q)); store.saved = [...ok, ...store.saved.filter(s => !names.has(s.q))]; keep(); saved(); say(ok.length + " saved searches restored.");
  } catch (err) { say("That file is not a class finder backup."); }
});
document.addEventListener("click", async e => {
  const b = e.target.closest("button,input[data-pick]"); if (!b) return; const d = b.dataset;
  if (d.pick) { sample = false; S.codes = S.codes.includes(d.pick) ? S.codes.filter(c => c !== d.pick) : [...S.codes, d.pick]; build(); }
  else if (d.drop) { S.codes = S.codes.filter(c => c !== d.drop); build(); }
  else if (d.word) { S.words[d.word][1] = !S.words[d.word][1]; build(); }
  else if (d.q) { $("q").value = d.q; own(); find(d.q); scrollTo(0, 0); }
  else if ("more" in d) { shown += 50; draw(); build(); }
  else if ("all" in d) scope("all", S.q);
  else if (d.tree) {
    const r = b.closest(".row"), old = r.querySelector(".tree"); b.setAttribute("aria-expanded", !old); if (old) return old.remove();
    const i = base.at.get(d.tree), K = E.kids(base), p = base.parent[i];
    const near = [p, ...(K.get(p) || []).flatMap(x => x === i ? [x, ...(K.get(i) || [])] : [x])].filter(x => x >= 0);
    r.insertAdjacentHTML("beforeend", `<div class="tree" tabindex="0" role="region" aria-label="Classes near ${d.tree}">${near.slice(0, 120).map(x => row(x, [], true)).join("")}</div>`);
  }
  else if (d.copy) {
    const t = $(d.copy);
    try { await navigator.clipboard.writeText(t.value); b.textContent = "Copied"; } catch (x) { t.focus(); t.select(); b.textContent = document.execCommand("copy") ? "Copied" : "Press Ctrl+C"; }
    setTimeout(() => { b.textContent = "Copy"; }, 1600);
  }
  else if (d.open) {
    const s = store.saved[d.open]; sample = false; S = JSON.parse(JSON.stringify({ must: "", mode: "focus", field: "tac", sub: true, ...s }));
    $("q").value = S.q; if (!full && S.codes.some(c => !base.at.has(c))) await scope("all", ""); find(S.q, true); scrollTo(0, 0);
  }
  else if (d.del) { store.saved.splice(d.del, 1); keep(); saved(); }
});

$("ver").textContent = `CPC ${CPC_META.version}, ${CPC_META.classes.toLocaleString("en")} classes`;
$("try").innerHTML = "<span>Try</span>" + ["TAVR", "Left atrial appendage", "Drug-coated balloon", "Intravascular lithotripsy", "Thrombectomy"].map(t => `<button type="button" data-q="${t}">${t}</button>`).join("");
$("q").value = START; S.codes = ["A61M25/0133", "A61M25/0147", "A61M25/0136"];
// a new version of the page keeps what you were building
const start = d => { if (d && d.S) { S = d.S; sample = false; $("q").value = S.q; find(S.q, true); } else find(START); saved(); };
if (window.claude && claude.hot) { claude.hot.snapshot(() => ({ S })); claude.hot.ready ? claude.hot.ready(start) : start(claude.hot.data); } else start();
}
