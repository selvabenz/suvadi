#!/usr/bin/env python3
"""Study helps in the language of the Bible being read.

The shared helps under public/data/tn, tw and ta are unfoldingWord's English
ones. This adds translations of them, built from Door43 gateway-language
repositories, beside the English:

    python tools/build_helps_lang.py --src "D:/Claude Lab/uW/lang" --zips "D:/Claude Lab/uW/_zips"

--src holds one unpacked folder per repository (hi_tw, hi_tn, hi_ta, ta_tw, ...).
Run after build_data.py: the English tw/ and ta/ indexes must already exist,
because the translated ones are laid over them, and so must the Bible text of
any language whose notes come by passage (see below). Standard library only.

Notes come in three shapes:
  the current one (hi)     tn_<CODE>.tsv with a Reference column
  the 2020 one (ml)        <lang>_tn_<nn>-<CODE>.tsv with Book, Chapter, Verse columns
  the 2017 one (ta, pa)    <CODE>/<ch>/<v>.md, one file per passage of two or three
                           verses, each note under a heading that quotes the text
A 2017 note names its passage, not its verse. It is put on one verse when its
quoted words are plainly in that verse of the Bible the reader has, and
otherwise on every verse of the passage, marked with the passage ("range").

Outputs under public/data/helps/:
  index.json                 {lang: {tw: n, ta: n, tn: [CODE, ...], sources: {...}}}
  <lang>/tw/<slug>.json      the English article with title, body and see[] translated
  <lang>/tw/index.json       {slug: [title, cat, [strongs], 1?]}   (1 = translated article exists)
  <lang>/ta/<id>.json        {id, title, subtitle, body}
  <lang>/ta/index.json       {id: [title, subtitle, 1?]}
  <lang>/tn/<CODE>/<ch>.json {"<v>": [{id, ta, q, occ, note, ref?, range?}]}
  <lang>/tn/<CODE>/intro.json

Every slug and id is the English one, so the Translation Words links (twl/)
and the notes' links work for any language. Whatever a language lacks, the
reader takes from the English files. Translated notes carry no highlight
spans: those belong to the ULT text, which is English.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import uw_study  # noqa: E402
from build_data import CANON, dump  # noqa: E402

# What each language has that is worth building from, and where it came from.
SOURCES: dict[str, dict[str, dict[str, str]]] = {
    "hi": {
        "tw": {"repo": "translationCore-Create-BCS/hi_tw", "ref": "master", "commit": "5fa7b590a2e5f99ac6a84de96ee081e751e70b95"},
        "ta": {"repo": "translationCore-Create-BCS/hi_ta", "ref": "master", "commit": "63a00a283591a7f0e7b2bad52755331207f3d645"},
        "tn": {"repo": "translationCore-Create-BCS/hi_tn", "ref": "master", "commit": "2ea9c8e4aa870f9adf1f4f836a9ff9f99e9d6124"},
    },
    # The notes of these three are the editions Door43 published in 2017-2020, New
    # Testament only. Replace a language's "tn" when newer notes for it are ready.
    "ta": {
        "tw": {"repo": "Door43-Catalog/ta_tw", "ref": "v8.1"},
        "tn": {"repo": "Door43-Catalog/ta_tn", "ref": "v2.1", "bible": "ta-irv"},
    },
    "ml": {
        "tw": {"repo": "Door43-Catalog/ml_tw", "ref": "v8.2"},
        "tn": {"repo": "Door43-Catalog/ml_tn", "ref": "v14.2"},
    },
    "pa": {
        "tw": {"repo": "Door43-Catalog/pa_tw", "ref": "v8.1"},
        "tn": {"repo": "Door43-Catalog/pa_tn", "ref": "v2.1", "bible": "pa-irv"},
    },
}

log = uw_study.log
_TW_REL = re.compile(r"\(\.\./(?:kt|names|other)/([a-z0-9_-]+)\.md\)")
_STRONG = re.compile(r"\b[GH]\d{1,5}[a-zA-Z]?\b")


def folder(src: Path, repo: str) -> Path:
    return src / repo.split("/", 1)[1]


def parse_tw_local(md: str) -> tuple[str, str, list[str]]:
    """Title, body and see-also slugs of a translated article.

    The headings are in the article's own language, so the sections the reader
    does not show are known by what they hold: the list of Bible references
    (links to notes), the Strong's numbers, and the Open Bible Stories examples.
    """
    title = ""
    sections: list[tuple[str, list[str]]] = []
    for line in md.replace("\r", "").replace("\ufeff", "").split("\n"):
        if re.match(r"^\s*#\s", line) and not title:
            title = line.strip()[1:].strip(" #")
            continue
        h = re.match(r"^\s*##\s+(.*?)[\s:#]*$", line)
        if h:
            sections.append((h.group(1).strip(), []))
            continue
        if sections:
            sections[-1][1].append(line)
        elif line.strip():
            sections.append(("", [line]))
    parts: list[str] = []
    see: list[str] = []
    for head, lines in sections:
        text = "\n".join(lines).strip()
        if "/tn/help/" in text or "/obs/" in text or "obs-tn" in text:
            continue
        if re.search(r"Strong'?s?\s*:", text) or ("Strong" in text and _STRONG.search(text)):
            continue
        # the closing "(See also: ...)" paragraph, in any language: a bracketed run of article links
        paras = re.split(r"\n\s*\n", text)
        if paras and paras[-1].lstrip().startswith("(") and len(_TW_REL.findall(paras[-1])) >= 1 and paras[-1].rstrip().endswith(")"):
            see += _TW_REL.findall(paras.pop())
            text = "\n\n".join(paras).strip()
        if text:
            parts.append((f"## {head}\n\n" if head else "") + text)
    return title, uw_study.rewrite_links("\n\n".join(parts)), list(dict.fromkeys(see))


def known_links(md: str, slugs: set[str], ids: set[str]) -> str:
    """Keep links only to articles the reader can open; the rest become plain text."""
    md = re.sub(r"\[([^\]]+)\]\(tw:([a-z0-9_-]+)\)", lambda m: m.group(0) if m.group(2) in slugs else m.group(1), md)
    return re.sub(r"\[([^\]]+)\]\(ta:([a-z0-9_-]+)\)", lambda m: m.group(0) if m.group(2) in ids else m.group(1), md)


def build_tw(tw_dir: Path, out: Path, lang: str, en_index: dict, ta_ids: set[str]) -> int:
    en_dir = out / "tw"
    index: dict = {}
    done = 0
    files = {f.stem: f for cat in ("kt", "names", "other") for f in (tw_dir / "bible" / cat).glob("*.md")}
    slugs = set(en_index)
    for slug, (en_title, cat, strongs) in en_index.items():
        f = files.get(slug)
        title, body, see = parse_tw_local(f.read_text(encoding="utf-8")) if f else ("", "", [])
        if not title or not body:
            index[slug] = [en_title, cat, strongs]
            continue
        art = json.loads((en_dir / f"{slug}.json").read_text(encoding="utf-8"))
        art["title"] = unicodedata.normalize("NFC", title)
        art["body"] = unicodedata.normalize("NFC", known_links(body, slugs, ta_ids))
        see = [s for s in see if s in slugs]
        if see:
            art["see"] = see
        dump(out / "helps" / lang / "tw" / f"{slug}.json", art)
        index[slug] = [art["title"], cat, strongs, 1]
        done += 1
    dump(out / "helps" / lang / "tw" / "index.json", index)
    log(f"  {lang} translation words: {done} of {len(en_index)} articles translated")
    return done


def ta_ids_in(tn_dir: Path | None) -> set[str]:
    return uw_study.ta_ids_in_notes(tn_dir) if tn_dir else set()


def build_ta(ta_dir: Path, out: Path, lang: str, en_index: dict, extra: set[str], slugs: set[str]) -> dict:
    index: dict = {}
    ids = set(en_index) | extra
    local: dict[str, tuple[str, str, Path]] = {}
    for art in sorted(ids):
        title, sub, d = uw_study.ta_title(ta_dir, art)
        if d is not None and title and (d / "01.md").exists():
            local[art] = (title, sub, d)
    known = set(en_index) | set(local)
    for art in sorted(ids):
        if art not in local:
            if art in en_index:
                index[art] = en_index[art][:2]
            continue
        title, sub, d = local[art]
        md = re.sub(r"\]\s+\((?=\.\./|rc://)", "](", (d / "01.md").read_text(encoding="utf-8"))  # "[text] (link)" in a few articles
        body = known_links(uw_study.rewrite_links(md), slugs, known)
        nfc = lambda s: unicodedata.normalize("NFC", s)
        dump(out / "helps" / lang / "ta" / f"{art}.json", {"id": art, "title": nfc(title), "subtitle": nfc(sub), "body": nfc(body)})
        index[art] = [nfc(title), nfc(sub), 1]
    dump(out / "helps" / lang / "ta" / "index.json", index)
    log(f"  {lang} translation academy: {len(local)} of {len(ids)} articles translated")
    return index


def tn_files(tn_dir: Path) -> dict[str, Path]:
    """The notes file of each book: tn_TIT.tsv, or the older ml_tn_57-TIT.tsv."""
    files = uw_study.book_files(tn_dir, "tn")
    for f in tn_dir.glob("*_tn_*-*.tsv"):
        code = f.stem.rsplit("-", 1)[1].upper()
        if code in uw_study.CANON_SET:
            files.setdefault(code, f)
    return files


def old_note(md: str) -> str:
    """A 2020 note without what its translation tool broke: spaced-out links and doubled quote marks."""
    md = re.sub(r"\[([^\]]+)\]\s+\(\s*\.{1,2}\s*/[^)]*\)", r"\1", md)   # "[John 3:16] (../ 03 / 16.md)"
    md = re.sub(r"\[([^\]]+)\]\s*\(\s*rc\s*:\s*//[^)]*\s[^)]*\)", r"\1", md)
    md = re.sub(r"\[([^\]]+)\]\s*\(\s*\.\.[^)]*\.md\s*\)", r"\1", md)
    md = re.sub(r"\s*\(\s*\.\.[^)]*\.md\s*\)", "", md)                    # a bare "( ../15/03.md)"
    md = re.sub(r"\s*\([^()]{0,20}rc\s*:\s*//\s[^)]*\)", "", md)             # "(See: rc: // en / ta / ...)"
    return md.replace('""', '"')


def tn_rows(f: Path) -> list[dict]:
    """Rows in the current column names, whichever shape the file has."""
    rows = uw_study.read_tsv(f)
    if rows and "OccurrenceNote" in rows[0]:
        rows = [
            {
                "Reference": f"{r.get('Chapter', '')}:{r.get('Verse', '')}",
                "ID": r.get("ID", ""),
                "SupportReference": r.get("SupportReference", ""),
                "Quote": r.get("OrigQuote", ""),
                "Occurrence": r.get("Occurrence", ""),
                "Note": old_note(r.get("OccurrenceNote", "")),
            }
            for r in rows
        ]
    return rows


def _letters(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFC", s) if unicodedata.category(c)[0] in "LMN")


def _grams(s: str) -> set[str]:
    s = _letters(s)
    return {s[i : i + 3] for i in range(max(1, len(s) - 2))} if s else set()


# A quote is "plainly in" a verse when most of it is there and much less of it is in any other.
PLACE_SCORE = 0.7
PLACE_MARGIN = 0.2


def place(quote: str, verses: dict[int, str]) -> list[int]:
    """The verses of its passage a 2017 note belongs on: one if the quote is plainly there, else all."""
    nums = sorted(verses)
    q = _grams(quote)
    if len(nums) < 2 or not q:
        return nums
    scored = sorted(((len(q & _grams(verses[v])) / len(q), v) for v in nums), reverse=True)
    if scored[0][0] >= PLACE_SCORE and scored[0][0] - scored[1][0] >= PLACE_MARGIN:
        return [scored[0][1]]
    return nums


def parse_passage(md: str) -> list[tuple[str, str]]:
    """(quoted words, note) pairs of a 2017 passage file: each note sits under a "# quote" heading."""
    out: list[tuple[str, list[str]]] = []
    for line in md.replace("\r", "").replace("\ufeff", "").split("\n"):
        h = re.match(r"^\s*#+\s*(.*?)[\s#]*$", line)
        if h and line.lstrip().startswith("#"):
            out.append((h.group(1).strip(), []))
        elif out:
            out[-1][1].append(line.strip())
    nfc = lambda t: unicodedata.normalize("NFC", t)
    notes = [(nfc(q), nfc(re.sub(r"\n{3,}", "\n\n", "\n".join(body)).strip())) for q, body in out]
    return [(q, b) for q, b in notes if q or b]


def build_tn_passages(tn_dir: Path, out: Path, lang: str, bible: str) -> list[str]:
    """2017 notes (ta, pa): one Markdown file per passage, placed against the reader's Bible text."""
    books: list[str] = []
    notes = placed = 0
    for code in CANON:
        if not (tn_dir / code).is_dir():
            continue
        text = json.loads((out / bible / "books" / f"{code}.json").read_text(encoding="utf-8"))
        wrote = False
        for chapter in text["chapters"]:
            ch = chapter["n"]
            folder_ = tn_dir / code / f"{ch:02d}"
            if not folder_.is_dir():
                folder_ = tn_dir / code / f"{ch:03d}"
            files = {int(f.stem): f for f in folder_.glob("*.md") if f.stem.isdigit()} if folder_.is_dir() else {}
            if not files:
                continue
            verse_text = {v["n"]: v["text"] for v in chapter["verses"]}
            last = max(verse_text)
            starts = sorted(files)
            verses: dict[str, list] = {}
            for i, start in enumerate(starts):
                end = starts[i + 1] - 1 if i + 1 < len(starts) else max(last, start)
                passage = {v: verse_text[v] for v in range(start, end + 1) if v in verse_text} or {start: ""}
                first, final = min(passage), max(passage)
                for k, (quote, body) in enumerate(parse_passage(files[start].read_text(encoding="utf-8"))):
                    on = place(quote, passage)
                    item = {"id": f"{start}.{k + 1}", "ta": "", "q": "", "occ": 0, "note": f"**{quote}**\n\n{body}".strip() if quote else body}
                    if len(on) > 1:
                        item["range"] = f"{first}-{final}"
                    elif first != final:
                        placed += 1
                    for v in on:
                        verses.setdefault(str(v), []).append(item)
                    notes += 1
            if verses:
                dump(out / "helps" / lang / "tn" / code / f"{ch}.json", dict(sorted(verses.items(), key=lambda kv: int(kv[0]))))
                wrote = True
        if wrote:
            books.append(code)
    log(f"  {lang} translation notes: {notes} notes in {len(books)} books, by passage ({placed} placed on one verse of several)")
    return books


