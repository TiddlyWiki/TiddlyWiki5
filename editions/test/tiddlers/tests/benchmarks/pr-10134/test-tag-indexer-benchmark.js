/*\
title: test-tag-indexer-benchmark.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Checks that the TagIndexer returns the same tagged tiddlers with and without its skip check.
Timings are logged, not asserted; see tag-indexer-benchmark-core.js.

\*/
"use strict";

describe("TagIndexer benchmark", function() {
	// A benchmark takes seconds, so CI skips it; set TW_SKIP_PERF_TESTS to skip it locally too
	var env = (typeof process !== "undefined" && process.env) || {};
	if(env.CI || env.NETLIFY || env.TW_SKIP_PERF_TESTS) {
		it("is skipped", function() {
			pending("CI, NETLIFY or TW_SKIP_PERF_TESTS is set");
		});
		return;
	}

	var results = require("tag-indexer-benchmark-core.js").run($tw);

	it("returns the same tagged tiddlers with and without the skip check", function() {
		expect(results.correct).toBe(true);
	});
});
