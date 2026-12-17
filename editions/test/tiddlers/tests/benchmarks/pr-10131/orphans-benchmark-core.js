/*\
title: orphans-benchmark-core.js
type: application/javascript
module-type: library

Benchmark of getOrphanTitles: the v5.4.1 code as a reference against the live core function.
The change and its measurements: https://github.com/TiddlyWiki/TiddlyWiki5/pull/9730

Works in three environments:
  1. Node / TW test suite:  var benchmark = require("orphans-benchmark-core.js");
                            var results = benchmark.run($tw);
  2. Browser console:       paste the whole file — auto-runs, adds tiddlers
                            to the live $tw.wiki so you can inspect them in the UI.

\*/
"use strict";

var now = (typeof performance !== "undefined" && typeof performance.now === "function")
	? performance.now.bind(performance)
	: function() {
		var hr = process.hrtime();
		return hr[0] * 1000 + hr[1] / 1e6;
	};

var TIDDLER_COUNT = 10000;
var LINK_PERCENTAGE = 0.10;       // 10% of tiddlers link to other tiddlers
var NO_LINK_PERCENTAGE = 0.20;    // 20% of tiddlers have no links at all
var MISSING_LINK_PERCENTAGE = 0.10; // 10% of link targets are non-existent tiddlers
var LINKS_PER_TIDDLER_MIN = 1;
var LINKS_PER_TIDDLER_MAX = 5;
var WARMUP_RUNS = 2;
var BENCHMARK_RUNS = 5;
// Run multiple iterations per timed sample to overcome low-resolution browser timers
var ITERATIONS_PER_SAMPLE = 10;