def build_tn(tn_dir: Path, out: Path, lang: str, ta_index: dict, slugs: set[str]) -> list[str]:
    ta_titles = {k: v[0] for k, v in ta_index.items()}
    ta_ids = set(ta_index)
    books: list[str] = []
    notes = 0
    for code, f in sorted(tn_files(tn_dir).items(), key=lambda kv: CANON.index(kv[0])):
        chapters: dict[str, dict[str, list]] = {}
        intros: dict[str, str] = {}
        for row in tn_rows(f):
            ref = uw_study.parse_uw_ref(row.get("Reference", "") or "")
            if not ref:
                continue
            ch, v, raw = ref
            note = unicodedata.normalize("NFC", known_links(uw_study.rewrite_links(row.get("Note", "") or "", ta_titles), slugs, ta_ids))
            if not note:
                continue
            if v == "intro":
                intros[ch] = note
                continue
            if ch == "front":
                continue
            support = re.search(r"/([a-z0-9_-]+)\s*$", row.get("SupportReference", "") or "")
            item = {
                "id": row.get("ID", "") or "",
                "ta": support.group(1) if support and support.group(1) in ta_ids else "",
                "q": unicodedata.normalize("NFC", row.get("Quote", "") or ""),
                "occ": uw_study._int(row.get("Occurrence", "") or ""),
                "note": note,
            }
            if raw:
                item["ref"] = raw
            chapters.setdefault(ch, {}).setdefault(v, []).append(item)
            notes += 1
        for ch, verses in chapters.items():
            dump(out / "helps" / lang / "tn" / code / f"{ch}.json", verses)
        if intros:
            dump(out / "helps" / lang / "tn" / code / "intro.json", intros)
        if chapters:
            books.append(code)
    log(f"  {lang} translation notes: {notes} notes in {len(books)} books")
    return books


