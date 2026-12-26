"""Public skill contract tests. Use only temporary files and fictional data."""
import json
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from package import SKILL, package

# Keep the original builder first so running the suites in either order uses the same fixtures.
sys.path.append(str(SKILL / "scripts"))
import kge
import extract


def example(i):
    return SKILL / f"examples/{i:03d}/signal-{i:03d}.json"


def answer(evidence):
    return dict(title="Roof", category="astronomy",
                concepts=[dict(name="Stars", weight=0.8, evidence=evidence)])


class SkillTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.src, self.out = self.root / "夜空 input", self.root / "個人 graph"
        self.src.mkdir()
        self.answers = self.root / "answers.json"

    def run_build(self, **kwargs):
        return kge.build_run(self.src, self.out, **kwargs)

    def query(self, *args):
        proc = subprocess.run(["node", SKILL / "scripts/query.cjs", self.out / "graph.json", *args],
                              capture_output=True, encoding="utf-8", check=True)
        return json.loads(proc.stdout)

    def test_examples_saved_queries(self):
        shutil.copytree(SKILL / "examples", self.src, dirs_exist_ok=True)
        self.assertEqual(self.run_build()["signals"], 3)
        self.src.rename(self.root / "unavailable")
        saved = (self.out / "graph.json").read_bytes()
        graph = json.loads(saved)
        self.assertEqual(len(graph["edges"]), 30)
        self.assertEqual(graph["stats"]["nodes"], dict(signal=3, category=2, concept=7, session=3))
        hits = self.query("mentions", "星空")
        self.assertEqual([r["weight"] for r in hits["results"]], [0.98, 0.86])
        self.assertNotIn("note", hits["results"][0])
        self.assertEqual(self.query("rank", "sky")["status"], "ambiguous")
        self.assertEqual(self.query("mentions", "missing")["status"], "missing")
        self.assertEqual(self.query("search", "ＳＴＡＲＳ")["results"][0]["id"], "concept.stars")
        self.assertEqual(self.query("members", "astronomy")["results"][0]["id"], "signal-001")
        self.assertEqual(self.query("related", "signal-002")["total"], 2)
        for verb, winner in [("Observe", "signal-001"), ("Photograph", "signal-002")]:
            result = self.query("rank", verb + " the sky", "--limit=1")
            self.assertEqual(len(result["results"]), 1)
            row = result["results"][0]
            self.assertEqual(row["id"], winner)
            self.assertAlmostEqual(sum(p["contribution"] for p in row["reasons"]), row["score"])
        self.assertEqual(saved, (self.out / "graph.json").read_bytes())

    def test_mixed_sources_and_conflict(self):
        target = self.src / example(1).name
        shutil.copyfile(example(1), target)
        note = self.src / "note.md"
        note.write_text("Source: signal-001.json\nStars: 0.98", encoding="utf-8")
        for name in ["raw.txt", "topic.md", "page.html"]:
            file = self.src / "new" / name
            file.parent.mkdir(exist_ok=True)
            text = "Stars above a roof."
            if name.endswith("html"):
                text = ('<head><title>Ignored</title></head><script>bad()</script>'
                        '<img src="https://example.invalid/"><p>Stars above a roof.</p>')
            file.write_text(text, encoding="utf-8")
        with patch.object(socket, "socket", side_effect=AssertionError("Unexpected connection")):
            first = self.run_build()
        self.assertEqual(first["pending"], 3)
        self.assertFalse((self.out / "graph.json").exists())
        requests = kge.load(self.out / "requests.json")
        self.assertEqual({r["text"] for r in requests.values()}, {"Stars above a roof."})
        self.answers.write_text(json.dumps({k: answer("Stars above") for k in requests}))
        report = self.run_build(answers=self.answers)
        self.assertIn("unknown", report["warnings"]["signal-001"][0])
        self.assertEqual(report["signals"], 4)
        self.assertEqual(self.run_build()["pending"], 0)
        note.write_text("Source: signal-001.json\nStars: 0.60", encoding="utf-8")
        for _ in range(2):
            result = self.run_build()
            self.assertEqual(result["signals"], 4)
            flags = " ".join(result["warnings"]["signal-001"])
            self.assertIn("changed", flags)
            self.assertIn("Kept JSON weight 0.98", flags)
        self.assertEqual(target.read_bytes(), example(1).read_bytes())
        hits = self.query("mentions", "Stars")
        self.assertEqual(hits["results"][0]["weight"], 0.98)
        self.assertIn("Conflict", str(hits["results"][0]["warnings"]))
        self.assertIn("Source review", (self.out / "graph.html").read_text(encoding="utf-8"))

    def test_missing_history_and_malformed_input(self):
        shutil.copyfile(example(1), self.src / "one.json")
        (self.src / "two.json").write_text('{"signalId":"bad"}')
        (self.src / "note.md").write_text("Ambiguous")
        result = self.run_build()
        self.assertEqual((result["signals"], result["skipped"], result["pending"]), (1, 2, 0))
        saved = (self.out / "graph.json").read_bytes()
        (self.src / "one.json").write_text("{}")
        self.assertEqual(self.run_build()["status"], "no_valid_records")
        self.assertEqual((self.out / "graph.json").read_bytes(), saved)

    def test_bad_evidence_and_stale_answers(self):
        doc = self.src / "source.txt"
        doc.write_text("Stars over hills")
        self.run_build()
        key, = kge.load(self.out / "requests.json")
        self.answers.write_text(json.dumps({key: answer("Invented evidence")}))
        self.assertEqual(self.run_build(answers=self.answers)["pending"], 1)
        self.assertIn("verbatim", kge.load(self.out / "requests.json")[key]["validationError"])
        doc.write_text("A different observation")
        with self.assertRaisesRegex(ValueError, "Stale"):
            self.run_build(answers=self.answers)
        self.assertFalse((self.out / "graph.json").exists())

    def test_private_mode(self):
        (self.src / "confidential.txt").write_text("Stars above a roof.")
        with patch("extract.post", side_effect=[{"model_info":{"x":1}},
                                                {"message":{"content":json.dumps(answer("Stars"))}}]):
            result = self.run_build(model="local")
        self.assertEqual(result["signals"], 1)
        self.assertNotIn("Stars", str(result))
        self.assertFalse((self.out / "requests.json").exists())
        with self.assertRaises(subprocess.CalledProcessError):
            self.query("mentions", "Stars")
        self.assertEqual(self.query("mentions", "Stars", "--share")["total"], 1)
        with self.assertRaises(ValueError):
            self.run_build()
        with patch("extract.post", return_value={"remote_host":"remote"}) as post:
            with self.assertRaises(ValueError):
                extract.local_extract("model", "private")
            self.assertEqual(post.call_count, 1)
        with patch("kge.local_extract", side_effect=OSError("unavailable")):
            (self.src / "confidential.txt").write_text("Different text")
            with self.assertRaises(OSError):
                self.run_build(model="local")
        self.assertFalse((self.out / "requests.json").exists())

    def test_unrelated_output_and_traversal(self):
        with self.assertRaisesRegex(ValueError, "separate"):
            kge.build_run(self.src, self.src / "out")
        self.out.mkdir()
        (self.out / "graph.json").write_text("existing")
        with self.assertRaisesRegex(ValueError, "empty"):
            self.run_build()
        self.assertEqual((self.out / "graph.json").read_text(), "existing")
        archive = self.root / "inputs.zip"
        with zipfile.ZipFile(archive, "w") as z:
            z.writestr("../outside.txt", "ignore")
        with self.assertRaisesRegex(ValueError, "relative path"):
            kge.build_run(archive, self.root / "other")

    def test_packaging(self):
        package(self.out)
        hashes = (self.out / "SHA256SUMS").read_bytes()
        package(self.out)
        self.assertEqual(hashes, (self.out / "SHA256SUMS").read_bytes())
        skill, = self.out.glob("*-skill-*.zip")
        plugin, = self.out.glob("*-plugin-*.zip")
        with zipfile.ZipFile(skill) as a, zipfile.ZipFile(plugin) as b:
            self.assertEqual(len(a.namelist()) + 2, len(b.namelist()))
            for name in a.namelist():
                self.assertEqual(a.read(name), b.read("plugins/knowledge-graph-engine/skills/" + name))


if __name__ == "__main__":
    unittest.main()
