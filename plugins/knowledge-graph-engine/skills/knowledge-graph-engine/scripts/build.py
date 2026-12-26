"""Build a portable Signal Buddio graph from a Drive ZIP or directory. Python 3.10+."""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import re
import sys
import unicodedata
import zipfile
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parent
IMAGE_TYPES = {".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp", ".png": "png"}
MAX_ENTRIES = 5000
MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_TOTAL_BYTES = 128 * 1024 * 1024


def resource_path(path: Path):
    """Allow long resource names inside deeply nested Windows plugin caches."""
    if sys.platform == "win32" and len(str(path)) >= 200:
        absolute = str(path.absolute())
        if not absolute.startswith("\\\\"):
            return Path("\\\\?\\" + absolute)
    return path


def read_files(source: Path, *, text=False):
    """Read matching members in place. Archive paths are never used as disk paths."""
    files = {}
    total = 0

    extensions = {".md", ".json", *IMAGE_TYPES}
    if text:
        extensions.update({".txt", ".html", ".htm", ".markdown"})

    def include(name, size, open_file):
        nonlocal total
        path = PurePosixPath(name.replace("\\", "/"))
        if "__MACOSX" in path.parts or path.suffix.lower() not in extensions:
            return
        if path.is_absolute() or ".." in path.parts or ":" in str(path):
            raise ValueError("Expected a relative path inside the input folder")
        if text and any(part.startswith(".") for part in path.parts):
            return
        if path in files:
            raise ValueError(f"Duplicate file {path}")
        limit = min(MAX_FILE_BYTES, MAX_TOTAL_BYTES - total)
        if len(files) >= MAX_ENTRIES or size > limit:
            raise ValueError("Input exceeds the file count or uncompressed size limit")
        with open_file() as stream:
            content = stream.read(limit + 1)
        if len(content) > limit:
            raise ValueError("Input exceeds the uncompressed size limit")
        files[path] = content
        total += len(content)

    source = resource_path(source)
    if source.is_dir():
        root = source.resolve()
        for file in source.rglob("*"):
            if file.is_file() and not file.is_symlink() and file.resolve().is_relative_to(root):
                include(file.relative_to(source).as_posix(), file.stat().st_size, lambda: file.open("rb"))
    elif text and source.suffix.lower() in extensions:
        include(source.name, source.stat().st_size, lambda: source.open("rb"))
    else:
        with zipfile.ZipFile(source) as archive:
            if len(archive.filelist) > MAX_ENTRIES:
                raise ValueError("Archive exceeds the entry limit")
            for member in archive.infolist():
                if not member.is_dir():
                    include(member.filename, member.file_size, lambda: archive.open(member))
    return files


def normalize(value):
    return unicodedata.normalize("NFKC", value).strip().casefold()


def unit(value):
    if type(value) not in (float, int) or not math.isfinite(value) or not 0 <= value <= 1:
        raise ValueError(f"Expected a weight from 0 to 1, got {value!r}")
    return value


