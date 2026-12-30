/*\
title: test-tag-indexer.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that the TagIndexer applies changes incrementally instead of rescanning
the store. The resulting membership and ordering are covered by the wiki tests
in data/indexers.

\*/

"use strict";

describe("TagIndexer invalidation", function() {

	// Build a wiki with the TagIndexer active and wrap the sub-indexer used by
	// getTiddlersWithTag so we can count how often it rebuilds.
	function setup() {
		var wiki = new $tw.Wiki();
		if(!wiki.getIndexer("TagIndexer")) {
			wiki.addIndexersToWiki();
		}
		wiki.addTiddler({title: "A", text: "a", tags: ["myTag"]});
		wiki.addTiddler({title: "B", text: "b", tags: ["myTag"]});
		wiki.addTiddler({title: "C", text: "c", tags: ["other"]});
		// "myTag" is also a real tiddler whose list field orders its members
		wiki.addTiddler({title: "myTag", text: "", list: "B A"});

		var indexer = wiki.getIndexer("TagIndexer");
		expect(indexer).toBeTruthy();
		var sub = indexer.subIndexers[3]; // eachShadowPlusTiddlers, used by getTiddlersWithTag

		// Prime, then start counting rebuilds
		wiki.getTiddlersWithTag("myTag");
		var counter = {count: 0};
		var orig = sub.rebuild;
		sub.rebuild = function() {
			counter.count++;
			return orig.apply(this, arguments);
		};
		return {wiki: wiki, rebuilds: counter};
	}

	it("does NOT rebuild when a tagged tiddler's non-tag field changes", function() {
		var env = setup();
		// Edit only the text of a tagged tiddler (the hot keystroke path)
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("A"), {text: "a changed"}));
		env.wiki.getTiddlersWithTag("myTag");
		expect(env.rebuilds.count).toBe(0);
		// And the result is still correct
		expect(env.wiki.getTiddlersWithTag("myTag").join(",")).toBe("B,A");
	});

	it("updates membership without rebuilding when a tiddler's tags change", function() {
		var env = setup();
		// C joins myTag
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("C"), {tags: ["myTag"]}));
		expect(env.wiki.getTiddlersWithTag("myTag").indexOf("C")).not.toBe(-1);
		expect(env.rebuilds.count).toBe(0);
	});

	it("updates ordering without rebuilding when a tag-target's list field changes", function() {
		var env = setup();
		// Reverse the ordering of myTag's members
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("myTag"), {list: "A B"}));
		expect(env.wiki.getTiddlersWithTag("myTag").join(",")).toBe("A,B");
		expect(env.rebuilds.count).toBe(0);
	});

	it("updates ordering when a member's list-before or list-after changes", function() {
		var env = setup();
		env.wiki.addTiddler({title: "D", tags: ["other"]});
		expect(env.wiki.getTiddlersWithTag("other").join(",")).toBe("C,D");
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("D"), {"list-before": "C"}));
		expect(env.wiki.getTiddlersWithTag("other").join(",")).toBe("D,C");
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("D"), {"list-before": undefined}));
		expect(env.wiki.getTiddlersWithTag("other").join(",")).toBe("C,D");
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("C"), {"list-after": "D"}));
		expect(env.wiki.getTiddlersWithTag("other").join(",")).toBe("D,C");
	});

	it("updates membership when a tagged tiddler is deleted", function() {
		var env = setup();
		env.wiki.deleteTiddler("A");
		expect(env.wiki.getTiddlersWithTag("myTag").join(",")).toBe("B");
		expect(env.rebuilds.count).toBe(0);
	});

	it("only re-sorts the tags that a change can affect", function() {
		var env = setup();
		env.wiki.getTiddlersWithTag("other");
		var sortSpy = spyOn(env.wiki,"sortByList").and.callThrough();
		// The story list has a list field but is not a tag
		env.wiki.addTiddler({title: "$:/StoryList", list: "A"});
		env.wiki.getTiddlersWithTag("myTag");
		env.wiki.getTiddlersWithTag("other");
		expect(sortSpy).not.toHaveBeenCalled();
		env.wiki.addTiddler({title: "D", tags: ["other"]});
		env.wiki.getTiddlersWithTag("myTag");
		expect(sortSpy).not.toHaveBeenCalled();
		expect(env.wiki.getTiddlersWithTag("other")).toEqual(["C","D"]);
		expect(env.rebuilds.count).toBe(0);
	});

	it("follows a tiddler that starts or stops overriding a shadow with the same tags", function() {
		var wiki = new $tw.Wiki({enableIndexers: ["TagIndexer"]}),
			tiddlers = {P: {title: "P", tags: "myTag", text: "shadow"}};
		wiki.addTiddler({title: "$:/plugins/x", type: "application/json", "plugin-type": "plugin", text: JSON.stringify({tiddlers: tiddlers})});
		wiki.readPluginInfo();
		wiki.registerPluginTiddlers("plugin");
		wiki.unpackPluginTiddlers();
		expect(wiki.filterTiddlers("[tag[myTag]]")).toEqual([]);
		wiki.addTiddler({title: "P", tags: "myTag", text: "override"});
		expect(wiki.filterTiddlers("[tag[myTag]]")).toEqual(["P"]);
		wiki.deleteTiddler("P");
		expect(wiki.filterTiddlers("[tag[myTag]]")).toEqual([]);
	});

	it("does not re-sort the tags that a retagged tiddler keeps", function() {
		var env = setup();
		env.wiki.getTiddlersWithTag("other");
		var sortSpy = spyOn(env.wiki,"sortByList").and.callThrough();
		env.wiki.addTiddler(new $tw.Tiddler(env.wiki.getTiddler("A"), {tags: ["myTag","other"]}));
		expect(env.wiki.getTiddlersWithTag("myTag")).toEqual(["B","A"]);
		expect(sortSpy).not.toHaveBeenCalled();
		expect(env.wiki.getTiddlersWithTag("other")).toEqual(["A","C"]);
		expect(sortSpy).toHaveBeenCalledTimes(1);
	});

});
