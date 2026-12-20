/*\
title: test-finddraft-benchmark.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Checks that the live findDraft returns the same drafts as the v5.4.1 code.
Timings are logged, not asserted; see finddraft-benchmark-core.js.

\*/
"use strict";

describe("findDraft benchmark", function() {
	// A benchmark takes seconds, so CI skips it; set TW_SKIP_PERF_TESTS to skip it locally too
	var env = (typeof process !== "undefined" && process.env) || {};
	if(env.CI || env.NETLIFY || env.TW_SKIP_PERF_TESTS) {
		it("is skipped", function() {
			pending("CI, NETLIFY or TW_SKIP_PERF_TESTS is set");
		});
		return;
	}

	it("returns the same drafts as the v5.4.1 code", function() {
		var results = require("finddraft-benchmark-core.js").run($tw);
		expect(results.correct).toBe(true);
	});
});
