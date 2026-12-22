/*\
title: test-checkbox-filter.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for the checkbox filter operator, which reads checkboxes from the
parse tree of each input tiddler.

\*/

/*jslint node: true, browser: true */
/*global $tw: false */
"use strict";

describe("Checkbox filter operator", function() {

	function setupWiki() {
		const wiki = new $tw.Wiki();
		wiki.addTiddler({title: "HasUnchecked",   text: "* [ ] Task A\n* [ ] Task B"});
		wiki.addTiddler({title: "HasChecked",     text: "* [x] Done"});
		wiki.addTiddler({title: "HasUpperChecked",text: "* [X] Also done"});
		wiki.addTiddler({title: "HasBoth",        text: "* [ ] Todo\n* [x] Done"});
		wiki.addTiddler({title: "HasNone",        text: "Just text, no checkboxes"});
		wiki.addTiddler({title: "EmptyText",      text: ""});
		return wiki;
	}

	function runTests(wiki) {

		it("checkbox[] returns titles that contain any checkbox", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]checkbox[]]").sort();
			expect(result).toEqual(["HasBoth","HasChecked","HasUnchecked","HasUpperChecked"].sort());
		});

		it("checkbox[checked] returns titles with at least one checked checkbox", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]checkbox[checked]]").sort();
			expect(result).toEqual(["HasBoth","HasChecked","HasUpperChecked"].sort());
		});

		it("checkbox[unchecked] returns titles with at least one unchecked checkbox", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]]").sort();
			expect(result).toEqual(["HasBoth","HasUnchecked"].sort());
		});

		it("!checkbox[] returns titles with no checkboxes", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]!checkbox[]]").sort();
			expect(result).toEqual(["EmptyText","HasNone"].sort());
		});

		it("!checkbox[checked] returns titles with no checked checkboxes", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]!checkbox[checked]]").sort();
			expect(result).toEqual(["EmptyText","HasNone","HasUnchecked"].sort());
		});

		it("!checkbox[unchecked] returns titles with no unchecked checkboxes", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]!checkbox[unchecked]]").sort();
			expect(result).toEqual(["EmptyText","HasChecked","HasNone","HasUpperChecked"].sort());
		});

		it("checkbox[] returns empty list when no tiddlers match", function() {
			const emptyWiki = new $tw.Wiki();
			emptyWiki.addTiddler({title: "PlainText", text: "nothing here"});
			const result = emptyWiki.filterTiddlers("[all[tiddlers]checkbox[]]");
			expect(result).toEqual([]);
		});

		it("works when composed with other operators", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]prefix[Has]]").sort();
			expect(result).toEqual(["HasBoth","HasUnchecked"].sort());
		});

		it("treats [X] (uppercase) as checked", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]checkbox[checked]]");
			expect(result.indexOf("HasUpperChecked")).not.toBe(-1);
		});

		it("does not treat [X] (uppercase) as unchecked", function() {
			const result = wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]]");
			expect(result.indexOf("HasUpperChecked")).toBe(-1);
		});

		it("does not match [[WikiLinks]] as checkboxes", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "WithLinks", text: "[[LinkTarget]] and [[Another]]"});
			const result = w.filterTiddlers("[all[tiddlers]checkbox[]]");
			expect(result).toEqual([]);
		});

		// ── :text suffix tests ───────────────────────────────────────────────

		it("checkbox:text[] returns the text of every checkbox item", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "Tasks", text: "* [ ] Buy milk\n* [x] Write code\n* [ ] Ship feature"});
			const result = w.filterTiddlers("[all[tiddlers]checkbox:text[]]").sort();
			expect(result).toEqual(["Buy milk","Ship feature","Write code"].sort());
		});

		it("checkbox:text[checked] returns text of checked items only", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "Tasks", text: "* [ ] Buy milk\n* [x] Write code\n* [X] Also done"});
			const result = w.filterTiddlers("[all[tiddlers]checkbox:text[checked]]").sort();
			expect(result).toEqual(["Also done","Write code"].sort());
		});

		it("checkbox:text[unchecked] returns text of unchecked items only", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "Tasks", text: "* [ ] Buy milk\n* [x] Write code\n* [ ] Ship feature"});
			const result = w.filterTiddlers("[all[tiddlers]checkbox:text[unchecked]]").sort();
			expect(result).toEqual(["Buy milk","Ship feature"].sort());
		});

		it("checkbox:text[] returns items from multiple tiddlers flattened", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "Work",  text: "[ ] Review PR"});
			w.addTiddler({title: "Home",  text: "[ ] Buy groceries"});
			const result = w.filterTiddlers("[all[tiddlers]checkbox:text[unchecked]]").sort();
			expect(result).toEqual(["Buy groceries","Review PR"].sort());
		});

		it("checkbox:text[] strips leading/trailing whitespace from item text", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "T", text: "[ ]   Spaced item   "});
			const result = w.filterTiddlers("[all[tiddlers]checkbox:text[]]");
			expect(result).toEqual(["Spaced item"]);
		});

		it("checkbox:text[] returns empty array when there are no matching checkboxes", function() {
			const w = new $tw.Wiki();
			w.addTiddler({title: "T", text: "[x] Done"});
			const result = w.filterTiddlers("[all[tiddlers]checkbox:text[unchecked]]");
			expect(result).toEqual([]);
		});

		it("results follow a modified tiddler", function() {
			// Start with an unchecked checkbox
			wiki.addTiddler({title: "MutableTask", text: "[ ] pending"});
			let result = wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]]");
			expect(result.indexOf("MutableTask")).not.toBe(-1);

			// Simulate checking it
			wiki.addTiddler({title: "MutableTask", text: "[x] done"});
			result = wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]]");
			expect(result.indexOf("MutableTask")).toBe(-1);
			result = wiki.filterTiddlers("[all[tiddlers]checkbox[checked]]");
			expect(result.indexOf("MutableTask")).not.toBe(-1);

			// Remove checkboxes entirely
			wiki.addTiddler({title: "MutableTask", text: "no more checkboxes"});
			result = wiki.filterTiddlers("[all[tiddlers]checkbox[]]");
			expect(result.indexOf("MutableTask")).toBe(-1);

			// Clean up
			wiki.deleteTiddler("MutableTask");
		});

		it("results follow a deleted tiddler", function() {
			wiki.addTiddler({title: "TempTask", text: "[ ] temp"});
			let result = wiki.filterTiddlers("[all[tiddlers]checkbox[]]");
			expect(result.indexOf("TempTask")).not.toBe(-1);

			wiki.deleteTiddler("TempTask");
			result = wiki.filterTiddlers("[all[tiddlers]checkbox[]]");
			expect(result.indexOf("TempTask")).toBe(-1);
		});
	}

	runTests(setupWiki());

	describe("matches only checkboxes that render", function() {

		it("finds checkboxes in shadow tiddlers", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({
				title: "$:/plugins/test/checkbox-shadow",
				type: "application/json",
				"plugin-type": "plugin",
				text: JSON.stringify({tiddlers: {"$:/ShadowTasks": {title: "$:/ShadowTasks", text: "* [ ] shadow task"}}})
			});
			wiki.readPluginInfo();
			wiki.registerPluginTiddlers("plugin");
			wiki.unpackPluginTiddlers();
			expect(wiki.filterTiddlers("[all[shadows]checkbox[unchecked]]")).toEqual(["$:/ShadowTasks"]);
		});

		it("ignores filter syntax, mid-line markers and non-wikitext tiddlers", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "FilterText", text: '<$count filter="[{lorem}split[ ]]"/>'});
			wiki.addTiddler({title: "Prose", text: "Use a[x] to index"});
			wiki.addTiddler({title: "Code", type: "application/javascript", text: "[ ] not a task"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[]]")).toEqual([]);
		});

		it("checkbox:text[] does not take its text from the next line", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "Tasks", text: "* [ ]\n* Buy milk"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox:text[]]")).toEqual([]);
		});

		it("checkbox:text[] uses the body offsets of typed WikiText blocks", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "Tasks", text: "[x] before\n\n$$$text/vnd.tiddlywiki\n[ ] task\n[x] done\n$$$\n\n[ ] after"});
			expect(wiki.filterTiddlers("[[Tasks]checkbox:text[]]")).toEqual(["before","task","done","after"]);
			expect(wiki.filterTiddlers("[[Tasks]checkbox:text[checked]]")).toEqual(["before","done"]);
		});

		it("!checkbox:text[checked] returns the text of the unchecked items", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "Tasks", text: "* [ ] Buy milk\n* [x] Write code"});
			expect(wiki.filterTiddlers("[all[tiddlers]!checkbox:text[checked]]")).toEqual(["Buy milk"]);
		});

	});

});
