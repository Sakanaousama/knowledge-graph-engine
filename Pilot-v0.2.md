# Signal Buddio · Pilot v0.2.0

Open graph.html offline. Choose Explore → Relations and search PotatoShip to compare two sources. Select a concept to see the signals and weights behind it. In Sessions choose a PotatoShip preset and open Related interests to add a connected concept. Reset restores the original preset.

## Comparison

| Measure | Reference v0.1.0 | Random v0.2.0 |
|---|---:|---:|
| Signals | 10 | 50 |
| Source keyword mentions | 1,000 | 4,967 |
| Multi-type source mentions after processing | 714 | 2,117 |
| Mentions with aliases | 583 | 576 |
| Shared concept IDs | 6 | 96 |
| Session presets | 30 | 118 |
| Signals with images | 10 | 3 |

These samples differ. Within the same 50 signals, multi-type coverage rose from 585 to 2,117. Rules classify terms such as search queries as user intent and discovery keywords. Counts measure coverage, not correctness. The source weights and session formulas remain intact. Distinctiveness uses ln(51/(1+document frequency))/ln(51/2). Original values remain on source edges.

The 48 manually curated directional links cover 31 signals. Each quotes a local note or title. The 0.85 support estimate is a convention, not calibrated confidence. The 29 extra endpoint mentions have a separate supplemental flag and 0.70 weight. These can take a signal above 100 displayed terms. The graph retains unconfirmed claims and possible duplicates. Check Quality for 58 unresolved same-label groups and seven possible fragments or repetitions. Regions use existing travel-map groups, not GPS coordinates. The notes are not live verification of original posts.

## Reproduce

From the project directory run python -B -X utf8 pilot_v2.py with Python 3.10+ and the local private/travel-map snapshot. The original Drive ZIP supplies optional images. Run node pilot-check.cjs with Chrome and Playwright. The draw sorts 001 through 321 by SHA-256 of the seed dee6b1f752a80bd8 concatenated with the three-digit ID, taking the first 50. sample.json preserves draw order. audit.json contains the change log. Keep the exported files private because they contain notes and links.

## Cluster pilot and automation

See [the v0.3 workflow and acceptance checks](AUTOMATION_PLAN.md) for collection splitting, restaurant research, source reconciliation and repeatable builds.
