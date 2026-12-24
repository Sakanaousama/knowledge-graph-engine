# Knowledge Graph Engine

A local proof of concept for exploring weighted relationships in Signal Buddio exports. The Python builder turns structured records into a graph and a standalone HTML viewer. The JavaScript engine searches labels and aliases, explains links, and reranks signals as session interests change.

![The Observe the sky session ranks three fictional signals using weighted links to Telescope, Stars and Camera. Rooftop stargazing ranks first.](docs/session-ranking.png)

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
python -m unittest -v test_build
node --test engine.test.cjs
```

Additional regression tests use a separate 10-record pilot. Its original archive, images and generated files stay outside the repository. With that pilot ZIP at the project root, run `.\Rebuild.ps1 -Test` or `python build.py` followed by the test commands. The optional `node browser-check.cjs` uses Playwright and Chrome to exercise the pilot offline at seven viewport widths.

## Use the engine in Node

```js
const { createEngine } = require("./web/engine.js")
const engine = createEngine(require("./dist/graph.json"))
console.log(engine.related("signal-002"))
console.log(engine.rank(engine.preset("session:signal-001:1")))
```
