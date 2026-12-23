"""Public example checks and optional integrity checks for a local pilot."""
import json
import tempfile
import unittest
import zipfile
from unittest.mock import patch
from pathlib import Path

from build import Graph, ROOT, build, render

archives = list(ROOT.glob("*.zip"))
PILOT = archives[0] if len(archives) == 1 else None


class ExampleTests(unittest.TestCase):
    def test_bundled_examples(self):
        graph, media = build(ROOT / "examples")
        self.assertEqual(graph["stats"]["nodes"], dict(signal=3, category=2, concept=7, session=3))
        self.assertEqual(graph["stats"]["sharedConcepts"], 2)
        self.assertEqual(graph["stats"]["edges"]["interested_in"], 6)
        html = render(graph, media)
        self.assertNotIn("script-src 'unsafe-inline'", html)
        self.assertEqual(html.count("'sha256-"), 3)
        self.assertNotIn("SCRIPT_HASHES", html)

    def test_input_limits(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "input.zip"
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("signal-001.json", "a" * 20)
                archive.writestr("note.md", "b" * 20)
            for constant, limit in [("MAX_FILE_BYTES", 10), ("MAX_TOTAL_BYTES", 30), ("MAX_ENTRIES", 1)]:
                with self.subTest(constant=constant), patch("build." + constant, limit):
                    with self.assertRaisesRegex(ValueError, "limit"):
                        build(path)

    def test_rejects_outside_paths(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "input.zip"
            with zipfile.ZipFile(path, "w") as archive:
                archive.writestr("../note.md", "not an input")
            with self.assertRaisesRegex(ValueError, "relative path"):
                build(path)


@unittest.skipUnless(PILOT, "Local pilot ZIP not present")
class PilotTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.graph, cls.images = build(PILOT)
        with zipfile.ZipFile(PILOT) as z:
            cls.source = [json.loads(z.read(p)) for p in sorted(z.namelist()) if p.endswith(".json")]

    def test_totals_and_ids(self):
        g = self.graph
        self.assertEqual(g["stats"]["nodes"], dict(signal=10, concept=994, category=24, session=30))
        self.assertEqual(g["stats"]["edges"], dict(contains=1000, belongs_to=33,
                         relevant_to=3300, suggests=30, interested_in=84))
        self.assertEqual(g["stats"]["sharedConcepts"], 6)
        ids = {n["id"] for n in g["nodes"]}
        self.assertEqual(len(ids), len(g["nodes"]))
        for e in g["edges"]:
            self.assertIn(e["source"], ids)
            self.assertIn(e["target"], ids)
            self.assertTrue(0 <= e["weight"] <= 1)

    def test_preserves_per_signal_estimates(self):
        contains = {(e["source"], e["target"]): e for e in self.graph["edges"] if e["kind"] == "contains"}
        affinities = {(e["signalId"], e["source"], e["target"]): e["weight"]
                      for e in self.graph["edges"] if e["kind"] == "relevant_to"}
        for s in self.source:
            for k in s["keywords"]:
                pair = (s["signalId"], k["conceptId"])
                edge = contains[pair]
                self.assertEqual(edge["weight"], k["signalWeight"])
                for name in ["globalDistinctiveness", "sourceConfidence", "evidence", "aliases", "types"]:
                    self.assertEqual(edge[name], k[name])
                for cid, value in k["categoryAffinity"].items():
                    self.assertEqual(affinities[(*pair, "category:" + cid)], value)

    def test_attachments(self):
        self.assertEqual(len(self.images), 50)
        for s in self.graph["nodes"]:
            if s["kind"] == "signal":
                self.assertTrue(s["summary"] and s["sourceUrl"].startswith("https://"))
                self.assertEqual(len(s["images"]), 5)
                for img in s["images"]:
                    self.assertTrue(self.images[img["path"]].startswith("data:image/"))

    def test_unpacked_input_and_safe_html(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            record = dict(self.source[0], title="</script><script>danger()</script>")
            (folder / "signal-001.json").write_text(json.dumps(record), encoding="utf-8")
            graph, images = build(folder)
            self.assertEqual(len(images), 0)
            self.assertNotIn(record["title"], render(graph, images))

    def test_invalid_data_is_rejected(self):
        sample = self.source[0]
        bad_weight = dict(sample["keywords"][0], signalWeight=1.01)
        unknown = dict(sample["potentialSessions"][0], matchingConcepts=["missing"])
        for invalid in [dict(keywords=[bad_weight]), dict(keywords=sample["keywords"]*2),
                        dict(potentialSessions=[unknown]), dict(schemaVersion="9")]:
            with self.subTest(fields=invalid.keys()), self.assertRaises(ValueError):
                Graph().ingest({**sample, **invalid}, "bad.json", {})


if __name__ == "__main__":
    unittest.main()
