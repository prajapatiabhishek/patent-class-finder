/* Search, query writing and Excel writing. No network, no AI. Also runs in Node for tests. */
(function (root) {
  const STOP = new Set("a an and or the of for in on with to by from as at is are its into using used use based having device devices system systems method methods apparatus assembly medical new improved e g i eg ie etc therefor thereof".split(" "));
  // British and spaced spellings are folded together, so either form finds the class.
  function fold(s) {
    return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/guide[\s-]wire/g, "guidewire").replace(/radio[\s-]opaque/g, "radiopaque")
      .replace(/micro[\s-]?needle/g, "microneedle").replace(/stent[\s-]graft/g, "stent graft")
      .replace(/oesoph/g, "esoph").replace(/haem/g, "hem").replace(/anaes/g, "anes").replace(/orthopaed/g, "orthoped")
      .replace(/fibre/g, "fiber").replace(/mould/g, "mold").replace(/colour/g, "color").replace(/centre/g, "center")
      .replace(/tumour/g, "tumor").replace(/is(e|ed|ing|ation|er)\b/g, "iz$1").replace(/aluminium/g, "aluminum")
      .replace(/[^a-z0-9]+/g, " ").trim();
  }
  const SUF = ["ations", "ables", "ions", "ings", "able", "ible", "ers", "ion", "ing", "ed", "er", "es", "s", "e"];
  function stem(w) {
    if (/\d/.test(w) || w.length < 5) return w.length === 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w;
    if (w === "lens" || w === "lenses") return "lens";
    if (w === "wearable" || w === "wearables") return "wearable";
    if (w.endsWith("ies")) return w.slice(0, -3) + "y";
    for (const x of SUF) if (w.endsWith(x) && w.length - x.length >= 4) { w = w.slice(0, -x.length); break; }
    return w.replace(/(.)\1$/, "$1");
  }
  const toks = s => fold(s).split(" ").filter(Boolean).map(stem);
  const content = s => fold(s).split(" ").filter(w => w && !STOP.has(w)).map(stem);

  function parse(text, base) {          // text rows -> parallel arrays, appended to base
    const b = base || { level: [], sym: [], title: [], ipc: [], parent: [], at: new Map() };
    const stack = [];
    for (const line of text.split("\n")) {
      const [l, s, t, i] = line.split("\t"), lv = +l;
      while (stack.length && stack[stack.length - 1][0] >= lv) stack.pop();
      if (b.at.has(s)) { stack.push([lv, b.at.get(s)]); continue; }
      const n = b.sym.length;
      // files can start in mid-tree, so fall back to the symbol itself for the parent
      let p = stack.length ? stack[stack.length - 1][1] : -1;
      if (p < 0 || !s.startsWith(b.sym[p].slice(0, 4))) { const u = s.includes("/") ? s.slice(0, 4) : s.length === 4 ? s.slice(0, 3) : s.length === 3 ? s[0] : ""; p = b.at.has(u) ? b.at.get(u) : -1; }
      b.level.push(lv); b.sym.push(s); b.title.push(t); b.ipc.push(i === "" ? s : i); b.parent.push(p);
      b.at.set(s, n); stack.push([lv, n]);
    }
    b.index = null; b.kids = null;
    return b;
  }
  function index(b) {
    if (b.index) return;
    const m = new Map(), len = new Uint16Array(b.sym.length);
    for (let i = 0; i < b.title.length; i++) {
      const set = new Set(content(b.title[i])); len[i] = set.size;
      for (const w of set) { let a = m.get(w); if (!a) m.set(w, a = []); a.push(i); }
    }
    b.index = m; b.len = len;
  }
  function kids(b) {
    if (!b.kids) { b.kids = new Map(); b.parent.forEach((p, i) => { if (p >= 0) { const a = b.kids.get(p); a ? a.push(i) : b.kids.set(p, [i]); } }); }
    return b.kids;
  }
  const under = (b, list) => { const K = kids(b), r = [], seen = new Set(), go = i => { if (seen.has(i)) return; seen.add(i); r.push(b.sym[i]); (K.get(i) || []).forEach(go); }; list.forEach(s => b.at.has(s) ? go(b.at.get(s)) : r.push(s)); return r; };
  const path = (b, i) => { const r = []; for (let p = b.parent[i]; p >= 0; p = b.parent[p]) r.unshift(p); return r; };

  function topicsFor(q, topics) {
    const Q = toks(q).join(" "); if (!Q) return [];
    const P = " " + Q + " ", words = content(q), out = [];
    topics.forEach((t, k) => {
      let best = 0, exact = false;
      for (const w of [t[0], ...t[1]]) {
        const s = toks(w).join(" ");
        if (P.includes(" " + s + " ")) { const v = s.length / Q.length; if (v > best) { best = v; exact = true; } }
        else if (words.length > 1) {     // all words of the listed phrase present, in any order
          const c = content(w); if (c.length > 1 && c.every(x => words.includes(x))) best = Math.max(best, .8 * c.join(" ").length / Q.length);
        }
      }
      if (best) out.push({ k, score: Math.min(1, best) });
    });
    out.sort((a, b) => b.score - a.score);
    return out.filter(o => o.score >= out[0].score * .45 && o.score > .2).slice(0, 3);
  }

  // guide topics that mention every typed word, offered as suggestions
  function related(q, topics, skip) {
    const words = content(q); if (!words.length) return [];
    return topics.map((t, k) => k).filter(k => !skip.includes(k) && words.every(w => content(topics[k][0] + " " + topics[k][1].join(" ")).includes(w))).slice(0, 8);
  }

  const CODE = /^([A-HY])(\d\d)?([A-Z])?\s*(\d{1,4})?(?:\s*\/\s*(\d{1,6}))?$/i;
  function asCode(q) {
    const m = CODE.exec(q.trim()); if (!m || !m[2] || (m[4] && !m[3])) return "";
    return (m[1] + m[2] + (m[3] || "")).toUpperCase() + (m[4] ? +m[4] + "/" + (m[5] || "00") : "");
  }

  // Ranks classes by their official titles. A word in the class's own title counts most,
  // a word in a heading above it counts less.
  function search(b, q, extra, strict) {
    index(b);
    const words = [...new Set(content(q))], N = b.sym.length;
    const miss = words.filter(w => !b.index.has(w)), W = words.filter(w => b.index.has(w));
    const score = new Map(), idf = w => Math.log(1 + N / (b.index.get(w) || [1]).length);
    const total = words.reduce((s, w) => s + (b.index.has(w) ? idf(w) : Math.log(1 + N / 3)), 0) || 1;
    const own = W.map(w => new Set(b.index.get(w))), I = W.map(idf);
    const cand = new Set(); own.forEach(s => s.forEach(i => cand.add(i)));
    for (const i of cand) {
      let s = 0, got = 0, near = 0;
      W.forEach((w, k) => {
        if (own[k].has(i)) { s += I[k]; got += I[k]; near++; return; }
        for (let p = b.parent[i], f = .7; p >= 0; p = b.parent[p], f *= .8) if (own[k].has(p)) { s += I[k] * f; got += I[k]; return; }
      });
      const c = got / total;
      if (strict && c < .5) continue;    // the guide already covers it, so skip weak matches
      score.set(i, s * c * c * (1 + .5 * near / Math.max(3, b.len[i])));
    }
    // close wordings from the guide lift a class a little, but never beat the typed words
    for (const e of extra || []) {
      const c = [...new Set(content(e))]; if (c.length < 2 || !c.every(w => b.index.has(w))) continue;
      const sets = c.map(w => new Set(b.index.get(w)));
      for (const i of sets[0]) if (sets.every(s => s.has(i))) score.set(i, (score.get(i) || 0) + c.reduce((s, w) => s + idf(w), 0) * .5);
    }
    const r = [...score].sort((a, c) => c[1] - a[1] || a[0] - c[0]), top = r.length ? r[0][1] : 0;
    return { hits: r.filter(x => x[1] >= top * .22).slice(0, 200).map(x => x[0]), miss: miss.map(m => fold(q).split(" ").find(x => stem(x) === m) || m), words: W };
  }

  /* ---- queries ----
     One entry per database. Each writes its own words part and classes part;
     join() combines them the same way everywhere. To add a database, add an entry here.
     low: "own"  the database includes smaller classes itself
          "list" it matches exact classes only, so the smaller ones are listed one by one */
  const quote = w => /[\s\-\/]/.test(w) ? '"' + w + '"' : w;
  const near = op => w => { const p = w.split(/[\s\-\/]+/).filter(Boolean); return p.length > 1 ? "(" + p.join(" " + op + " ") + ")" : w; };
  const or = a => a.join(" OR ");
  const orbit = s => { const m = /^([A-HY]\d\d[A-Z])(\d+)\/(\d+)$/.exec(s); return m[1] + "-" + m[2].padStart(3, "0") + "/" + m[3]; };
  const spaced = s => s.replace(/^([A-HY]\d\d[A-Z])(\d)/, "$1 $2");
  const DB = [
    { id: "patsnap", name: "PatSnap", group: "Paid", low: "own", words: (a, ti) => `${ti ? "TTL" : "TAC"}:(${or(a.map(quote))})`, codes: (c, sub) => `${sub ? "CPC_LOW" : "CPC"}:(${or(c)})` },
    { id: "orbit", name: "Orbit Intelligence", group: "Paid", low: "list", words: (a, ti) => `(${or(a.map(near("W")))})${ti ? "/TI" : "/TI/AB/CLMS/ICLM"}`, codes: c => `(${or(c.map(orbit))})/CPC` },
    { id: "derwent", name: "Derwent Innovation", group: "Paid", sep: "CPC-Any field", low: "list", words: (a, ti) => `${ti ? "TI" : "CTB"}=(${or(a.map(near("ADJ")))})` },
    { id: "patseer", name: "PatSeer", group: "Paid", low: "own", tacOnly: true, words: a => `TAC:(${or(a.map(quote))})`, codes: (c, sub) => `CPC:(${or(c.map(x => x + (sub ? "$" : "")))})` },
    { id: "google", name: "Google Patents", group: "Free", low: "own", words: (a, ti) => `${ti ? "TI" : "TAC"}=(${or(a.map(quote))})`, codes: (c, sub) => `(${or(c.map(x => `CPC=${x}${sub ? "/low" : ""}`))})`, url: q => "https://patents.google.com/?q=" + encodeURIComponent(q) },
    { id: "espacenet", name: "Espacenet", group: "Free", low: "own", words: (a, ti) => `(${or(a.map(w => `${ti ? "ti" : "ctxt"}=${quote(w)}`))})`, codes: (c, sub) => `(${or(c.map(x => `cpc="${x}${sub ? "/low" : ""}"`))})`, url: q => "https://worldwide.espacenet.com/patent/search?q=" + encodeURIComponent(q) },
    { id: "lens", name: "The Lens", group: "Free", low: "list", words: (a, ti) => (ti ? ["title"] : ["title", "abstract", "claim"]).map(f => `${f}:(${or(a.map(quote))})`).join(" OR ").replace(/^(.* OR (abstract|claim).*)$/, "($1)"), codes: c => `class_cpc.symbol:(${or(c.map(x => `"${x}"`))})`, url: q => "https://www.lens.org/lens/search/patent/list?q=" + encodeURIComponent(q) },
    { id: "patentscope", name: "PATENTSCOPE (WIPO)", group: "Free", low: "list", words: (a, ti) => (ti ? ["EN_TI"] : ["EN_TI", "EN_AB", "EN_CL"]).map(f => `${f}:(${or(a.map(quote))})`).join(" OR ").replace(/^(.* OR EN_.*)$/, "($1)"), codes: c => `CPC:(${or(c.map(x => `"${spaced(x)}"`))})`, url: q => "https://patentscope.wipo.int/search/en/result.jsf?query=" + encodeURIComponent(q) },
    { id: "uspto", name: "USPTO Patent Public Search", group: "Free", low: "list", words: (a, ti) => `(${or(a.map(quote))})${ti ? ".TI." : ".TI,AB,CLM."}`, codes: c => `(${or(c.map(x => x + ".CPC."))})`, open: "https://ppubs.uspto.gov/pubwebapp/" },
    { id: "inpass", name: "InPASS (India)", group: "Free", sep: "IPC field", ipc: true, words: a => or(a.map(quote)), open: "https://iprsearch.ipindia.gov.in/PublicSearch/" }
  ];
  const LIST_MAX = 60;       // longest list of single classes written into a query
  // o: {words, must, codes, all, ipc, mode: focus|wide|class|word, field: tac|ti, sub}
  // all = the codes with every smaller class under them
  function queries(o) {
    const tidy = a => a.map(w => w.replace(/["():=+*?$#<>]/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean);
    const kw = tidy(o.words), mu = tidy(o.must || []), ti = o.field === "ti", out = {};
    const useW = o.mode !== "class" && kw.length > 0, useC = o.mode !== "word" && o.codes.length > 0;
    for (const d of DB) {
      const long = o.sub && d.low === "list" && o.all && o.all.length > LIST_MAX;
      const list = o.sub && d.low === "list" && o.all && !long ? o.all : o.codes;
      const w = useW ? d.words(kw, ti) : "", m = mu.length ? d.words(mu, ti) : "", notes = [];
      let q, extra = "";
      if (d.sep) {           // classes go in a separate box on that site
        q = [d.id === "inpass" && w && m ? `(${w})` : w, d.id === "inpass" && w && m ? `(${m})` : m].filter(Boolean).join(" AND ");
        extra = useC ? (d.ipc ? o.ipc || [] : list.map(spaced)).join(d.ipc ? "; " : " OR ") : "";
      } else {
        const c = useC ? d.codes(list, o.sub) : "";
        // the "must also contain" part sits near the front, where it is easy to see
        q = w && c && o.mode === "wide" ? [m, `(${w} OR ${c})`].filter(Boolean).join(" AND ") : [w, m, c].filter(Boolean).join(" AND ");
      }
      if (useC && long && !d.ipc) notes.push(`There are ${o.all.length} smaller classes under your picks, too many to list, so this matches only the classes you ticked.`);
      if (d.sep && extra && q) notes.push(`Join the two boxes with ${o.mode === "wide" ? "OR" : "AND"}.`);
      if (ti && d.tacOnly) notes.push("Title only is not available here, so this searches title, abstract and claims.");
      out[d.id] = { q, extra, notes };
    }
    return out;
  }
  /* ---- a small .xlsx writer: sheets = [{name, widths, rows}] ; {f: url, t: text} is a link ---- */
  function xlsx(sheets) {
    const enc = new TextEncoder(), x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const col = n => (n > 25 ? String.fromCharCode(64 + Math.floor(n / 26)) : "") + String.fromCharCode(65 + n % 26);
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = "http://schemas.openxmlformats.org/", files = [];
    const add = (n, s) => files.push([n, enc.encode(H + s)]);
    add("[Content_Types].xml", `<Types xmlns="${M}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`);
    add("_rels/.rels", `<Relationships xmlns="${M}package/2006/relationships"><Relationship Id="rId1" Type="${M}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    add("xl/workbook.xml", `<workbook xmlns="${M}spreadsheetml/2006/main" xmlns:r="${M}officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
    add("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${M}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${M}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId99" Type="${M}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    add("xl/styles.xml", `<styleSheet xmlns="${M}spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><u/><sz val="10"/><color rgb="FF1F5FA8"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B1916"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
    sheets.forEach((s, k) => {
      const links = [];
      const body = s.rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => {
        const ref = col(j) + (i + 1), st = i ? (v && v.f ? 2 : 0) : 1;
        if (v && v.f) links.push([ref, v.f]);
        return `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${x(v && v.f ? v.t : v == null ? "" : v)}</t></is></c>`;
      }).join("") + "</row>").join("");
      add(`xl/worksheets/sheet${k + 1}.xml`, `<worksheet xmlns="${M}spreadsheetml/2006/main" xmlns:r="${M}officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData>${links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l[0]}" r:id="h${i}"/>`).join("")}</hyperlinks>` : ""}</worksheet>`);
      if (links.length) add(`xl/worksheets/_rels/sheet${k + 1}.xml.rels`, `<Relationships xmlns="${M}package/2006/relationships">${links.map((l, i) => `<Relationship Id="h${i}" Type="${M}officeDocument/2006/relationships/hyperlink" Target="${x(l[1])}" TargetMode="External"/>`).join("")}</Relationships>`);
    });
    // stored (uncompressed) zip
    const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const crc = d => { let c = ~0; for (const v of d) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
    const out = [], dir = []; let at = 0;
    const rec = (n, f) => { const u = new Uint8Array(n), v = new DataView(u.buffer); f(v); return u; };
    for (const [n, d] of files) {
      const nm = enc.encode(n), c = crc(d);
      const h = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 2048, true); v.setUint16(o + 8, 0x5A21, true); v.setUint32(o + 10, c, true); v.setUint32(o + 14, d.length, true); v.setUint32(o + 18, d.length, true); v.setUint16(o + 22, nm.length, true); };
      out.push(rec(30, v => { v.setUint32(0, 0x04034b50, true); h(v, 4); }), nm, d);
      const here = at;
      dir.push(rec(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); h(v, 6); v.setUint32(42, here, true); }), nm);
      at += 30 + nm.length + d.length;
    }
    const ds = dir.reduce((s, a) => s + a.length, 0);
    out.push(...dir, rec(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, ds, true); v.setUint32(16, at, true); }));
    const all = new Uint8Array(out.reduce((s, a) => s + a.length, 0)); let o = 0;
    for (const a of out) { all.set(a, o); o += a.length; }
    return all;
  }

  const api = { fold, stem, content, parse, kids, under, path, topicsFor, related, asCode, search, DB, queries, spaced, xlsx };
  if (typeof module !== "undefined") module.exports = api; else root.Engine = api;
})(this);
