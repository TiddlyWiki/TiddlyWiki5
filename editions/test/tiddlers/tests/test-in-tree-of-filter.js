/*\
title: test-in-tree-of-filter.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the in-tree-of filter operator.

\*/

"use strict";

describe("in-tree-of filter operator tests", () => {

	["unsorted","ascending","descending"].forEach((order) => {
		describe("With tiddlers in " + order + " order", () => {
			describe("With no indexers", () => {
				runTests(setupWiki(order,{enableIndexers: []}));
			});
			describe("With all indexers", () => {
				runTests(setupWiki(order));
			});
		});
	});

	function setupWiki(order,wikiOptions) {
		const wiki = new $tw.Wiki(wikiOptions);
		const shadowTiddlers = {
			tiddlers: {
				"$:/TiddlerFive": {
					title: "$:/TiddlerFive",
					tags: ["two"]
				},
				"TiddlerSeventh": {
					title: "TiddlerSeventh",
					tags: ["one"]
				},
				"Tiddler8": {
					title: "Tiddler8",
					tags: ["one"]
				}
			}
		};
		const tiddlers = [{
			title: "$:/ShadowPlugin",
			text: JSON.stringify(shadowTiddlers),
			"plugin-type": "plugin",
			type: "application/json"
		},{
			title: "TiddlerOne",
			tags: ["one"]
		},{
			title: "ChildOfTiddlerOne",
			tags: ["TiddlerOne"]
		},{
			title: "$:/TiddlerTwo",
			tags: ["two"]
		},{
			title: "Tiddler Three",
			tags: ["one","two"]
		},{
			title: "a fourth tiddler",
			tags: []
		},{
			title: "one"
		}];
		if(order !== "unsorted") {
			const compare = $tw.utils.makeCompareFunction("string",{invert: order === "descending"});
			tiddlers.sort((a,b) => compare(a.title,b.title));
		}
		wiki.addTiddlers(tiddlers);
		wiki.readPluginInfo();
		wiki.registerPluginTiddlers("plugin");
		wiki.unpackPluginTiddlers();
		wiki.addIndexersToWiki();
		return wiki;
	}

	function runTests(wiki) {
		it("should handle basic tag-tree checks", () => {
			expect(wiki.filterTiddlers("[[TiddlerOne]in-tree-of[one]]").join(",")).toBe("TiddlerOne");
			expect(wiki.filterTiddlers("[[Tiddler Three]in-tree-of[one]]").join(",")).toBe("Tiddler Three");
			expect(wiki.filterTiddlers("[[Tiddler8]in-tree-of[one]]").join(",")).toBe("Tiddler8");
			expect(wiki.filterTiddlers("[[TiddlerSeventh]in-tree-of[one]]").join(",")).toBe("TiddlerSeventh");
		});

		it("should return empty for tiddlers not in the tree", () => {
			expect(wiki.filterTiddlers("[[$:/TiddlerTwo]in-tree-of[one]]").join(",")).toBe("");
			expect(wiki.filterTiddlers("[[a fourth tiddler]in-tree-of[one]]").join(",")).toBe("");
		});

		it("should handle multiple tiddlers at once", () => {
			expect(wiki.filterTiddlers("[[TiddlerOne]] [[Tiddler8]] [[$:/TiddlerTwo]] +[in-tree-of[one]sort[title]]").join(",")).toBe("Tiddler8,TiddlerOne");
		});

		it("should work with different root tags", () => {
			expect(wiki.filterTiddlers("[[$:/TiddlerTwo]in-tree-of[two]]").join(",")).toBe("$:/TiddlerTwo");
			expect(wiki.filterTiddlers("[[Tiddler Three]in-tree-of[two]]").join(",")).toBe("Tiddler Three");
		});

		it("should handle negation with ! prefix", () => {
			expect(wiki.filterTiddlers("[[TiddlerOne]!in-tree-of[one]]").join(",")).toBe("");
			expect(wiki.filterTiddlers("[[$:/TiddlerTwo]!in-tree-of[one]]").join(",")).toBe("$:/TiddlerTwo");
			expect(wiki.filterTiddlers("[[TiddlerOne]] [[$:/TiddlerTwo]] [[a fourth tiddler]] +[!in-tree-of[one]sort[title]]").join(",")).toBe("$:/TiddlerTwo,a fourth tiddler");
		});

		it("should handle inclusive suffix", () => {
			expect(wiki.filterTiddlers("[[one]in-tree-of[one]]").join(",")).toBe("");
			expect(wiki.filterTiddlers("[[one]in-tree-of:inclusive[one]]").join(",")).toBe("one");
			expect(wiki.filterTiddlers("[[one]] [[TiddlerOne]] [[Tiddler8]] +[in-tree-of:inclusive[one]sort[title]]").join(",")).toBe("one,Tiddler8,TiddlerOne");
		});

		it("should work correctly with non-shadow tiddlers only", () => {
			expect(wiki.filterTiddlers("[!is[shadow]in-tree-of[one]sort[title]]").join(",")).toBe("ChildOfTiddlerOne,Tiddler Three,TiddlerOne");
			expect(wiki.filterTiddlers("[!is[shadow]!in-tree-of[one]sort[title]]").join(",")).toBe("$:/ShadowPlugin,$:/TiddlerTwo,a fourth tiddler,one");
		});

		it("should return empty for non-existent root tags", () => {
			expect(wiki.filterTiddlers("[[TiddlerOne]in-tree-of[NonExistentTag]]").join(",")).toBe("");
		});

		it("should handle multi-level descendants", () => {
			expect(wiki.filterTiddlers("[[ChildOfTiddlerOne]in-tree-of[one]]").join(",")).toBe("ChildOfTiddlerOne");
			expect(wiki.filterTiddlers("[[TiddlerOne]] [[ChildOfTiddlerOne]] [[$:/TiddlerTwo]] +[in-tree-of[one]sort[title]]").join(",")).toBe("ChildOfTiddlerOne,TiddlerOne");
			expect(wiki.filterTiddlers("[in-tree-of[one]sort[title]]").join(",")).toBe("ChildOfTiddlerOne,Tiddler Three,TiddlerOne");
			expect(wiki.filterTiddlers("[all[shadows+tiddlers]in-tree-of[one]sort[title]]").join(",")).toBe("ChildOfTiddlerOne,Tiddler Three,Tiddler8,TiddlerOne,TiddlerSeventh");
		});

		it("should handle a non-existent single input tiddler", () => {
			expect(wiki.filterTiddlers("[[NonExistentTiddler]in-tree-of[one]]").join(",")).toBe("");
			expect(wiki.filterTiddlers("[[NonExistentTiddler]!in-tree-of[one]]").join(",")).toBe("NonExistentTiddler");
		});

	}

	["tags","list"].forEach((field) => {
		const operand = field === "tags" ? "" : ",[list]";
		describe("Cycles in " + field, () => {
			const wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "A", [field]: ["B"]},
				{title: "B", [field]: ["A"]},
				{title: "Self", [field]: ["Self"]}
			]);

			it("should exclude the root when traversing a cycle", () => {
				expect(wiki.filterTiddlers(`[in-tree-of[A]${operand}]`)).toEqual(["B"]);
				expect(wiki.filterTiddlers(`[in-tree-of[B]${operand}]`)).toEqual(["A"]);
				expect(wiki.filterTiddlers(`[[A]!in-tree-of[A]${operand}]`)).toEqual(["A"]);
				expect(wiki.filterTiddlers(`[[A]!in-tree-of:inclusive[A]${operand}]`)).toEqual([]);
			});

			it("should match a self-linked root only with :inclusive", () => {
				expect(wiki.filterTiddlers(`[[Self]in-tree-of[Self]${operand}]`)).toEqual([]);
				expect(wiki.filterTiddlers(`[[Self]in-tree-of:inclusive[Self]${operand}]`)).toEqual(["Self"]);
				expect(wiki.filterTiddlers(`[[Self]!in-tree-of[Self]${operand}]`)).toEqual(["Self"]);
				expect(wiki.filterTiddlers(`[[Self]!in-tree-of:inclusive[Self]${operand}]`)).toEqual([]);
			});
		});
	});

	describe("Field-based trees", () => {
		it("should traverse list-field trees", () => {
			const listWiki = new $tw.Wiki();
			listWiki.addTiddlers([
				{title: "root", list: "childA childB"},
				{title: "childA", list: "grandchild"},
				{title: "grandchild", list: ""},
				{title: "childB"},
				{title: "outsider"}
			]);
			expect(listWiki.filterTiddlers("[[childA]in-tree-of[root],[list]]").join(",")).toBe("childA");
			expect(listWiki.filterTiddlers("[[childB]in-tree-of[root],[list]]").join(",")).toBe("childB");
			expect(listWiki.filterTiddlers("[[grandchild]in-tree-of[root],[list]]").join(",")).toBe("grandchild");
			expect(listWiki.filterTiddlers("[[outsider]in-tree-of[root],[list]]").join(",")).toBe("");
			expect(listWiki.filterTiddlers("[[root]in-tree-of[root],[list]]").join(",")).toBe("");
			expect(listWiki.filterTiddlers("[[root]in-tree-of:inclusive[root],[list]]").join(",")).toBe("root");
			expect(listWiki.filterTiddlers("[[childA]!in-tree-of[root],[list]]").join(",")).toBe("");
			expect(listWiki.filterTiddlers("[[outsider]!in-tree-of[root],[list]]").join(",")).toBe("outsider");
			expect(listWiki.filterTiddlers("[in-tree-of[root],[list]sort[title]]").join(",")).toBe("childA,childB,grandchild");
		});

		it("should keep default and explicit tags traversals in separate caches in either query order", () => {
			function createWiki() {
				const wiki = new $tw.Wiki();
				wiki.addTiddlers([
					{title: "root", tags: ["fieldChild"]},
					{title: "fieldChild"},
					{title: "tagChild", tags: ["root"]}
				]);
				return wiki;
			}
			const defaultFirstWiki = createWiki(),
				explicitFirstWiki = createWiki();
			expect(defaultFirstWiki.filterTiddlers("[in-tree-of[root]sort[title]]").join(",")).toBe("tagChild");
			expect(defaultFirstWiki.filterTiddlers("[in-tree-of[root],[tags]sort[title]]").join(",")).toBe("fieldChild");
			expect(explicitFirstWiki.filterTiddlers("[in-tree-of[root],[tags]sort[title]]").join(",")).toBe("fieldChild");
			expect(explicitFirstWiki.filterTiddlers("[in-tree-of[root]sort[title]]").join(",")).toBe("tagChild");
		});

		it("should accept field name via indirect reference", () => {
			const indirectWiki = new $tw.Wiki();
			indirectWiki.addTiddlers([
				{title: "Config", treeField: "children"},
				{title: "root", children: "childA childB"},
				{title: "childA"},
				{title: "childB"},
				{title: "outsider"}
			]);
			expect(indirectWiki.filterTiddlers("[[childA]in-tree-of[root],{Config!!treeField}]").join(",")).toBe("childA");
			expect(indirectWiki.filterTiddlers("[[outsider]in-tree-of[root],{Config!!treeField}]").join(",")).toBe("");
		});
	});

});
