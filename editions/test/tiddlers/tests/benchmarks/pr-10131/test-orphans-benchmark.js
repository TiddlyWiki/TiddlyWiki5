/*\
title: test-orphans-benchmark.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Checks that the live getOrphanTitles returns the same titles as the v5.4.1 code.
Timings are logged, not asserted; see orphans-benchmark-core.js.

\*/
"use strict";

describe("getOrphanTitles benchmark", function() {
	// A benchmark takes seconds, so CI skips it; set TW_SKIP_PERF_TESTS to skip it locally too
	var env = (typeof process !== "undefined" && process.env) || {};
	if(env.CI || env.NETLIFY || env.TW_SKIP_PERF_TESTS) {
		it("is skipped", function() {
			pending("CI, NETLIFY or TW_SKIP_PERF_TESTS is set");
		});
		return;
	}

	var results = require("orphans-benchmark-core.js").run($tw);

	it("returns the same titles as the v5.4.1 code", function() {
		expect(results.correct).toBe(true);
	});
});
