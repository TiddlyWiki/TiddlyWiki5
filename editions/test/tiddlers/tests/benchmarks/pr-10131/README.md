# PR 10131: wiki store scans

Benchmarks of four `core/modules/wiki.js` functions, each timed as v5.4.1 code against the live core function. The PRs explain the changes and give their measurements.

| Function | Benchmark | Test wrapper | Change |
|---|---|---|---|
| `findDraft` | [finddraft-benchmark-core.js](finddraft-benchmark-core.js) | [test-finddraft-benchmark.js](test-finddraft-benchmark.js) | [#9729](https://github.com/TiddlyWiki/TiddlyWiki5/pull/9729) |
| `getOrphanTitles` | [orphans-benchmark-core.js](orphans-benchmark-core.js) | [test-orphans-benchmark.js](test-orphans-benchmark.js) | [#9730](https://github.com/TiddlyWiki/TiddlyWiki5/pull/9730) |
| `getMissingTitles` | [missing-benchmark-core.js](missing-benchmark-core.js) | [test-missing-benchmark.js](test-missing-benchmark.js) | [#9731](https://github.com/TiddlyWiki/TiddlyWiki5/pull/9731) |
| `getTiddlerBacklinks` | [links-benchmark-core.js](links-benchmark-core.js) | [test-links-benchmark.js](test-links-benchmark.js) | [#9732](https://github.com/TiddlyWiki/TiddlyWiki5/pull/9732) |

Until a change is merged, its benchmark reports "same", because the live core still has the v5.4.1 code.
