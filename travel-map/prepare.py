"""Adapt selected local Signal Buddio records for the engine without editing the originals."""
import argparse
import hashlib
import json
import sys
from copy import deepcopy
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build import Graph, normalize


def normalise(record):
    categories = [record["primaryCategory"], *record["secondaryCategories"]]
    ids = {cat["categoryId"] for cat in categories}
    for term in record["keywords"]:
        affinities = term["categoryAffinity"]
        for name in set(affinities) - ids:
            matches = [c["categoryId"] for c in categories if c.get("label") == name]
            if len(matches) != 1 or matches[0] in affinities:
                raise ValueError(f"Cannot resolve category {name!r}")
            affinities[matches[0]] = affinities.pop(name)

    # Legacy sessions with just a title cannot be ranked. Keep their titles in the overview.
    sessions = []
    for session in record["potentialSessions"]:
        if "sessionName" not in session and "session" in session:
            continue
        refs = []
        for ref in session["matchingConcepts"]:
            matches = [term for term in record["keywords"]
                       if normalize(ref) in {normalize(s) for s in [term["keyword"], *term["aliases"]]}]
            exact = [term["conceptId"] for term in matches if term["keyword"] == ref]
            refs.append(exact[0] if len(matches) > 1 and len(exact) == 1 else ref)
        session["matchingConcepts"] = refs
        sessions.append(session)
    record["potentialSessions"] = sessions
    Graph().ingest(record, "", {})


def prepare(root):
    overview = json.loads((root / "overview.json").read_bytes())
    drive = root / "drive"
    merged = {}
    if (drive / "merged.json").exists():
        checks = json.loads((root / "checks.json").read_bytes())
        for record in json.loads((drive / "merged.json").read_bytes())["items"]:
            number = record["signalId"].removeprefix("signal-")
            data = json.dumps(record, ensure_ascii=False, indent=2).encode()
            # Drive's file checksum includes any final newline.
            if not any(hashlib.md5(data + end, usedforsecurity=False).hexdigest() == checks[number]
                       for end in (b"", b"\n")):
                raise ValueError(f"Source checksum differs for {number}")
            merged[number] = record

    prepared = {}
    for item in overview["rows"]:
        if not item.get("group"):
            continue
        number = f'{int(item["num"]):03d}'
        source = merged.get(number) or json.loads((drive / f"{number}.json").read_bytes())
        if source["signalId"] != item["id"] or number in prepared:
            raise ValueError(f"Mismatched or duplicate signal {number}")
        record = deepcopy(source)
        normalise(record)
        prepared[number] = (record, (drive / f"{number}.md").read_bytes())

    target = root / "input"
    target.mkdir()
    for number, (record, note) in prepared.items():
        folder = target / number
        folder.mkdir()
        (folder / f"signal-{number}.json").write_text(
            json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        (folder / "note.md").write_bytes(note)
    print(f"Prepared {len(prepared)} signals in {target}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Local folder containing overview.json and drive/")
    prepare(parser.parse_args().root)
