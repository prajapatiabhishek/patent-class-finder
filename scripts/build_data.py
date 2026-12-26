"""Builds the data files the page reads.

  python scripts/build_data.py                 download the current official files, then build
  python scripts/build_data.py --scheme X.zip --ipc Y.txt --version 2027.01
                                               build from files you downloaded yourself

Official sources (free): https://www.cooperativepatentclassification.org/cpcSchemeAndDefinitions/bulk
Nothing is overwritten unless the new files pass the checks in check().
Needs only Python 3.9 or newer; no packages.
"""
import argparse, datetime, io, json, os, re, sys, urllib.request, zipfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data")
SITE = "https://www.cooperativepatentclassification.org"
BULK = SITE + "/cpcSchemeAndDefinitions/bulk"
IPC = SITE + "/sites/default/files/cpc/concordances/cpc-ipc-concordance.txt"
MEDICAL = ("A61", "G16H")          # loaded first; the rest loads only when asked for


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "patent-class-finder"})
    with urllib.request.urlopen(req, timeout=180) as r:
        return r.read()


def squash(t):
    t = re.sub(r"\s+", " ", t).replace("{", "").replace("}", "")
    t = re.sub(r"\s+([;,.)])", r"\1", t)
    t = re.sub(r"([;,])(\s*[;,])+", r"\1", t)
    return t.strip(" ;,")


def text_of(el):
    """Text of a title part, leaving out the bracketed references to other classes."""
    if el.tag == "reference":
        return ""
    return (el.text or "") + "".join(text_of(c) + (c.tail or "") for c in el)


def read_scheme(blob):
    """Official scheme XML zip -> [(level, symbol, title)] in tree order."""
    z = zipfile.ZipFile(io.BytesIO(blob))
    files = {os.path.basename(n): n for n in z.namelist() if n.endswith(".xml")}
    names = sorted(n for n in files if re.fullmatch(r"cpc-scheme-[A-HY]\d\d[A-Z]\.xml", n))
    rows, seen = [], set()

    def add(level, sym, title):
        if sym and sym not in seen:
            seen.add(sym)
            rows.append((level, sym, squash(title)))

    def walk(item):
        sym = (item.findtext("classification-symbol") or "").replace(" ", "")
        ct = item.find("class-title")
        title = "; ".join(filter(None, (squash(text_of(p)) for p in ct.findall("title-part")))) if ct is not None else ""
        level = int(item.get("level", "0"))
        # level 6 items are printed captions that repeat the symbol of the group below them
        if level != 6 and re.fullmatch(r"[A-HY]\d\d[A-Z](\d+/\d+)?", sym):
            add(level, sym, title)
        for c in item.findall("classification-item"):
            walk(c)

    heads = {}                       # section and class titles live in the section files
    for sec in "ABCDEFGHY":
        n = files.get(f"cpc-scheme-{sec}.xml")
        if n:
            for it in ET.fromstring(z.read(n)).iter("classification-item"):
                s = (it.findtext("classification-symbol") or "").replace(" ", "")
                ct = it.find("class-title")
                # level 3 is an informal caption that shares the class symbol; level 4 is the class
                if it.get("level") in ("2", "4") and ct is not None and s not in heads:
                    heads[s] = "; ".join(filter(None, (squash(text_of(p)) for p in ct.findall("title-part"))))
    for n in names:
        sub = n[11:15]
        add(2, sub[0], heads.get(sub[0], ""))
        add(4, sub[:3], heads.get(sub[:3], ""))
        for it in ET.fromstring(z.read(files[n])).findall("classification-item"):
            walk(it)
    return rows


def read_ipc(text):
    m = {}
    for line in text.splitlines():
        p = re.findall(r"[A-HY]\d\d[A-Z]\s*\d+/\d+|CPCONLY", line)
        if p and p[0] != "CPCONLY":
            m[p[0].replace(" ", "")] = "-" if len(p) < 2 or p[1] == "CPCONLY" else p[1].replace(" ", "")
    return m


