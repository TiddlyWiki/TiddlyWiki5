# Benchmarks

Benchmarks that time core code against a reference copy of older code. Each subfolder holds the benchmarks of one PR, for example [pr-10131](pr-10131/).

## Running

From the repo root:

- All benchmarks: `node editions/test/tiddlers/tests/benchmarks/run-benchmark.js`
- In the test suite: each benchmark has a Jasmine wrapper (`test-*-benchmark.js`) that checks only that the results match and logs the timings. CI skips the wrappers; set `TW_SKIP_PERF_TESTS` to skip them locally.
- In the browser: paste a `*-benchmark-core.js` file into the console of a wiki. It adds its test tiddlers to the live wiki; reload to remove them.

## Measuring a change that is not merged yet

A benchmark times the live core, so on master it reports "same" until the change is merged. To measure a PR, run the benchmarks on a branch that has both the change and this folder, for example:

```
git switch -c measure-pr upstream/master
git merge <pr-branch>
node editions/test/tiddlers/tests/benchmarks/run-benchmark.js
```

## Adding a benchmark

1. Create a folder named after the PR, e.g. `pr-10xxx/`.
2. Add a `*-benchmark-core.js` with a TiddlyWiki module header (`module-type: library`) that exports `run($tw, wiki)` and returns an object with `correct`. [run-benchmark.js](run-benchmark.js) finds it in any subfolder.
3. Keep the old code as a string and load it with `$tw.utils.evalSandboxed`, so it runs at the same speed as a core module. Compare it with the live core function. See [pr-10131/missing-benchmark-core.js](pr-10131/missing-benchmark-core.js).
4. Add a `test-*-benchmark.js` wrapper like [pr-10131/test-missing-benchmark.js](pr-10131/test-missing-benchmark.js). [tiddlywiki.files](tiddlywiki.files) loads files with these two name patterns from all subfolders.
5. Give the PR the measured numbers and the command that produced them, and link the PR from the benchmark header.

## Gotchas

- Browser Jasmine does not reliably support `beforeAll`: run the benchmark inside its `it()` block, so it only runs when its spec is selected.
- Browsers can round `performance.now()` to 1 ms: time several iterations per sample.
- Use a seeded random generator, so every run builds the same wiki.
- A wiki built for Node and one filled in the browser must get identical tiddlers, or the numbers are not comparable.
- Inside the test suite the timings vary more than with `run-benchmark.js`, so the wrappers do not assert speed.
