# Offline Japan travel map

Explore travel notes in Traditional Chinese by region and topic. The map links to the full graph and lists related notes using shared regions, topics, concept IDs and weighted keywords. Navigation keeps the original graph's IDs and weights intact.

## Local inputs

Keep the collection under an ignored folder such as `private/travel-map/`. The map needs `engine/graph.json`, `engine/graph.html` and a curated `overview.json`. For example, this fictional entry assigns one note to a region and topic.

```json
{
  "regions": ["東京"],
  "rows": [
    {"num": 1, "id": "signal-001", "group": "東京", "topic": "散步行程", "flag": "已收錄"}
  ]
}
```

Use a unique integer `num` and the original signal `id`. Include one row per graph signal. To record an exclusion in the CSV only, omit `group` and supply `title` and `reason`. Optional fields include `area`, a Drive folder ID in `drive`, and lists of notes in `changes` and unscored session titles in `sessions`. Use `部分資料`, `待核實` or `歷史資料` to mark limited or historical information.

## Build from the repository root

If the graph already exists, skip the first two commands. For a fresh collection, put numbered JSON and Markdown pairs such as `001.json` and `001.md` in `drive/`. A merged JSON file with an `items` array can supply additional records in `drive/merged.json` when `checks.json` maps their zero-padded numbers to the original Drive MD5 checksums.

```sh
python travel-map/prepare.py private/travel-map
python plugins/knowledge-graph-engine/skills/knowledge-graph-engine/scripts/kge.py private/travel-map/input --out private/travel-map/engine
python travel-map/make.py private/travel-map
```

Preparation writes a new `input/` directory, resolves category labels and exact keyword references, and leaves unscored session titles out of ranking. Rendering writes `engine/index.html` and `engine/sources.csv`. Keep all outputs private. The HTML embeds full notes and source links. Bookmarks stay in the browser.

With Playwright and Chrome available, run `node travel-map/verify.cjs private/travel-map` for offline browser checks.
