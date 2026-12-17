# TiddlyWiki Performance Optimization — getTiddlerBacklinks

This document captures the context for the `getTiddlerBacklinks` optimization in `core/modules/wiki.js`.

---

## 1. The Optimization

### Change: Replace `forEachTiddler()` with `each()` in the backlinks fallback path

**Before:**
```javascript
exports.getTiddlerBacklinks = function(targetTitle) {
    var self = this,
        backIndexer = this.getIndexer("BackIndexer"),
        backlinks = backIndexer && backIndexer.subIndexers.link.lookup(targetTitle);
    if(!backlinks) {
        backlinks = [];
        this.forEachTiddler(function(title, tiddler) {
            var links = self.getTiddlerLinks(title);
            if(links.indexOf(targetTitle) !== -1) {
                backlinks.push(title);
            }
        });
        return backlinks;
    }
    return backlinks.slice(0);
};
```

**After:**
```javascript
exports.getTiddlerBacklinks = function(targetTitle) {
    var self = this,
        backIndexer = this.getIndexer("BackIndexer"),
        backlinks = backIndexer && backIndexer.subIndexers.link.lookup(targetTitle);
    if(!backlinks) {
        backlinks = [];
        this.each(function(_tiddler, title) {
            // Skip system tiddlers to match the back-indexer, which never records them as sources
            if(self.isSystemTiddler(title)) {
                return;
            }
            var links = self.getTiddlerLinks(title);
            if(links.indexOf(targetTitle) !== -1) {
                backlinks.push(title);
            }
        });
        return backlinks;
    }
    return backlinks.slice(0);
};
```

---

## 2. Why `each()` is preferred over `forEachTiddler()`

### Performance: `forEachTiddler()` sorts on every call

`forEachTiddler()` (`core/modules/wiki.js`, line ~484) calls `this.getTiddlers(options)` (line ~312) on every call, which:

1. Builds a new array of all non-system tiddlers
2. **Sorts it alphabetically** by lower-case title — O(n log n)
3. Looks every tiddler up again by title

`getTiddlerBacklinks` runs once per target title, for example once per input title of `backlinks[]`, so the fallback paid for this sort on every call.

`each()` (`boot/boot.js`, line ~1312) iterates `getTiddlerTitles()` (line ~1176). That list is sorted too, with `localeCompare`, but only once: it is cached until the store changes.

### Order: both walk the titles alphabetically

Because both lists are sorted, the backlinks come back in the same order as before. The two sorts differ only where `localeCompare` and a lower-case comparison disagree.

### System tiddlers: still skipped, like the BackIndexer

`forEachTiddler()` excludes system tiddlers (`$:/...` prefix) by default, and `each()` does not, so the new code skips them explicitly. That keeps the fallback consistent with the BackIndexer, which builds its index with `forEachTiddler()` (`core/modules/indexers/back-indexer.js`, line ~54) and, since #9917, also skips system tiddlers when it updates.

### Summary

| Aspect | `forEachTiddler()` | `each()` |
|---|---|---|
| Sorting | Sorts on every call — O(n log n) | Sorted list, cached until the store changes |
| System tiddlers | Excluded by default | Included; `getTiddlerBacklinks` skips them itself |
| Callback signature | `function(title, tiddler)` | `function(tiddler, title)` |

Note the **swapped callback parameter order**: `each()` passes `(tiddler, title)` while `forEachTiddler()` passes `(title, tiddler)`.

---

## 3. Why `extractLinks` was NOT optimized

An earlier attempt replaced `indexOf` with `Object.create(null)` hash map in `extractLinks()` for O(1) deduplication. Benchmarks showed this was **slower** (~0.5x) for typical tiddlers because:

- Real tiddlers have only 1-5 links — `indexOf` on a tiny array is faster than hash map overhead
- TOC / table of contents pages use transclusions, not link nodes in the parse tree, so `extractLinks` never sees large arrays in practice
- The pathological case (tiddlers with 50+ duplicate links) doesn't occur in real wikis

The change was reverted — the optimization would never pay off in practice.

---

## 4. Benchmark Results

The real `getTiddlerBacklinks` of `wiki.js` on master and on this branch, loaded as modules, in a wiki without indexers so the fallback scan runs. Every tiddler has 5 links; one in 100 is a system tiddler. Backlinks of 20 targets per run, median of 5 runs:

| Tiddlers | master | this branch | Change |
|--:|--:|--:|---|
| 1,000 | 5.51 ms | 2.68 ms | 2.1x faster |
| 10,000 | 138.19 ms | 34.07 ms | 4.1x faster |
| 20,000 | 387.49 ms | 144.99 ms | 2.7x faster |

Both return the same backlinks in the same order.

`links-benchmark-core.js` in this folder uses a wiki where only 10 % of the tiddlers carry links. There the v5.4.1 code takes 104.48 ms and the new code 23.61 ms for 20 targets, 4.4x faster. The saved sort is a fixed cost per call, so the fewer links a wiki has, the larger the share it makes up.

---

## 5. Benchmark Dual-Mode: Node Module + Browser Console

`links-benchmark-core.js` works in three contexts:

1. **Node test suite** — `require("links-benchmark-core.js")` returns `{ run: fn }`, called by the Jasmine wrapper
2. **Standalone runner** — same `require()` path, called by `run-benchmark.js`
3. **Browser console** — paste the entire file; it detects `typeof exports === "undefined"` and auto-runs with `$tw.wiki`

`buildWiki($tw, wiki)` accepts an optional second argument:
- **Omitted / falsy** — creates a fresh isolated `new $tw.Wiki({enableIndexers: []})`. Used by the Node test suite.
- **Provided** (e.g., `$tw.wiki`) — adds tiddlers to the existing live wiki. Used when pasted into the browser console.

Both modes produce **identical tiddlers** — same titles (e.g., `"Tiddler0"`), same content, same seeded PRNG, same percentages. No prefixes, no extra fields (tags, etc.). This ensures benchmark results are comparable across environments.

In the browser, tiddlers persist after the benchmark — they are **not** cleaned up. Find them via `[prefix[Tiddler]]` or `[prefix[MissingTiddler]]` in Advanced Search.

---

## 6. Design Rules

1. **Keep test tiddlers identical across environments** — Do not add tags, prefixes, extra fields, or any data that the isolated wiki mode doesn't add. Any difference changes test conditions (e.g., tags affect link parsing, prefixes change titles), making results non-comparable. Both modes must produce the exact same tiddlers.

---

## 7. File Locations

- **Optimized source:** `core/modules/wiki.js` — `getTiddlerBacklinks` (line ~539)
- **`each()` definition:** `boot/boot.js` (line ~1312), title list at line ~1176
- **`forEachTiddler()` definition:** `core/modules/wiki.js` (line ~484)
- **BackIndexer:** `core/modules/indexers/back-indexer.js` (line ~9)
- **Benchmark core:** `editions/test/tiddlers/tests/benchmarks/links-benchmark-core.js`
- **Jasmine wrapper:** `editions/test/tiddlers/tests/benchmarks/test-links-benchmark.js`
- **Standalone runner:** `editions/test/tiddlers/tests/benchmarks/run-benchmark.js`
