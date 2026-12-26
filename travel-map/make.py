"""Render an offline Japan travel map alongside an existing Knowledge Graph Engine export."""
import argparse
import base64
import csv
import hashlib
import json
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent


def fold(value):
    return unicodedata.normalize("NFKC", value).casefold().strip()


def web_url(value):
    url = urlsplit(value)
    return value if url.scheme in ("https", "http") and url.hostname else ""


def drive_link(row):
    folder = row.get("drive")
    if not folder:
        return ""
    if not re.fullmatch(r"[\w-]+", folder):
        raise ValueError("Expected a Drive folder ID")
    return "https://drive.google.com/drive/folders/" + folder


def map_rows(graph, overview):
    signals = {n["id"]: n for n in graph["nodes"] if n["kind"] == "signal"}
    edges = defaultdict(list)
    for edge in graph["edges"]:
        if edge["kind"] == "contains":
            edges[edge["source"]].append(edge)

    rows = []
    seen = set()
    for item in overview["rows"]:
        if not item.get("group"):
            continue
        key, num = item["id"], item["num"]
        if key not in signals or not edges[key] or type(num) is not int or num in seen:
            raise ValueError(f"Missing or duplicate signal or number for {key}")
        if item["group"] not in overview["regions"] or not item.get("topic"):
            raise ValueError(f"Missing region or topic for {key}")
        seen.add(num)
        signal = signals.pop(key)
        terms = sorted(edges[key], key=lambda e: -e["weight"])
        flag = item.get("flag", "已收錄")
        rows.append(dict(
            id=key, num=num, title=signal["label"], group=item["group"], topic=item["topic"],
            flag=flag, area="" if flag == "待核實" else item.get("area", ""),
            changes=item.get("changes", []), sessions=item.get("sessions", []),
            summary=signal.get("summary", ""), note=signal.get("note", ""),
            platform=signal.get("platform", ""), link=web_url(signal.get("sourceUrl", "")),
            drive=drive_link(item), issues=signal.get("unverifiedInformation", []),
            terms=[[e["keyword"], e["weight"]] for e in terms],
            aliases=sorted({alias for e in terms for alias in e["aliases"]}),
        ))
    if signals or not rows:
        raise ValueError("The selected rows must match all signals in the travel graph")
    add_related(rows, edges)
    return rows


def add_related(rows, edges):
    # Match normalized labels for navigation only. Keep distinct graph IDs and weights intact.
    labels, ids = {}, {}
    for row in rows:
        terms = edges[row["id"]]
        labels[row["num"]] = {fold(e["keyword"]): e for e in terms if len(e["keyword"]) >= 2}
        ids[row["num"]] = {e["target"]: e["keyword"] for e in terms}
    frequency = Counter(key for terms in labels.values() for key in terms)
    for row in rows:
        i = row["num"]
        candidates = []
        for other in rows:
            j = other["num"]
            if i == j:
                continue
            weights = {
                key: min(labels[i][key]["weight"], labels[j][key]["weight"]) / frequency[key]**0.5
                for key in labels[i].keys() & labels[j].keys()
            }
            common = sorted(weights, key=lambda key: (-weights[key], key))
            score = sum(weights[key] for key in common)
            reasons = []
            if row["group"] == other["group"] and row["group"] not in ("地區待核實", "全國與跨區"):
                score += 0.32
                reasons.append(row["group"])
            if row["topic"] == other["topic"]:
                score += 0.23
                reasons.append(row["topic"])
            shared = sorted(ids[i].keys() & ids[j].keys())
            if shared:
                score += 0.33
            reasons.extend(ids[i][key] for key in shared)
            reasons.extend(labels[i][key]["keyword"] for key in common)
            if score and reasons:
                candidates.append((score, j, list(dict.fromkeys(reasons))[:4]))
        row["related"] = [[j, why] for _, j, why in sorted(candidates, reverse=True)[:5]]


def write_sources(path, overview, rows):
    def cell(value):
        text = str(value or "")
        return "'" + text if text.lstrip().startswith(("=", "+", "-", "@")) else text

    titles = {row["id"]: row["title"] for row in rows}
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["編號", "標題", "分區", "主題", "狀態", "略過原因", "整理備註", "Google Drive"])
        for item in overview["rows"]:
            fields = [
                item["id"], titles.get(item["id"], item.get("title")), item.get("group"),
                item.get("topic"), item.get("flag", "已收錄") if item.get("group") else "未收錄",
                item.get("reason"), "；".join(item.get("changes", [])), drive_link(item)
            ]
            writer.writerow(map(cell, fields))


def render(root):
    out = root / "engine"
    graph = json.loads((out / "graph.json").read_bytes())
    overview = json.loads((root / "overview.json").read_bytes())
    rows = map_rows(graph, overview)
    data = dict(rows=rows, regions=overview["regions"], stats=graph["stats"],
                edges=len(graph["edges"]), sourceCount=len(overview["rows"]))
    script = (HERE / "map.js").read_text(encoding="utf-8")
    digest = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    page = (HERE / "map.template").read_text(encoding="utf-8")
    page = page.replace("JS_HASH", digest).replace("/*APP*/", script)
    payload = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    page = page.replace("/*DATA*/", payload.replace("<", "\\u003c"))
    write_sources(out / "sources.csv", overview, rows)
    (out / "index.html").write_text(page, encoding="utf-8")
    print(f"Mapped {len(rows)} travel notes in {out / 'index.html'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Local folder containing overview.json and engine/")
    render(parser.parse_args().root)
