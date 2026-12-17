# findDraft Performance Optimization

## Summary

The `findDraft` function in `core/modules/wiki.js` searches all tiddlers to find an existing draft of a specified tiddler. It was using `forEachTiddler({includeSystem: true}, ...)`, which builds and sorts a new array of all tiddlers (O(n log n)) on every call.

## The Change

### Before
```javascript
exports.findDraft = function(targetTitle) {
    var draftTitle = undefined;
    this.forEachTiddler({includeSystem: true},function(title,tiddler) {
        if(tiddler.fields["draft.title"] && tiddler.fields["draft.of"] === targetTitle) {
            draftTitle = title;
        }
    });
    return draftTitle;
};
```

### After
```javascript
exports.findDraft = function(targetTitle) {
    var draftTitle = undefined;
    this.each(function(tiddler,title) {
        if(tiddler.fields["draft.title"] && tiddler.fields["draft.of"] === targetTitle) {
            draftTitle = title;
        }
    });
    return draftTitle;
};
```

## Why `each()` over `forEachTiddler()`

| Aspect | `forEachTiddler()` | `each()` |
|--------|-------------------|----------|
| **Sorting** | Builds and sorts a new array on every call, O(n log n) | Walks the store's title list, sorted once and cached until the store changes |
| **System tiddlers** | Excluded by default; needs `{includeSystem: true}` | Includes all tiddlers |
| **Callback signature** | `(title, tiddler)` | `(tiddler, title)` |

`forEachTiddler()` calls `getTiddlers()`, which sorts all tiddlers by lower-case title each time. `each()` iterates `getTiddlerTitles()` in `boot/boot.js`, sorted with `localeCompare` and cached. So `findDraft` saves the sort and the array on every call where the store has not changed since the last one.

Both lists are sorted, so the tiddlers are visited in the same order as before. `findDraft` returns the last matching draft, which is therefore the same draft as before, unless the two sorts disagree on the order of two drafts of one tiddler.

## Benchmark Results (10,000 tiddlers, 200 drafts)

Measured with `finddraft-benchmark-core.js`: the v5.4.1 `findDraft` as a reference, loaded like a core module, against the new code as the live core function. Median of 5 runs:

| Implementation | Median |
|---------------|--------|
| reference (v5.4.1 code) | 4.73 ms |
| `each()` | 1.58 ms |
| **Change** | **3.0x faster** |

The function logic is identical; the gain is the per-call sort that `each()` avoids.

## Note on Early Termination

The wiki's `each()` method uses a simple `for` loop and does not support early termination (unlike `$tw.utils.each()` which uses `.every()` and supports `return false` to break). Both the old and new implementations continue iterating after finding the draft. An early exit could be faster, but it would return the first matching draft instead of the last one, and it would need changes to the `each()` API or direct iteration over the store.

## Files

- **Optimization**: `core/modules/wiki.js` — `findDraft` function
- **Benchmark core**: `editions/test/tiddlers/tests/benchmarks/finddraft-benchmark-core.js`
- **Jasmine wrapper**: `editions/test/tiddlers/tests/benchmarks/test-finddraft-benchmark.js`
- **Standalone runner**: `editions/test/tiddlers/tests/benchmarks/run-benchmark.js`