def string(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Expected a non-empty string, got {value!r}")
    return value


def strings(values):
    if not isinstance(values, list):
        raise ValueError("Expected a list of strings")
    return [string(v) for v in values]


def note_fields(note):
    def find(pattern):
        match = re.search(pattern, note, re.M)
        return match[1].strip() if match else ""
    return dict(
        summary=find(r"^## 一句總結\s*\n([^\n]+)"),
        platform=find(r"^- 平台[：:][ \t]*(.+)"),
        sourceUrl=find(r"^- 原(?:帖|文|片|連結)[：:][ \t]*(https?://\S+)"),
        note=note,
    )


def attachments(files, folder, media):
    contents = sorted(p for p in files if p.parent == folder or p.parent == folder / "images")
    notes = [p for p in contents if p.suffix.lower() == ".md"]
    if len(notes) > 1:
        raise ValueError(f"Multiple notes in {folder}")
    note = files[notes[0]].decode("utf-8-sig").replace("\r\n", "\n") if notes else ""
    images = []
    for path in contents:
        kind = IMAGE_TYPES.get(path.suffix.lower())
        if not kind:
            continue
        key = str(path)
        caption = re.search(re.escape(path.name) + r"\s*[—–-]\s*([^\n]+)", note)
        images.append(dict(path=key, caption=caption[1].strip() if caption else path.name))
        media[key] = f"data:image/{kind};base64," + base64.b64encode(files[path]).decode("ascii")
    return dict(**note_fields(note), images=images, noteFile=str(notes[0]) if notes else None)


class Graph:
    def __init__(self):
        self.nodes = {}
        self.edges = []

    def add(self, key, kind, label, **fields):
        if key in self.nodes:
            raise ValueError(f"Duplicate node {key}")
        self.nodes[key] = dict(id=string(key), kind=kind, label=string(label), **fields)
        return self.nodes[key]

    def link(self, source, target, kind, weight, **fields):
        if source not in self.nodes or target not in self.nodes:
            raise ValueError(f"Dangling edge {source} -> {target}")
        self.edges.append(dict(source=source, target=target, kind=kind, weight=unit(weight), **fields))

    def ingest(self, data, filename, metadata):
        sid = string(data["signalId"])
        if data["schemaVersion"] != "1.0":
            raise ValueError(f"Unsupported schema {data['schemaVersion']}")
        self.add(sid, "signal", data["title"], file=str(filename), **metadata,
                 schemaVersion=data["schemaVersion"], weightingVersion=data["weightingVersion"],
                 unverifiedInformation=strings(data["unverifiedInformation"]))
        categories = {}
        for i, cat in enumerate([data["primaryCategory"], *data["secondaryCategories"]]):
            name = string(cat["categoryId"])
            if name in categories:
                raise ValueError(f"Duplicate category {name}")
            key = categories[name] = "category:" + name
            if key not in self.nodes:
                self.add(key, "category", name)
            elif self.nodes[key]["kind"] != "category":
                raise ValueError(f"ID collision {key}")
            self.link(sid, key, "belongs_to", cat["weight"], primary=i == 0)

        # Resolve names within the authoring signal only. Never merge two IDs on spelling.
        names = defaultdict(set)
        local = set()
        if not data["keywords"]:
            raise ValueError("No keywords")
        for kw in data["keywords"]:
            cid, label = string(kw["conceptId"]), string(kw["keyword"])
            if cid in local:
                raise ValueError(f"Duplicate concept {cid} in {sid}")
            local.add(cid)
            if cid not in self.nodes:
                self.add(cid, "concept", label, aliases=[], types=[])
            node = self.nodes[cid]
            if node["kind"] != "concept":
                raise ValueError(f"ID collision {cid}")
            aliases, types = strings(kw["aliases"]), strings(kw["types"])
            for name in [label, *aliases]:
                names[normalize(name)].add(cid)
                if name != node["label"] and name not in node["aliases"]:
                    node["aliases"].append(name)
            node["types"] = sorted(set(node["types"]) | set(types))
            confidence = kw["sourceConfidence"]
            self.link(sid, cid, "contains", kw["signalWeight"], keyword=label,
                      aliases=aliases, types=types, evidence=strings(kw["evidence"]),
                      reasoningSummary=kw["reasoningSummary"],
                      sourceConfidence=None if confidence is None else unit(confidence),
                      globalDistinctiveness=unit(kw["globalDistinctiveness"]),
                      distinctivenessMethod=kw["distinctivenessMethod"])
            for category, weight in kw["categoryAffinity"].items():
                # Context matters. Even the same concept can have different estimates.
                self.link(cid, categories[category], "relevant_to", weight, signalId=sid)

        for i, session in enumerate(data["potentialSessions"], 1):
            key = f"session:{sid}:{i}"
            self.add(key, "session", session["sessionName"])
            self.link(sid, key, "suggests", session["estimatedAffinity"])
            matched = set()
            for ref in strings(session["matchingConcepts"]):
                ids = {ref} if ref in local else names[normalize(ref)]
                if len(ids) != 1:
                    raise ValueError(f"Unknown or ambiguous session concept {ref!r}")
                cid, = ids
                if cid not in matched:
                    self.link(key, cid, "interested_in", 1, reference=ref)
                    matched.add(cid)
            if not matched:
                raise ValueError(f"Session {key} has no matching concepts")

    def export(self):
        nodes = list(self.nodes.values())
        frequencies = Counter(e["target"] for e in self.edges if e["kind"] == "contains")
        stats = dict(nodes=dict(Counter(n["kind"] for n in nodes)),
                     edges=dict(Counter(e["kind"] for e in self.edges)),
                     sharedConcepts=sum(n > 1 for n in frequencies.values()),
                     images=sum(len(n.get("images", [])) for n in nodes))
        return dict(graphVersion="1.0", stats=stats, nodes=nodes, edges=self.edges)


def build(source):
    files = read_files(source)
    graph, media = Graph(), {}
    records = sorted(p for p in files if re.fullmatch(r"signal-.+\.json", p.name, re.I))
    if not records:
        raise ValueError(f"No signal-*.json files in {source}")
    for path in records:
        try:
            graph.ingest(json.loads(files[path]), path, attachments(files, path.parent, media))
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            raise ValueError(f"{path} — {exc}") from exc
    return graph.export(), media


def render(graph, media):
    def inline(value):
        return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).replace("<", "\\u003c")
    web = resource_path(ROOT / "web")
    page = (web / "index.html").read_text(encoding="utf-8")
    scripts = []
    for file in ["style.css", "engine.js", "layout.js", "app.js"]:
        content = (web / file).read_text(encoding="utf-8")
        if file.endswith(".js"):
            digest = base64.b64encode(hashlib.sha256(content.encode("utf-8")).digest()).decode("ascii")
            scripts.append(f"'sha256-{digest}'")
        page = page.replace("/* " + file + " */", content)
    page = page.replace("SCRIPT_HASHES", " ".join(scripts))
    return page.replace("/* dataset */", inline({"graph": graph, "media": media}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, nargs="?", help="ZIP or unpacked directory")
    parser.add_argument("--out", type=Path, default=ROOT)
    args = parser.parse_args()
    if args.source is None:
        archives = list(ROOT.glob("*.zip"))
        if len(archives) != 1:
            parser.error("Specify the input ZIP or folder")
        args.source, = archives
    try:
        graph, media = build(args.source)
        html = render(graph, media)
        args.out.mkdir(parents=True, exist_ok=True)
        (args.out / "graph.json").write_text(json.dumps(graph, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        (args.out / "graph.html").write_text(html, encoding="utf-8")
    except (ValueError, OSError, zipfile.BadZipFile) as exc:
        sys.exit(f"Build failed — {exc}")
    print(json.dumps(graph["stats"], indent=2))
    print(args.out.resolve() / "graph.html")


if __name__ == "__main__":
    main()
