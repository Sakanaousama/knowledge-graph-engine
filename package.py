"""Synchronize the existing viewer into the plugin and create reproducible release archives."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
NAME = "knowledge-graph-engine"
PLUGIN = ROOT / "plugins" / NAME
SKILL = PLUGIN / "skills" / NAME
CATALOG = ROOT / ".agents/plugins/marketplace.json"
EXAMPLES = [f"examples/{i:03d}/signal-{i:03d}.json" for i in range(1, 4)]
ENGINE = ["build.py", "web/index.html", "web/engine.js", "web/layout.js", "web/style.css", "web/app.js"]
COPIES = {**{p: "scripts/" + p for p in ENGINE}, **{p: p for p in EXAMPLES}}
FILES = [*COPIES.values(), "SKILL.md", "agents/openai.yaml", "scripts/kge.py", "scripts/extract.py",
         "scripts/query.cjs", "scripts/extraction.schema.json", "scripts/run.ps1"]


def content(path):
    if not path.is_file() or path.is_symlink():
        raise ValueError(f"Missing or linked file: {path}")
    return path.read_bytes().replace(b"\r\n", b"\n")


def sync(update=False):
    for source, dest in COPIES.items():
        data = content(ROOT / source)
        target = SKILL / dest
        if update:
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(data)
        elif content(target) != data:
            raise ValueError(f"Run package.py --sync to refresh {dest}")


def package(out):
    sync()
    manifest = PLUGIN / "plugin.json"
    metadata = json.loads(content(manifest))
    catalog = json.loads(content(CATALOG))["plugins"][0]
    if catalog["name"] != NAME or metadata["name"] != NAME or ROOT / catalog["source"]["path"] != PLUGIN:
        raise ValueError("Catalog and manifest must refer to this plugin")
    version = metadata["version"]
    if not all(n.isdigit() for n in version.split(".")):
        raise ValueError("Expected numeric release version")
    skill = [SKILL / f for f in FILES]
    plugin = [*skill, manifest, CATALOG]
    expected = {p for p in plugin if p != CATALOG}
    found = {p for p in PLUGIN.rglob("*") if p.is_file() and "__pycache__" not in p.parts}
    if found != expected:
        raise ValueError(f"Unexpected plugin contents: {found ^ expected}")
    out.mkdir(parents=True, exist_ok=True)
    sums = []
    for kind, files, base in [("skill", skill, SKILL.parent), ("plugin", plugin, ROOT)]:
        target = out / f"{NAME}-{kind}-{version}.zip"
        with ZipFile(target, "w") as archive:
            for path in sorted(files):
                entry = ZipInfo(path.relative_to(base).as_posix())
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                archive.writestr(entry, content(path), compress_type=ZIP_DEFLATED)
        with ZipFile(target) as archive:
            if archive.testzip() or len(archive.namelist()) != len(files):
                raise ValueError("Invalid release archive")
        sums.append(hashlib.sha256(target.read_bytes()).hexdigest() + "  " + target.name + "\n")
    (out / "SHA256SUMS").write_bytes("".join(sums).encode())
    print("".join(sums), end="")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sync", action="store_true", help="Only refresh bundled engine and examples")
    parser.add_argument("--out", type=Path, default=ROOT / "dist/release")
    args = parser.parse_args()
    if args.sync:
        sync(True)
    else:
        package(args.out)
