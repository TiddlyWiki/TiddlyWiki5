/*\
title: test-list-indexer.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that listed[] and is[tag] are not rebuilt after unrelated writes. The
results themselves are covered by data/indexers/ListedAndIsTagEdits.

\*/

"use strict";

describe("Listings and is[tag] indexing", function() {

	function setup() {
		var wiki = new $tw.Wiki();
		wiki.addIndexersToWiki();
		wiki.addTiddler({title: "A", tags: "T", list: "B"});
		wiki.filterTiddlers("B T +[listed[]]");
		wiki.filterTiddlers("T +[is[tag]]");
		return wiki;
	}

	it("does not rebuild after an unrelated write", function() {
		var wiki = setup(),
			buildSpy = spyOn(wiki.getIndexer("ListIndexer"),"buildIndexForField").and.callThrough(),
			tagMapSpy = spyOn(wiki,"getTagMap").and.callThrough();
		wiki.addTiddler({title: "$:/temp/x", text: "x"});
		expect(wiki.filterTiddlers("B +[listed[]]")).toEqual(["A"]);
		expect(wiki.filterTiddlers("T +[is[tag]]")).toEqual(["T"]);
		expect(buildSpy).not.toHaveBeenCalled();
		expect(tagMapSpy).not.toHaveBeenCalled();
	});

});
