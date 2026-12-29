/*\
title: linkedlist-benchmark-core.js
type: application/javascript
module-type: library

Benchmark of LinkedList.pushTop into an empty list, as filterTiddlers does for every filter result, of operators like backlinks[] that read such a list with each(), and of the run prefixes that refill it.
The reference is the live linkedlist.js without its empty-list fast paths, so both sides run the same code otherwise.
Without the fast paths in the live code, as on master before #10133, both sides are the same and the times are the baseline.
The change and its measurements: https://github.com/TiddlyWiki/TiddlyWiki5/pull/10133

Usage:
  var results = require("linkedlist-benchmark-core.js").run($tw);

\*/
"use strict";

var LINKEDLIST_MODULE = "$:/core/modules/utils/linkedlist.js";
// The empty-list fast paths of pushTop and push: an if block that calls _linkAllIntoEmpty and returns
var FAST_PATHS = /\n\t+if\(this\.length === 0 && [^\n]*_linkAllIntoEmpty\(this,\w+\)\) \{\n\t+return[^\n]*\n\t+\}/g;
var TITLE_COUNT = 10000;
var ROWS = 200;	// per-title filter calls
var LINKER_COUNT = 5000;	// tiddlers that link to Target
var WARMUP_RUNS = 2;
var BENCHMARK_RUNS = 5;

var now = (typeof performance !== "undefined" && typeof performance.now === "function")
	? performance.now.bind(performance)
	: function() {
		var hr = process.hrtime();
		return hr[0] * 1000 + hr[1] / 1e6;
	};

// The live LinkedList module with the fast paths removed, loaded like a core module; null if the live code has none
function loadReference($tw) {
	var source = $tw.wiki.getTiddlerText(LINKEDLIST_MODULE,"");
	if(!source.match(FAST_PATHS)) {
		return null;
	}
	return $tw.utils.evalSandboxed(source.replace(FAST_PATHS,""),{exports: {}, $tw: $tw},"reference/linkedlist.js").LinkedList;
}

// Describe a time against the reference, e.g. "1.7x faster" or "1.2x slower"; "same" within 5 %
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

function median(fn) {
	var r, times = [];
	for(r = 0; r < WARMUP_RUNS; r++) {
		fn();
	}
	for(r = 0; r < BENCHMARK_RUNS; r++) {
		var start = now();
		fn();
		times.push(now() - start);
	}
	times.sort(function(a,b) { return a - b; });
	return times[Math.floor(times.length / 2)];
}

function buildWiki($tw) {
	// A normal wiki with indexers, so tag lookups are cheap and the LinkedList cost shows
	var wiki = new $tw.Wiki(),
		i;
	for(i = 0; i < TITLE_COUNT; i++) {
		wiki.addTiddler({title: "other " + i, tags: "Other"});
	}
	for(i = 0; i < ROWS; i++) {
		wiki.addTiddler({title: "row " + i, text: "[[Small]]"});
	}
	// Operators like backlinks[] return their LinkedList through makeTiddlerIterator, which reads it with each()
	for(i = 0; i < LINKER_COUNT; i++) {
		wiki.addTiddler({title: "linker " + i, text: "[[Target]]"});
	}
	wiki.addTiddler({title: "ExclOther", text: "[all[tiddlers]tag[Other]]"});
	wiki.addTiddler({title: "CascadeRules", text: "[suffix[7]addprefix[seven ]]\n[addsuffix[!]]"});
	return wiki;
}

/*
Run the benchmark. Returns {correct, cases: [{name, referenceMs, liveMs, change}]}
  $tw - the TiddlyWiki instance (must be booted)
*/
function run($tw) {
	var Live = $tw.utils.LinkedList,
		Reference = loadReference($tw) || Live,
		wiki = buildWiki($tw),
		titles = wiki.getTiddlersWithTag("Other"),
		cases = [
			{name: "pushTop " + TITLE_COUNT + " titles + toArray", fn: function() {
				var list = new $tw.utils.LinkedList();
				list.pushTop(titles);
				return list.toArray();
			}},
			{name: "[all[tiddlers]tag[Other]]", fn: function() {
				return wiki.filterTiddlers("[all[tiddlers]tag[Other]]");
			}},
			{name: "per title x" + ROWS + ": :filter[subfilter{ExclOther}]", fn: function() {
				return wiki.filterTiddlers("[prefix[row ]] :filter[subfilter{ExclOther}]");
			}},
			{name: "[[Target]backlinks[]] (" + LINKER_COUNT + " backlinks)", fn: function() {
				return wiki.filterTiddlers("[[Target]backlinks[]]");
			}},
			{name: "per title x" + ROWS + ": :filter[[Small]backlinks[]limit[1]]", fn: function() {
				return wiki.filterTiddlers("[prefix[row ]] :filter[[Small]backlinks[]limit[1]]");
			}},
			// Run prefixes that clear the list and refill it with their output
			{name: "[all[tiddlers]tag[Other]] :intersection[all[tiddlers]tag[Other]]", fn: function() {
				return wiki.filterTiddlers("[all[tiddlers]tag[Other]] :intersection[all[tiddlers]tag[Other]]");
			}},
			{name: "[all[tiddlers]tag[Other]] :sort[get[title]]", fn: function() {
				return wiki.filterTiddlers("[all[tiddlers]tag[Other]] :sort[get[title]]");
			}},
			{name: "[all[tiddlers]tag[Other]] :map[addsuffix[!]]", fn: function() {
				return wiki.filterTiddlers("[all[tiddlers]tag[Other]] :map[addsuffix[!]]");
			}},
			{name: "[all[tiddlers]tag[Other]] :cascade[{CascadeRules}splitregexp[\\n]]", fn: function() {
				return wiki.filterTiddlers("[all[tiddlers]tag[Other]] :cascade[{CascadeRules}splitregexp[\\n]]");
			}}
		],
		correct = true;
	console.log("\nLinkedList benchmark: " + (Reference === Live ? "the live code has no fast path, both sides are the same" : "live code vs live code without the fast path"));
	var results = cases.map(function(c) {
		// filterTiddlers creates its lists through $tw.utils.LinkedList, so swapping it switches the whole filter
		$tw.utils.LinkedList = Reference;
		var referenceResult = c.fn().join("\n"),
			referenceMs = median(c.fn);
		$tw.utils.LinkedList = Live;
		var liveResult = c.fn().join("\n"),
			liveMs = median(c.fn);
		if(referenceResult !== liveResult) {
			correct = false;
		}
		var change = describeChange(liveMs,referenceMs);
		console.log("  " + c.name + ": reference " + referenceMs.toFixed(2) + " ms, live " + liveMs.toFixed(2) + " ms, " + change);
		return {name: c.name, referenceMs: referenceMs, liveMs: liveMs, change: change};
	});
	$tw.utils.LinkedList = Live;
	return {correct: correct, cases: results};
}

// Export for Node/TiddlyWiki module system, auto-run for browser console
if(typeof exports !== "undefined") {
	exports.run = run;
} else {
	run($tw);
}
