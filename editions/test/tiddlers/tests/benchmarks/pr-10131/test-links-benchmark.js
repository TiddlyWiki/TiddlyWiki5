/*\
title: test-links-benchmark.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Checks that the live getTiddlerBacklinks returns the same backlinks as the v5.4.1 code.
Timings are logged, not asserted; see links-benchmark-core.js.

\*/
"use strict";

describe("getTiddlerBacklinks benchmark", function() {
	// A benchmark takes seconds, so CI skips it; set TW_SKIP_PERF_TESTS to skip it locally too
	var env = (typeof process !== "undefined" && process.env) || {};
	if(env.CI || env.NETLIFY || env.TW_SKIP_PERF_TESTS) {
		it("is skipped", function() {
			pending("CI, NETLIFY or TW_SKIP_PERF_TESTS is set");
		});
		return;
	}

	it("returns the same backlinks as the v5.4.1 code", function() {
		var results = require("links-benchmark-core.js").run($tw);
		expect(results.correct).toBe(true);
	});
});