def zip_sha(zips: Path | None, repo: str, ref: str) -> str:
    if not zips:
        return ""
    f = zips / f"{repo.replace('/', '__')}__{ref}.zip"
    return hashlib.sha256(f.read_bytes()).hexdigest() if f.exists() else ""


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", type=Path, required=True, help="folder of unpacked repositories (hi_tw, ta_tw, ...)")
    ap.add_argument("--zips", type=Path, default=None, help="folder of the downloaded zips, for their SHA-256")
    ap.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "public" / "data")
    args = ap.parse_args(argv)
    out: Path = args.out
    uw_study.CANON_SET = set(CANON)

    en_tw = json.loads((out / "tw" / "index.json").read_text(encoding="utf-8"))
    en_ta = json.loads((out / "ta" / "index.json").read_text(encoding="utf-8"))
    slugs = set(en_tw)
    shutil.rmtree(out / "helps", ignore_errors=True)

    summary: dict = {}
    for lang, parts in SOURCES.items():
        log(f"{lang}:")
        entry: dict = {"sources": {}}
        for kind, s in parts.items():
            if not folder(args.src, s["repo"]).is_dir():
                raise SystemExit(f"missing source folder {folder(args.src, s['repo'])}")
            entry["sources"][kind] = {**s, "zipSha256": zip_sha(args.zips, s["repo"], s["ref"])}
        tn_dir = folder(args.src, parts["tn"]["repo"]) if "tn" in parts else None
        ta_index: dict = en_ta
        if "ta" in parts:
            ta_index = build_ta(folder(args.src, parts["ta"]["repo"]), out, lang, en_ta, ta_ids_in(tn_dir), slugs)
            entry["ta"] = sum(1 for v in ta_index.values() if len(v) > 2)
        if "tw" in parts:
            entry["tw"] = build_tw(folder(args.src, parts["tw"]["repo"]), out, lang, en_tw, set(ta_index))
        if tn_dir and "bible" in parts["tn"]:
            entry["tn"] = build_tn_passages(tn_dir, out, lang, parts["tn"]["bible"])
        elif tn_dir:
            entry["tn"] = build_tn(tn_dir, out, lang, ta_index, slugs)
        summary[lang] = entry
    dump(out / "helps" / "index.json", summary)
    return 0


if __name__ == "__main__":
    sys.exit(main())