def read_topics():
    out = []
    for line in open(os.path.join(HERE, "topics.txt"), encoding="utf-8"):
        if line.strip() and not line.startswith("#"):
            name, words, codes = [x.strip() for x in line.split("|")]
            out.append([name, [w.strip() for w in words.split(",")], codes.split()])
    return out


def check(rows, ipc, topics):
    """Stop rather than publish a broken list."""
    have = {r[1] for r in rows}
    bad = []
    if not 230_000 < len(rows) < 320_000:
        bad.append(f"unexpected number of classes: {len(rows)}")
    if len(ipc) < 200_000:
        bad.append(f"IPC table too short: {len(ipc)}")
    for s in ("A", "A61", "A61M", "A61M25/0133", "A61F2/2418", "G16H50/20", "H04L9/00"):
        if s not in have:
            bad.append("missing " + s)
    blank = [r[1] for r in rows if not r[2]]
    if len(blank) > 50:
        bad.append(f"{len(blank)} classes without a title, such as {' '.join(blank[:8])}")
    if len(have - set(ipc)) > 2000:
        bad.append(f"{len(have - set(ipc))} classes are missing from the IPC table")
    if bad:
        sys.exit("Data NOT updated: " + "; ".join(bad))
    for t in topics:                 # a withdrawn class is dropped from the guide, and reported
        gone = [c for c in t[2] if c not in have]
        if gone:
            print("::warning::Topic", t[0], "uses withdrawn classes:", " ".join(gone))
            t[2] = [c for c in t[2] if c in have]


def write(rows, ipc, topics, version):
    os.makedirs(OUT, exist_ok=True)
    groups = {"medical": []}
    for lv, s, t in rows:
        i = ipc.get(s, "")
        line = f"{lv}\t{s}\t{t}\t{'' if i == s else i}"
        if s.startswith(MEDICAL) or s in ("A", "G", "G16"):
            groups["medical"].append(line)
        if not s.startswith(MEDICAL):
            groups.setdefault(s[0], []).append(line)
    for g, lines in groups.items():
        with open(os.path.join(OUT, g + ".js"), "w", encoding="utf-8") as f:
            f.write(f"CPC_DATA[{json.dumps(g)}]=" + json.dumps("\n".join(lines), ensure_ascii=False) + ";\n")
    meta = {"version": version, "classes": len(rows), "built": datetime.date.today().isoformat(),
            "sections": sorted(g for g in groups if g != "medical")}
    with open(os.path.join(OUT, "guide.js"), "w", encoding="utf-8") as f:
        f.write("CPC_META=" + json.dumps(meta) + ";\nCPC_TOPICS=[\n" +
                ",\n".join(json.dumps(t, ensure_ascii=False) for t in topics) + "\n];\n")
    page = os.path.join(HERE, "..", "index.html")   # new address, so browsers do not reuse an old copy
    html = open(page, encoding="utf-8").read()
    with open(page, "w", encoding="utf-8") as f:
        f.write(re.sub(r"(data/(?:guide|medical)\.js\?v=)[\w.]*", lambda m: m.group(1) + version, html))
    print("Built CPC", version, "with", len(rows), "classes")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scheme"); ap.add_argument("--ipc"); ap.add_argument("--version")
    a = ap.parse_args()
    if a.scheme:
        blob, version = open(a.scheme, "rb").read(), a.version or "unknown"
    else:
        page = get(BULK).decode("utf-8", "replace")
        found = sorted(set(re.findall(r"/[\w/.-]*CPCSchemeXML(\d{6})\.zip", page)))
        if not found:
            sys.exit("Data NOT updated: could not find the scheme file on " + BULK)
        v = found[-1]
        version = v[:4] + "." + v[4:]
        path = re.search(r"((?:https?://[^\"']+)?/[\w/.-]*CPCSchemeXML" + v + r"\.zip)", page).group(1)
        blob = get(path if path.startswith("http") else SITE + path)
    ipc_text = open(a.ipc, encoding="utf-8").read() if a.ipc else get(IPC).decode("utf-8", "replace")
    rows, ipc, topics = read_scheme(blob), read_ipc(ipc_text), read_topics()
    check(rows, ipc, topics)
    write(rows, ipc, topics, version)


if __name__ == "__main__":
    main()
