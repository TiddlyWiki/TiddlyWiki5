/*\
title: tag-indexer-benchmark-core.js
type: application/javascript
module-type: library

Benchmark of the TagIndexer: what an edit that does not change tags or list costs the next tag lookup.
The reference is the live tag-indexer.js without its "skip when tags and list are unchanged" check, so it rebuilds after every edit.
Without that check in the live code, as on master before #7615, both sides are the same and the times are the baseline.
The change and its measurements: https://github.com/TiddlyWiki/TiddlyWiki5/pull/7615

Usage:
  var results = require("tag-indexer-benchmark-core.js").run($tw);

\*/
"use strict";

var TAG_INDEXER_MODULE = "$:/core/modules/indexers/tag-indexer.js";
var SKIP_CHECK = /\n\tif\(!changed\) \{\n\t\treturn;\n\t\}/;
var SIZES = [1000, 20000, 40000];
var EDIT_CYCLES = 50;	// simulated keystrokes, each followed by a tag lookup
var TAG = "BenchTag";
var TAG_EVERY = 50;	// 1 in 50 tiddlers carries TAG
var DISTINCT_TAGS = 200;	// spread of other tags, so a rebuild scans real data

var now = (typeof performance !== "undefined" && typeof performance.now === "function")
	? performance.now.bind(performance)
	: function() {
		var hr = process.hrtime();
		return hr[0] * 1000 + hr[1] / 1e6;
	};

// The live TagIndexer module without its skip check, loaded like a core module; null if the live code has no skip check
function loadReference($tw) {
	var source = $tw.wiki.getTiddlerText(TAG_INDEXER_MODULE,"");
	if(!SKIP_CHECK.test(source)) {
		return null;
	}
	return $tw.utils.evalSandboxed(source.replace(SKIP_CHECK,""),{exports: {}, $tw: $tw},"reference/tag-indexer.js").TagIndexer;
}

// Describe the time per edit against the reference, e.g. "saves 19.7 ms per edit"; "same" within 5 %
// A ratio would compare a lookup in a kept index with a full rebuild, which says little about the UI
function describeChange(newMs, oldMs) {
	var saved = oldMs - newMs;
	if(Math.abs(saved) <= oldMs * 0.05) {
		return "same";
	}
	return (saved > 0 ? "saves " : "costs ") + Math.abs(saved).toFixed(3) + " ms" + (saved > 0 ? "" : " more") + " per edit";
}

// Build a wiki with all indexers; TagIndexer, if given, replaces the live one
function buildWiki($tw, size, TagIndexer) {
	var applyMethods = $tw.modules.applyMethods,
		wiki;
	if(TagIndexer) {
		$tw.modules.applyMethods = function(moduleType) {
			var methods = applyMethods.apply(this,arguments);
			if(moduleType === "indexer") {
				methods.TagIndexer = TagIndexer;
			}
			return methods;
		};
	}
	wiki = new $tw.Wiki();
	$tw.modules.applyMethods = applyMethods;
	for(var i = 0; i < size; i++) {
		var tags = ["tag" + (i % DISTINCT_TAGS)];
		if(i % TAG_EVERY === 0) {
			tags.push(TAG);
		}
		var fields = {title: "t" + i, text: "body " + i, tags: tags};
		if(i % 7 === 0) {
			fields.list = "t" + ((i + 1) % size) + " t" + ((i + 2) % size);
		}
		wiki.addTiddler(fields);
	}
	return wiki;
}

// Time EDIT_CYCLES edits of a tagged tiddler's text, each followed by a tag lookup; returns ms per cycle and the last lookup
function editAndLookup($tw, wiki) {
	var result;
	wiki.getTiddlersWithTag(TAG);
	var start = now();
	for(var k = 0; k < EDIT_CYCLES; k++) {
		wiki.addTiddler(new $tw.Tiddler(wiki.getTiddler("t0"),{text: "edit " + k}));
		result = wiki.getTiddlersWithTag(TAG);
	}
	return {ms: (now() - start) / EDIT_CYCLES, result: result.join("\n")};
}

/*
Run the benchmark. Returns {correct, cases: [{size, referenceMs, liveMs, change}]}
  $tw - the TiddlyWiki instance (must be booted)
*/
function run($tw) {
	var Reference = loadReference($tw),
		correct = true;
	console.log("\nTagIndexer benchmark: " + (Reference ? "live code vs live code without the skip check" : "the live code has no skip check, both sides are the same"));
	var cases = SIZES.map(function(size) {
		var reference = editAndLookup($tw,buildWiki($tw,size,Reference)),
			live = editAndLookup($tw,buildWiki($tw,size,null));
		if(reference.result !== live.result) {
			correct = false;
		}
		var change = describeChange(live.ms,reference.ms);
		console.log("  " + size + " tiddlers, edit + tag lookup: reference " + reference.ms.toFixed(3) + " ms, live " + live.ms.toFixed(3) + " ms, " + change);
		return {size: size, referenceMs: reference.ms, liveMs: live.ms, change: change};
	});
	return {correct: correct, cases: cases};
}

// Export for Node/TiddlyWiki module system, auto-run for browser console
if(typeof exports !== "undefined") {
	exports.run = run;
} else {
	run($tw);
}
