/*\
title: test-filesystempaths.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the folder map behind [<title>tiddlerfilepath:conflict[]], which reports an
existing folder that differs from the computed one only in letter case.

Reproduce it by hand in the F12 console of a wiki that has the filesystempaths
plugin, such as editions/test. A new $tw.Wiki() leaves the open wiki untouched:

	var wiki = new $tw.Wiki();
	wiki.addTiddler({title: "$:/config/FileSystemPaths", text: "[tag[Lower]addprefix[howtos/]]\n[tag[Upper]addprefix[Howtos/]]"});
	wiki.addTiddler({title: "A", tags: "Lower"});
	wiki.addTiddler({title: "B", tags: "Upper"});
	wiki.filterTiddlers("B +[tiddlerfilepath:conflict[]]");    // expected: ["howtos"]
	wiki.addTiddler({title: "A", tags: "Upper"});
	wiki.filterTiddlers("B +[tiddlerfilepath:conflict[]]");    // expected: []

\*/

"use strict";

describe("tiddlerfilepath:conflict", function() {

	var wiki;

	function conflict() {
		return wiki.filterTiddlers("B +[tiddlerfilepath:conflict[]]");
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddler({title: "$:/config/FileSystemPaths", text: "[tag[Lower]addprefix[howtos/]]\n[tag[Upper]addprefix[Howtos/]]"});
		wiki.addTiddler({title: "A", tags: "Lower"});
		wiki.addTiddler({title: "B", tags: "Upper"});
	});

	// Must be correct in the same tick, before any change event is sent.
	// By hand: the recipe above, with each change below in place of its last addTiddler.
	it("should follow every change of a saved tiddler", function() {
		expect(conflict()).toEqual(["howtos"]);
		wiki.addTiddler({title: "A", tags: "Upper"});
		expect(conflict()).toEqual([]);
		wiki.addTiddler({title: "C", tags: "Lower"});
		expect(conflict()).toEqual(["howtos"]);
		wiki.deleteTiddler("C");
		expect(conflict()).toEqual([]);
		wiki.addTiddler({title: "$:/config/FileSystemPaths", text: "[match[A]addprefix[HOWTOS/]]\n[tag[Upper]addprefix[Howtos/]]"});
		expect(conflict()).toEqual(["HOWTOS"]);
	});

	// Each key press writes a draft or a state tiddler, so a rebuild there makes typing slow.
	// By hand: in tw5.com, run this line twice. Expected: a few milliseconds the second time, not hundreds.
	//   $tw.wiki.addTiddler({title: "$:/temp/x"}); console.time("c"); $tw.wiki.filterTiddlers("HelloThere +[tiddlerfilepath:conflict[]]"); console.timeEnd("c");
	it("should not compute all paths again while typing", function() {
		conflict();
		var computed = spyOn($tw.utils,"sanitizeTiddlerFilepath").and.callThrough();
		[
			{title: "Draft of 'A'", "draft.of": "A", "draft.title": "A", text: "x"},
			{title: "$:/state/tab-1", text: "x"},
			{title: "$:/temp/search", text: "x"}
		].forEach(function(fields) {
			computed.calls.reset();
			wiki.addTiddler(fields);
			expect(conflict()).toEqual(["howtos"]);
			// Only the path of B itself
			expect(computed.calls.count()).toBe(1);
		});
	});
});
