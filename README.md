# Knowledge Graph Engine

Build an offline knowledge graph from Signal Buddio records and local text, explore weighted links and ask Codex why a result ranks first. The Python builder and JavaScript engine also run independently of Codex.

![The Observe the sky session ranks three fictional signals using weighted links to Telescope, Stars and Camera. Rooftop stargazing ranks first.](docs/session-ranking.png)

## Website and branches

[Open the live travel graph](https://sakanaousama.github.io/knowledge-graph-engine/). GitHub Pages serves `docs/` from `main`. The projects homepage links to this fixed address.

1. Branch from the latest `main` for development. Test changes locally on a feature branch.
2. For a website release, review `pilot-3d/public-data.json` and its links. From `pilot-3d/`, run `pnpm install --frozen-lockfile --ignore-scripts`, `pnpm run build`, `pnpm run check` and `pnpm run pages`. Inspect the generated `docs/index.html` on the feature branch. Keep `dist/` local because it also contains private viewers.
3. Merge the approved changes into `main` and push. Confirm the Pages build and the live website before sharing. Changes outside `docs/` do not regenerate the public viewer.

## Local pilot viewers

The [50-record pilot](Pilot-v0.2.md) and [cluster automation plan](AUTOMATION_PLAN.md) document the experimental viewers. These builds require the local source snapshot and curated files under `private/`. The public repository excludes the original notes, Drive links and generated viewers.

1. Run `python pilot_v2.py` to build the evidence and session explorer, then `node pilot-check.cjs`.
2. Run `node clusters.cjs` with the curated item and restaurant files to build the topic and region explorer. Open `dist/pilot-v0.6.0/index.html` locally or start at `dist/pilot-v0.6.0/tokyo.html` to explore shared topics. Select a number at an intersection to inspect the items and the evidence for each classification.
3. Run `node cluster-check.cjs` to check navigation at four screen widths. The browser checks use Chrome and Playwright from the Codex runtime.

## Install the Codex skill

Use Python 3.10+ for builds and Node.js 20+ for chat queries. No package manager or API key is needed for the graph engine. Choose one installation method per profile.

**Standalone skill.** Download the skill ZIP and `SHA256SUMS` from [GitHub Releases](https://github.com/Sakanaousama/knowledge-graph-engine/releases). Compare the ZIP's SHA-256 with its entry before extracting. From your download directory in PowerShell, run

```powershell
$archive = 'knowledge-graph-engine-skill-0.1.0.zip'
$digest = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant()
if ((Get-Content -LiteralPath SHA256SUMS) -cnotcontains "$digest  $archive") { throw 'Checksum mismatch' }
Expand-Archive -LiteralPath $archive -DestinationPath "$HOME/.agents/skills"
```

**Codex plugin.** Use the [repository marketplace](https://developers.openai.com/plugins/build/plugins) with the Codex CLI.

```sh
codex plugin marketplace add Sakanaousama/knowledge-graph-engine --ref v0.1.0
codex plugin add knowledge-graph-engine@knowledge-graphs
```

For a local marketplace, verify the plugin ZIP against the same checksum file and extract it into a new folder. Keep both `.agents/` and `plugins/`. From that folder use `codex plugin marketplace add .` in place of the first command. The plugin requires local execution.

Open a fresh Codex session. Select **Knowledge Graph Engine** or try these requests with the standalone skill.

> Use $knowledge-graph-engine to build a graph from its fictional examples in ./demo-output. Show me the viewer.

> Which records mention 星空? Explain why the winner changes between Observe the sky and Photograph the sky.

> Build a graph from ./input with local processing only. Use my installed llama3.1:latest model.

For an upgrade, move the existing standalone skill folder outside the discovery directory before extracting the new one. Restore that backup to roll back. To remove the plugin use `codex plugin remove knowledge-graph-engine@knowledge-graphs`. To change a pinned version, remove the plugin, run `codex plugin marketplace remove knowledge-graphs` and repeat installation with the desired release tag. Keep graphs outside the installation.

## How the skill handles data

- Provide one local file, a dedicated folder or a ZIP with schema 1.0 JSON, UTF-8 Markdown, TXT or saved HTML. The importer reads HTML text without executing scripts, downloading resources or following links. PDF, Office and multimedia extraction are outside this release.
- A note can name its sibling JSON file. A single note and record in a folder can also pair automatically. Ambiguous notes and invalid records appear in `run-report.json`. The importer keeps valid JSON and flags explicit title, signal ID and weight discrepancies. It compares file fingerprints on later runs. It cannot infer earlier history or detect every disagreement in prose.
- New text uses the host agent by default and may reach a hosted model. The agent supplies a title, category and up to 12 weighted concepts with verbatim evidence. A normalized concept name supplies each new ID. Review homonyms and synonyms before relying on shared links. New session presets use up to three top concepts. Distinctiveness defaults to 0.5 and category affinity uses the estimated importance.
- For private processing, choose a trusted local [Ollama](https://docs.ollama.com/capabilities/structured-outputs) installation with local weights. The client only connects to loopback port 11434, rejects reported remote models and has no hosted fallback. Private mode returns counts and a run ID, with details in the offline viewer. It does not sandbox the host agent or model service. For strict isolation, enforce file and network restrictions separately.
- Treat the entire output directory as private. It includes notes, evidence, extracted text, local comparison history and any model answers. Use a new output directory for a different input or provider. A run awaiting answers or lacking valid records leaves the previous graph in place.

## Use the portable commands

From the extracted skill folder, choose an output folder outside the skill. Windows users can substitute `& .\scripts\run.ps1` for `python scripts/kge.py`.

```sh
python scripts/kge.py examples --out ../graph-demo
node scripts/query.cjs ../graph-demo/graph.json mentions "星空"
node scripts/query.cjs ../graph-demo/graph.json rank "Observe the sky" --limit=3
python scripts/kge.py ../input --out ../private-graph --local llama3.1:latest
```

Other agents can read [SKILL.md](plugins/knowledge-graph-engine/skills/knowledge-graph-engine/SKILL.md) for the host extraction protocol. On `needs_extraction`, map each key in `requests.json` to an answer matching the [schema](plugins/knowledge-graph-engine/skills/knowledge-graph-engine/scripts/extraction.schema.json). Rerun with `--answers PATH`. Repeated builds reuse validated answers for unchanged text. The query command also supports `search`, `members` and `related`. For private graphs, `--share` explicitly exposes the selected result.

## Try the examples

Run from the repository root with Python 3.10 or newer. The builder uses only the standard library.

```sh
python build.py examples --out dist
```

On Windows you can also run `.\Rebuild.ps1 -Source examples -Out dist` in PowerShell. Open `dist/graph.html` in a modern browser. No server or network connection is required.

The three fictional records in [examples](examples/) let you try the following.

- In **Focus**, search for `星空` or `Starry sky` and select the concept. Both records share one concept ID and retain their own weights.
- In **Network**, select the night landscape workshop. Hover over its links to see the concepts and categories it shares with other signals. Solid lines share a concept ID. Dashed lines share only categories.
- In **Sessions**, switch between **Observe the sky** and **Photograph the sky**. Adjust the sliders and expand **Score breakdown** to see how each match contributes to the ranking. Edits stay in memory until reset, a different preset, or reload.

Drag nodes to reposition them, drag the canvas to pan, scroll to zoom and use the fit button to reset. Focus shows seven top concepts by default and retains shared concepts and the selected search result. Some labels are hidden in crowded views.

## Build with your own data

```sh
python build.py path/to/export.zip --out local
```

A directory also works. Use a dedicated input folder with one `signal-*.json` per record folder, schema 1.0, an optional Markdown note, and optional JPG, PNG or WebP files beside the record or in its `images` subfolder. The note reader recognizes Hong Kong Traditional Chinese headings, including `## 一句總結`. If no input is specified, the builder looks for exactly one ZIP next to `build.py`.

**Keep private data local.** Both `graph.json` and `graph.html` include original note text, evidence, file references and source links. The HTML also embeds the images. The viewer opens external sources only when you follow a link. The builder reads input locally and does no verification of the submitted claims or model inference. Use trusted input. The importer limits a ZIP to 5,000 entries and accepted input files to 32 MiB each and 128 MiB combined.

## Graph model

| Relationship | Weight |
| --- | --- |
| Signal → concept, `contains` | Original signal weight, with keyword, aliases, types, distinctiveness, evidence, reasoning and nullable source confidence |
| Signal → category, `belongs_to` | Original category weight and primary flag |
| Concept → category, `relevant_to` | Category affinity scoped by `signalId` |
| Signal → session, `suggests` | Estimated session affinity |
| Session → concept, `interested_in` | Default interest 1.0 for each unique explicit match |

A shared `conceptId` gives a concept its identity. Search includes multilingual labels and aliases. Session references resolve by ID or by an unambiguous normalized label or alias within the source signal. Distinct IDs stay separate. The importer rejects ambiguous or missing references, duplicate IDs within a signal, unsupported schema versions and invalid weights.

## Scoring

For each matching concept the engine calculates

```text
contextual score = 0.35 × signal weight + 0.20 × category affinity
                 + 0.30 × current interest + 0.15 × estimated distinctiveness

signal score = sum(interest × contextual score for matched concepts)
             / sum(interest for all session concepts)
```

The category affinity is a weighted average using the source signal's categories by default. Select one category to override the mix. An absent affinity contributes zero. Unmatched interests stay in the denominator. Signals with no positive-interest matches are omitted. Preset estimated affinity is displayed separately. Score coefficients are experimental and configurable in [web/engine.js](web/engine.js). Scores do not represent probabilities.

## Checks

After building the examples into `dist`, run the Python checks and the JavaScript tests with Node.js 20 or newer.

```sh
python -m unittest -v test_build test_skill
node --test engine.test.cjs
node browser-check.cjs dist/graph.html
```

The offline browser check uses Playwright and Chrome. The skill tests exercise mixed inputs, conflicting notes, evidence checks, privacy, saved graph queries and reproducible ZIPs.

Additional regression tests use a separate 10-record pilot. Its original archive, images and generated files stay outside the repository. With that pilot ZIP at the project root, run `.\Rebuild.ps1 -Test` or `python build.py` followed by the test commands. The optional `node browser-check.cjs` exercises the pilot offline at seven viewport widths.

## Package a release

The canonical builder, viewer and examples live at the repository root. Run `python package.py --sync` after editing them to refresh their copies in the self-contained plugin. Commit those copies together with the source. From a clean checkout, `python package.py` verifies the copies and builds two allowlisted ZIPs plus `SHA256SUMS` in `dist/release`. Test both packages in separate profiles and scan the commit and extracted contents for secrets and private material before publishing.

## Use the engine in Node

```js
const { createEngine } = require("./web/engine.js")
const engine = createEngine(require("./dist/graph.json"))
console.log(engine.related("signal-002"))
console.log(engine.rank(engine.preset("session:signal-001:1")))
```
