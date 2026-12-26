"""Build an offline graph from local records, text files or a ZIP. Python 3.10+."""
from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
import uuid
from collections import defaultdict
from pathlib import Path

from build import Graph, IMAGE_TYPES, attachments, normalize, read_files, render
from extract import digest, local_extract, read_text, to_record

TEXT = {".md", ".markdown", ".txt", ".html", ".htm"}
INVALID = (KeyError, TypeError, ValueError, AttributeError, OverflowError, RecursionError)
STATE = ".kge-state.json"


def encode(value):
    return json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"


def write(out, name, data):
    # Write new files before replacing old outputs, including hard-linked targets.
    with tempfile.NamedTemporaryFile(dir=out, delete=False, mode="w", encoding="utf-8") as stream:
        stream.write(data)
    Path(stream.name).replace(out / name)


def load(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def pair_files(records, texts, issues):
    """Explicit sibling filenames take precedence over a unique one-to-one pairing."""
    paired = {}
    free = set(texts)
    by_folder = defaultdict(list)
    for path in records:
        by_folder[path.parent].append(path)
    for folder, siblings in by_folder.items():
        notes = sorted(p for p in free if p.parent == folder)
        matches = defaultdict(list)
        unnamed = []
        for note in notes:
            named = [p for p in siblings if re.search(r"(?<![\w.-])" + re.escape(p.name) +
                                                      r"(?![\w-])", texts[note], re.I)]
            if not named:
                unnamed.append(note)
                continue
            free.remove(note)
            if len(named) == 1:
                matches[named[0]].append(note)
            else:
                issues.append(dict(file=str(note), reason="References multiple records"))
        for record, group in matches.items():
            if len(group) == 1:
                paired[record] = group[0]
            else:
                issues.extend(dict(file=str(p), reason="Several notes reference one record") for p in group)
        remaining = [p for p in siblings if p not in matches]
        if remaining and unnamed:
            free.difference_update(unnamed)
            if len(remaining) == len(unnamed) == 1 and len(notes) == 1:
                paired[remaining[0]] = unnamed[0]
            else:
                issues.extend(dict(file=str(p), reason="Ambiguous pairing. Name the record or move the note.")
                              for p in unnamed)
    return paired, sorted(free)


def review(record, note, files, old):
    fingerprints = dict(record=digest(files[record]), note=digest(files[note]), path=str(note))
    warnings = []
    if not old:
        warnings.append("No earlier comparison. Source freshness is unknown.")
    elif fingerprints["record"] == old["record"]:
        warnings.extend(old["warnings"])
        if fingerprints["note"] != old["note"] or fingerprints["path"] != old["path"]:
            warnings.append("Paired note changed. Kept the existing JSON for review.")
    return fingerprints, warnings


def discrepancies(data, text):
    fields = {"title": data["title"], "signalid": data["signalId"]}
    weights = {}
    for kw in data["keywords"]:
        for key in [kw["keyword"], kw["conceptId"]]:
            weights[normalize(key)] = kw["signalWeight"]
    for line in text.splitlines():
        entry = re.fullmatch(r"\s*(?:[-*]\s+)?(.+?)\s*[:：=]\s*(.+?)\s*", line)
        if not entry:
            continue
        key, value = normalize(entry[1].strip("*")), entry[2].strip("*")
        if key in fields and normalize(value) != normalize(fields[key]):
            yield f"Conflict in {entry[1]}. Kept the JSON value."
        key = key.removesuffix(" weight").removeprefix("weight ")
        if key in weights and re.fullmatch(r"(?:\d+\.?\d*|\.\d+)", value):
            if float(value) != weights[key]:
                yield f"Conflict for {key}. Kept JSON weight {weights[key]} instead of {value}."


def ingest(graph, data, path, metadata):
    # Validate in isolation before changing the shared graph. A bad record must leave no partial edges.
    single = Graph()
    single.ingest(data, path, metadata)
    encode(single.export()).encode()
    for key in single.nodes.keys() & graph.nodes.keys():
        kind = single.nodes[key]["kind"]
        if kind not in ("category", "concept") or graph.nodes[key]["kind"] != kind:
            raise ValueError(f"Duplicate or conflicting ID {key}")
    graph.ingest(data, path, metadata)


def build_run(source, out, answers=None, model=None):
    source, out = source.resolve(strict=True), out.resolve()
    if source.is_relative_to(out) or out.is_relative_to(source):
        raise ValueError("Use separate input and output locations")
    if out.is_relative_to(Path(__file__).resolve().parents[1]):
        raise ValueError("Store output outside the installed skill")
    previous = {}
    if (out / STATE).exists():
        previous = load(out / STATE)
        if previous.get("source") != digest(str(source).encode()) or previous.get("model") != model:
            raise ValueError("Use a separate output directory for a different input or extraction mode")
    elif out.exists() and any(out.iterdir()):
        raise ValueError("Choose an empty output directory or a previous skill run")
    out.mkdir(parents=True, exist_ok=True)
    write(out, ".gitignore", "*\n")
    run_id = uuid.uuid4().hex
    state = dict(source=digest(str(source).encode()), model=model, pairs={}, extractions={})
    files = read_files(source, text=True)
    records, texts, images, issues = [], {}, {}, []
    for path in sorted(files):
        ext = path.suffix.lower()
        if ext == ".json":
            records.append(path)
        elif ext in TEXT:
            try:
                texts[path] = read_text(path, files[path])
            except INVALID as exc:
                issues.append(dict(file=str(path), reason=str(exc)))
        elif ext in IMAGE_TYPES:
            images[path] = files[path]

    paired, free = pair_files(records, texts, issues)
    graph, media, reviews = Graph(), {}, {}
    for path in records:
        try:
            record = json.loads(files[path])
            note = paired.get(path)
            warnings, attached = [], {}
            same_folder = {p: b for p, b in images.items() if p.parent in (path.parent, path.parent / "images")}
            if note:
                # Only expose images and this record's paired text to the original attachment reader.
                same_folder[note.with_suffix(".md")] = texts[note].encode()
                old = previous.get("pairs", {}).get(str(path))
                stamps, warnings = review(path, note, files, old)
                warnings.extend(discrepancies(record, texts[note]))
                warnings = list(dict.fromkeys(warnings))
            metadata = attachments(same_folder, path.parent, attached)
            if note:
                metadata["noteFile"] = str(note)
            ingest(graph, record, path, dict(**metadata, warnings=warnings))
            media.update(attached)
            if note:
                state["pairs"][str(path)] = dict(**stamps, warnings=warnings)
            if warnings:
                reviews[record["signalId"]] = warnings
        except INVALID as exc:
            issues.append(dict(file=str(path), reason=str(exc)))

    pending = {}
    supplied = load(answers) if answers else {}
    if not isinstance(supplied, dict) or (model and answers):
        raise ValueError("Use a host answer object or a local model")
    for path in free:
        text = texts[path]
        key = digest(str(path).encode() + b"\0" + files[path])
        answer = previous.get("extractions", {}).get(key)
        if answer is None and model:
            answer = local_extract(model, text)
        if answer is None:
            answer = supplied.get(key)
        if answer is None:
            pending[key] = dict(file=str(path), text=text)
            continue
        try:
            record = to_record(path, text, answer)
            metadata = attachments({}, path.parent, {})
            metadata.update(note=text, noteFile=str(path), platform="Estimated from text")
            ingest(graph, record, path, metadata)
            state["extractions"][key] = answer
        except INVALID as exc:
            if model:
                raise ValueError("Local extraction failed validation") from exc
            pending[key] = dict(file=str(path), text=text, validationError=str(exc))

    if set(supplied) - set(state["extractions"]) - set(pending):
        raise ValueError("Stale or unexpected answer keys. Rerun without --answers to refresh requests.")
    built = graph.export()
    signals = built["stats"]["nodes"].get("signal", 0)
    status = "needs_extraction" if pending else "built" if signals else "no_valid_records"
    summary = dict(runId=run_id, status=status, signals=signals, pending=len(pending),
                   skipped=len(issues), reviews=len(reviews))
    report = dict(**summary, issues=issues, warnings=reviews)
    if not model:
        write(out, "requests.json", encode(pending))
    if status == "built":
        built["private"] = bool(model)
        html = render(built, media)
        write(out, "graph.json", encode(built))
        write(out, "graph.html", html)
    else:
        # Preserve earlier comparisons across incomplete or rejected builds.
        state["pairs"] = previous.get("pairs", {}) | state["pairs"]
        state["extractions"] = previous.get("extractions", {}) | state["extractions"]
    write(out, STATE, encode(state))
    write(out, "run-report.json", encode(report))
    return summary if model else report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--answers", type=Path, help="Host extraction answers keyed by request hash")
    mode.add_argument("--local", metavar="MODEL", help="Keep contents local with an installed Ollama model")
    args = parser.parse_args()
    if args.local is not None and not args.local.strip():
        parser.error("Specify an installed local model")
    try:
        result = build_run(args.source, args.out, args.answers, args.local)
    except Exception as exc:
        if args.local:
            sys.exit("Private build stopped. Check input, separate output folder, local Ollama model and evidence. "
                     "Retry locally. No hosted fallback.")
        sys.exit(f"Build failed: {exc}")
    print(json.dumps(result))
    if result["status"] == "no_valid_records":
        sys.exit(1)


if __name__ == "__main__":
    main()
