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

	describe("matching titles", function() {
		const wiki = new $tw.Wiki();
		wiki.addTiddler({title: "HasUnchecked",   text: "* [ ] Task A\n* [ ] Task B"});
		wiki.addTiddler({title: "HasChecked",     text: "* [x] Done"});
		wiki.addTiddler({title: "HasUpperChecked",text: "* [X] Also done"});
		wiki.addTiddler({title: "HasBoth",        text: "* [ ] Todo\n* [x] Done"});
		wiki.addTiddler({title: "HasNone",        text: "Just text, no checkboxes"});
		wiki.addTiddler({title: "EmptyText",      text: ""});

		const cases = [
			["checkbox[]", ["HasBoth","HasChecked","HasUnchecked","HasUpperChecked"]],
			["checkbox[checked]", ["HasBoth","HasChecked","HasUpperChecked"]],
			["checkbox[unchecked]", ["HasBoth","HasUnchecked"]],
			["!checkbox[]", ["EmptyText","HasNone"]],
			["!checkbox[checked]", ["EmptyText","HasNone","HasUnchecked"]],
			["!checkbox[unchecked]", ["EmptyText","HasChecked","HasNone","HasUpperChecked"]],
			["checkbox[unchecked]prefix[Has]", ["HasBoth","HasUnchecked"]]
		];
		for(const [operator,expected] of cases) {
			it(operator, function() {
				expect(wiki.filterTiddlers("[all[tiddlers]" + operator + "]").sort()).toEqual(expected);
			});
		}
	});

	describe("matching items", function() {
		let wiki;
		beforeEach(function() {
			wiki = new $tw.Wiki();
		});

		const cases = [
			["checkbox:text[]", ["Buy milk","Write code","Ship feature","Also done"]],
			["checkbox:text[checked]", ["Write code","Also done"]],
			["checkbox:text[unchecked]", ["Buy milk","Ship feature"]],
			["!checkbox:text[checked]", ["Buy milk","Ship feature"]]
		];
		for(const [operator,expected] of cases) {
			it(operator, function() {
				wiki.addTiddler({title: "Tasks", text: "* [ ] Buy milk\n* [x] Write code\n* [ ] Ship feature\n* [X] Also done"});
				expect(wiki.filterTiddlers("[all[tiddlers]" + operator + "]")).toEqual(expected);
			});
		}

		it("checkbox:text[] returns items from multiple tiddlers flattened", function() {
			wiki.addTiddler({title: "Work", text: "[ ] Review PR"});
			wiki.addTiddler({title: "Home", text: "[ ] Buy groceries"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox:text[unchecked]]").sort()).toEqual(["Buy groceries","Review PR"]);
		});

		it("checkbox:text[] strips leading/trailing whitespace from item text", function() {
			wiki.addTiddler({title: "T", text: "[ ]   Spaced item   "});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox:text[]]")).toEqual(["Spaced item"]);
		});

		it("checkbox:text[] returns empty array when there are no matching checkboxes", function() {
			wiki.addTiddler({title: "T", text: "[x] Done"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox:text[unchecked]]")).toEqual([]);
		});

		it("results follow a modified tiddler", function() {
			wiki.addTiddler({title: "MutableTask", text: "[ ] pending"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]]")).toEqual(["MutableTask"]);

			wiki.addTiddler({title: "MutableTask", text: "[x] done"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[unchecked]]")).toEqual([]);
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[checked]]")).toEqual(["MutableTask"]);

			wiki.addTiddler({title: "MutableTask", text: "no more checkboxes"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[]]")).toEqual([]);
		});

		it("results follow a deleted tiddler", function() {
			wiki.addTiddler({title: "TempTask", text: "[ ] temp"});
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[]]")).toEqual(["TempTask"]);

			wiki.deleteTiddler("TempTask");
			expect(wiki.filterTiddlers("[all[tiddlers]checkbox[]]")).toEqual([]);
		});
	});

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

		it("ignores plain text, wiki links, filter syntax, mid-line markers and non-wikitext tiddlers", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "PlainText", text: "nothing here"});
			wiki.addTiddler({title: "WithLinks", text: "[[LinkTarget]] and [[Another]]"});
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

	});

});
