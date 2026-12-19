/*\
title: test-linkedlist-benchmark.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Checks that LinkedList with its empty-list fast path gives the same filter results as without it.
Timings are logged, not asserted; see linkedlist-benchmark-core.js.

\*/
"use strict";

describe("LinkedList benchmark", function() {
	// A benchmark takes seconds, so CI skips it; set TW_SKIP_PERF_TESTS to skip it locally too
	var env = (typeof process !== "undefined" && process.env) || {};
	if(env.CI || env.NETLIFY || env.TW_SKIP_PERF_TESTS) {
		it("is skipped", function() {
			pending("CI, NETLIFY or TW_SKIP_PERF_TESTS is set");
		});
		return;
	}

	var results = require("linkedlist-benchmark-core.js").run($tw);

	it("returns the same results with and without the fast path", function() {
		expect(results.correct).toBe(true);
	});
});
