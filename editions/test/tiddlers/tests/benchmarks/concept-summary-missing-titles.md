# TiddlyWiki Performance Optimization — getMissingTitles

This document captures the context for the `getMissingTitles` optimization in `core/modules/wiki.js`.

---

## 1. The Optimization

### Change: Replace `forEachTiddler()` with `each()` and `indexOf` dedup with a `Set`

**Before:**
```javascript
exports.getMissingTitles = function() {
    var self = this,
        missing = [];
    this.forEachTiddler(function(title, tiddler) {
        var links = self.getTiddlerLinks(title);
        $tw.utils.each(links, function(link) {
            if((!self.tiddlerExists(link) && !self.isShadowTiddler(link)) && missing.indexOf(link) === -1) {
                missing.push(link);
            }
        });
    });
    return missing;
};
```

**After:**
```javascript
exports.getMissingTitles = function() {
    var self = this,
        missing = new Set();
    this.each(function(tiddler, title) {
        // Skip system tiddlers as link sources, matching the forEachTiddler scan this replaced
        if(self.isSystemTiddler(title)) {
            return;
        }
        var links = self.getTiddlerLinks(title);
        $tw.utils.each(links, function(link) {
            if(!self.tiddlerExists(link) && !self.isShadowTiddler(link)) {
                missing.add(link);
            }
        });
    });
    return Array.from(missing);
};
```

---

## 2. Why `each()` is preferred over `forEachTiddler()`

### Performance: `forEachTiddler()` sorts on every call

`forEachTiddler()` (`core/modules/wiki.js`, line ~484) calls `this.getTiddlers(options)` (line ~312) on every call, which:

1. Builds a new array of all non-system tiddlers
2. **Sorts it alphabetically** by lower-case title — O(n log n)
3. Looks every tiddler up again by title

`each()` (`boot/boot.js`, line ~1312) iterates `getTiddlerTitles()` (line ~1176). That list is sorted too, with `localeCompare`, but only once: it is cached until the store changes. `getMissingTitles` saves the sort and the array on every call where the store has not changed since the last one.

### Order: both walk the titles alphabetically

Because both lists are sorted, the sources are scanned in the same order as before, so `[all[missing]]` returns the same titles in the same order. The two sorts differ only where `localeCompare` and a lower-case comparison disagree.

### System tiddlers: still skipped

`forEachTiddler()` excludes system tiddlers (`$:/...` prefix) by default, and `each()` does not. The new code skips them explicitly, so links from system tiddlers still do not count, as before.

### Summary

| Aspect | `forEachTiddler()` | `each()` |
|---|---|---|
| Sorting | Sorts on every call — O(n log n) | Sorted list, cached until the store changes |
| System tiddlers | Excluded by default | Included; `getMissingTitles` skips them itself |
| Callback signature | `function(title, tiddler)` | `function(tiddler, title)` |

Note the **swapped callback parameter order**: `each()` passes `(tiddler, title)` while `forEachTiddler()` passes `(title, tiddler)`.

---

## 3. Why `Set` dedup replaces `indexOf`

The old code used `missing.indexOf(link) === -1` to check for duplicates before pushing to the array. While the missing list is typically small (~259 elements in a 10k wiki), a `Set` provides:

- **O(1) deduplication** instead of O(n) `indexOf` scans
- **Simpler code** — no need for the combined boolean condition; adding a title twice keeps one entry
- **`Array.from(missing)`** at the end returns the titles in the order the links were found. `Object.keys()` on a hashmap would move titles that look like whole numbers, such as `2026`, to the front

This is the same pattern used in the `getOrphanTitles` optimization.

---

## 4. Benchmark Results

The real `getMissingTitles` of `wiki.js` on master and on this branch, loaded as modules, in a wiki where every tiddler has 5 links and 2 % of them point to missing titles. Median of 5 runs:

| Tiddlers | Missing | master | this branch | Change |
|--:|--:|--:|--:|---|
| 1,000 | 63 | 0.65 ms | 0.44 ms | 1.5x faster |
| 10,000 | 633 | 14.76 ms | 8.25 ms | 1.8x faster |
| 20,000 | 1,278 | 34.32 ms | 14.12 ms | 2.4x faster |

Both return the same titles in the same order.

`missing-benchmark-core.js` in this folder uses a wiki where only 10 % of the tiddlers carry links. There the v5.4.1 code takes 7.78 ms and the new code 1.80 ms, 4.3x faster. The saved sort is a fixed cost per call, so the fewer links a wiki has, the larger the share it makes up.

---

## 5. Benchmark Architecture

Uses the same three-file architecture as the `getOrphanTitles` benchmark:

```
editions/test/tiddlers/tests/benchmarks/
├── missing-benchmark-core.js         ← Shared benchmark logic
├── test-missing-benchmark.js         ← Thin Jasmine wrapper (browser + full TW)
├── run-benchmark.js                  ← Standalone runner (auto-detects all *-benchmark-core.js)
└── concept-summary-missing-titles.md ← This file
```

The standalone runner (`run-benchmark.js`) auto-detects all `*-benchmark-core.js` files in the directory, so it runs benchmarks from multiple optimization branches automatically.

### Dual-mode: Node module + browser console

`missing-benchmark-core.js` works in three contexts:

1. **Node test suite** — `require("missing-benchmark-core.js")` returns `{ run: fn }`, called by the Jasmine wrapper
2. **Standalone runner** — same `require()` path, called by `run-benchmark.js`
3. **Browser console** — paste the entire file; it detects `typeof exports === "undefined"` and auto-runs with `$tw.wiki`

`buildWiki($tw, wiki)` accepts an optional second argument:
- **Omitted / falsy** — creates a fresh isolated `new $tw.Wiki({enableIndexers: []})`. Used by the Node test suite.
- **Provided** (e.g., `$tw.wiki`) — adds tiddlers to the existing live wiki. Used when pasted into the browser console.

Both modes produce **identical tiddlers** — same titles (e.g., `"Tiddler0"`), same content, same seeded PRNG, same percentages. No prefixes, no extra fields (tags, etc.). This ensures benchmark results are comparable across environments.

In the browser, tiddlers persist after the benchmark — they are **not** cleaned up. Find them via `[prefix[Tiddler]]` or `[prefix[MissingTiddler]]` in Advanced Search.

See `concept-summary.md` (from the `getOrphanTitles-performance-improvement` branch) for full details on the benchmark architecture, TiddlyWiki test APIs, and gotchas.

---

## 6. Design Rules

1. **Keep test tiddlers identical across environments** — Do not add tags, prefixes, extra fields, or any data that the isolated wiki mode doesn't add. Any difference changes test conditions (e.g., tags affect link parsing, prefixes change titles), making results non-comparable. Both modes must produce the exact same tiddlers.

---

## 7. File Locations

- **Optimized source:** `core/modules/wiki.js` — `getMissingTitles` (line ~639)
- **`each()` definition:** `boot/boot.js` (line ~1312), title list at line ~1176
- **`forEachTiddler()` definition:** `core/modules/wiki.js` (line ~484)
- **Benchmark core:** `editions/test/tiddlers/tests/benchmarks/missing-benchmark-core.js`
- **Jasmine wrapper:** `editions/test/tiddlers/tests/benchmarks/test-missing-benchmark.js`
- **Standalone runner:** `editions/test/tiddlers/tests/benchmarks/run-benchmark.js`