// Seeded PRNG for reproducible benchmarks
function mulberry32(seed) {
	return function() {
		seed |= 0; seed = seed + 0x6D2B79F5 | 0;
		var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}

// getOrphanTitles of core/modules/wiki.js in v5.4.1, kept as the reference
var REFERENCE_SOURCE = `exports.getOrphanTitles = function() {
	var self = this,
		orphans = this.getTiddlers();
	this.forEachTiddler(function(title,tiddler) {
		var links = self.getTiddlerLinks(title);
		$tw.utils.each(links,function(link) {
			var p = orphans.indexOf(link);
			if(p !== -1) {
				orphans.splice(p,1);
			}
		});
	});
	return orphans; // Todo
};`;

// Loaded like a core module, so it runs at the same speed as the live code it is compared with
var reference = null;
function loadReference($tw) {
	return $tw.utils.evalSandboxed(REFERENCE_SOURCE, {exports: {}, $tw: $tw}, "reference/getOrphanTitles.js").getOrphanTitles;
}

function getOrphanTitlesOld(wiki) {
	return reference.call(wiki);
}

// The live core function of the running TiddlyWiki
function getOrphanTitlesNew(wiki) {
	return wiki.getOrphanTitles();
}

// Describe a time against the reference, e.g. "1.8x faster" or "1.2x slower"; "same" within 5 %
function describeChange(newMs, oldMs) {
	var ratio = newMs / oldMs;
	if(ratio > 1.05) {
		return ratio.toFixed(1) + "x slower";
	}
	if(ratio < 1 / 1.05) {
		return (1 / ratio).toFixed(1) + "x faster";
	}
	return "same";
}

/*
Build test tiddlers and add them to a wiki.
  $tw   - the TiddlyWiki instance (must be booted)
  wiki  - (optional) wiki to add tiddlers to. If omitted a fresh
          isolated wiki is created (used by the Node test suite).
          Identical tiddlers are produced in both modes.
*/
function buildWiki($tw, wiki) {
	var random = mulberry32(42);
	var useLiveWiki = !!wiki;
	if(!wiki) {
		wiki = new $tw.Wiki({enableIndexers: []});
		wiki.addIndexersToWiki();
	}
	var allTitles = [];
	var missingTitles = [];
	var t;
	for(t = 0; t < TIDDLER_COUNT; t++) {
		allTitles.push("Tiddler" + t);
	}
	var missingCount = Math.floor(TIDDLER_COUNT * MISSING_LINK_PERCENTAGE);
	for(t = 0; t < missingCount; t++) {
		missingTitles.push("MissingTiddler" + t);
	}
	var allTargets = allTitles.concat(missingTitles);
	var noLinkCount = Math.floor(TIDDLER_COUNT * NO_LINK_PERCENTAGE);
	var linkingCount = Math.floor(TIDDLER_COUNT * LINK_PERCENTAGE);
	var indices = [];
	for(t = 0; t < TIDDLER_COUNT; t++) {
		indices.push(t);
	}
	for(t = indices.length - 1; t > 0; t--) {
		var j = Math.floor(random() * (t + 1));
		var temp = indices[t];
		indices[t] = indices[j];
		indices[j] = temp;
	}
	var noLinkSet = Object.create(null);
	for(t = 0; t < noLinkCount; t++) {
		noLinkSet[indices[t]] = true;
	}
	var linkingSet = Object.create(null);
	for(t = noLinkCount; t < noLinkCount + linkingCount; t++) {
		linkingSet[indices[t]] = true;
	}
	for(t = 0; t < TIDDLER_COUNT; t++) {
		var text;
		if(noLinkSet[t]) {
			text = "This is tiddler " + t + " with no links.";
		} else if(linkingSet[t]) {
			var numLinks = LINKS_PER_TIDDLER_MIN + Math.floor(random() * (LINKS_PER_TIDDLER_MAX - LINKS_PER_TIDDLER_MIN + 1));
			var links = [];
			for(var l = 0; l < numLinks; l++) {
				var targetIdx = Math.floor(random() * allTargets.length);
				links.push("[[" + allTargets[targetIdx] + "]]");
			}
			text = "Tiddler " + t + " links to " + links.join(" and ");
		} else {
			text = "Content of tiddler " + t + ".";
		}
		var fields = {
			title: allTitles[t],
			text: text
		};
		if(useLiveWiki) {
			wiki.addTiddler(new $tw.Tiddler(fields));
		} else {
			wiki.addTiddler(fields);
		}
	}
	return { wiki: wiki, allTitles: allTitles, missingTitles: missingTitles };
}

function benchmarkFn(fn, label) {
	var r, i;
	for(r = 0; r < WARMUP_RUNS; r++) {
		fn();
	}
	var times = [];
	var result;
	for(r = 0; r < BENCHMARK_RUNS; r++) {
		var start = now();
		for(i = 0; i < ITERATIONS_PER_SAMPLE; i++) {
			result = fn();
		}
		var end = now();
		times.push((end - start) / ITERATIONS_PER_SAMPLE);
	}
	times.sort(function(a, b) { return a - b; });
	var median = times[Math.floor(times.length / 2)];
	var avg = times.reduce(function(s, v) { return s + v; }, 0) / times.length;
	var min = times[0];
	var max = times[times.length - 1];
	console.log("  " + label + ": median=" + median.toFixed(2) + "ms, avg=" + avg.toFixed(2) + "ms, min=" + min.toFixed(2) + "ms, max=" + max.toFixed(2) + "ms");
	return { result: result, median: median, avg: avg, min: min, max: max };
}

/*
Run all benchmarks. Returns an object with results for use by callers.
  $tw  - the TiddlyWiki instance (must be booted)
  wiki - (optional) existing wiki to use instead of creating a fresh one
*/
var run = function($tw, wiki) {
	console.log("\nBuilding wiki with " + TIDDLER_COUNT + " tiddlers...");
	var buildStart = now();
	var data = buildWiki($tw, wiki);
	wiki = data.wiki;
	var buildElapsed = now() - buildStart;
	console.log("Wiki built in " + buildElapsed.toFixed(0) + "ms");
	console.log("  " + TIDDLER_COUNT + " tiddlers, " +
		Math.floor(TIDDLER_COUNT * LINK_PERCENTAGE) + " linking, " +
		Math.floor(TIDDLER_COUNT * NO_LINK_PERCENTAGE) + " with no links, " +
		data.missingTitles.length + " missing targets");

	reference = loadReference($tw);

	// Correctness
	var oldResult = getOrphanTitlesOld(wiki);
	var newResult = getOrphanTitlesNew(wiki);
	var oldSorted = oldResult.slice().sort();
	var newSorted = newResult.slice().sort();
	var correct = JSON.stringify(oldSorted) === JSON.stringify(newSorted);

	// Performance
	console.log("\n  getOrphanTitles benchmark (" + BENCHMARK_RUNS + " runs, " + WARMUP_RUNS + " warmup, " + ITERATIONS_PER_SAMPLE + " iter/sample):");
	var oldBench = benchmarkFn(function() { return getOrphanTitlesOld(wiki); }, "reference (v5.4.1 code)");
	var newBench = benchmarkFn(function() { return getOrphanTitlesNew(wiki); }, "current core           ");
	var speedup = oldBench.median / newBench.median;
	console.log("  Current core vs reference: " + describeChange(newBench.median, oldBench.median));

	return {
		correct: correct,
		orphanCount: oldResult.length,
		tiddlerCount: TIDDLER_COUNT,
		oldMedian: oldBench.median,
		newMedian: newBench.median,
		speedup: speedup
	};
};

// --- Module exports (Node / TW test suite) or auto-run (browser console) ---
if(typeof module !== "undefined" && module.exports) {
	exports.run = run;
	exports.buildWiki = buildWiki;
} else if(typeof $tw !== "undefined") {
	// Browser console: add tiddlers to live wiki, then run benchmark
	console.log("Adding " + TIDDLER_COUNT + " tiddlers to live wiki...");
	run($tw, $tw.wiki);
}
