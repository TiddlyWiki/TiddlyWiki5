/*\
title: test-filter-serialize.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the filter expression serialization from filter AST.

\*/

"use strict";

describe("Filter serialization", function() {

	function checkRoundTrips(filters) {
		filters.forEach((filter) => {
			const tree = $tw.wiki.parseFilter(filter);
			expect($tw.utils.serializeFilterParseTree(tree)).withContext(filter).toBe(filter);
		});
	}

	it("round-trips operators and operands", function() {
		checkRoundTrips([
			// basic operators
			"[tag[docs]]",
			"[!tag[docs]]",
			"[tag[docs]sort[title]]",
			// operator suffixes
			"[search:title,text[foo]]",
			"[search:title:literal,casesensitive[hello]]",
			"[tag:[foo]]",
			// operand types: square, indirect, variable, multi-valued variable
			"[title{CurrentTiddler}]",
			"[tag<myVar>]",
			"[tag(myMVV)]",
			// multiple and empty operands
			"[operator[a],[b]]",
			"[operator[a],{b},<c>,(d)]",
			"[length[]]",
			// deprecated regexp operands
			"[modifier/Joe/]",
			"[field:title/Joe/(i)]",
			// complex real-world filter
			"[all[tiddlers]!is[system]sort[title]limit[20]]",
		]);
	});

	it("should round-trip all run prefix types", function () {
		checkRoundTrips([
			"[tag[docs]] [tag[other]]",
			"[tag[docs]] +[sort[title]]",
			"[tag[docs]] -[tag[exclude]]",
			"[tag[docs]] ~[tag[fallback]]",
			"=[tag[docs]]",
			"=>[sum[]]",
			"[tag[docs]] :filter[get[text]length[]compare:integer:gteq[100]]",
			":reduce:flat[add[]]",
		]);
	});

	it("should handle edge cases: empty, null, undefined", function () {
		expect($tw.utils.serializeFilterParseTree($tw.wiki.parseFilter(""))).toBe("");
		expect($tw.utils.serializeFilterParseTree(null)).toBe("");
		expect($tw.utils.serializeFilterParseTree(undefined)).toBe("");
	});

	it("preserves named prefix titles and empty runs that clear earlier results", function() {
		const cases = [':or"A]B"', 'a +""', 'a :and""'];
		cases.forEach((filter) => {
			const serialized = $tw.utils.serializeFilterParseTree($tw.wiki.parseFilter(filter));
			expect(serialized).toBe(filter);
			expect($tw.wiki.filterTiddlers(serialized)).toEqual($tw.wiki.filterTiddlers(filter));
		});
	});

	it("records and preserves the quote style of shorthand titles",function() {
		const cases = [
			["MyTitle","none"],
			['"My Title"',"double"],
			["'My Title'","single"],
			["[title[MyTitle]]",undefined]
		];
		cases.forEach(([filter,quote]) => {
			const tree = $tw.wiki.parseFilter(filter);
			expect(tree[0].operators[0].titleQuote).withContext(filter).toBe(quote);
			expect($tw.utils.serializeFilterParseTree(tree)).withContext(filter).toBe(filter);
		});
		checkRoundTrips(["MyTitle [tag[docs]]","\"Title One\" 'Title Two' TitleThree"]);
	});

	it("preserves valid quotes and falls back to a safe delimiter for edited titles",function() {
		const cases = [
			["MyTitle", "EditedTitle", "EditedTitle"],
			['"My Title"', "Edited Title", '"Edited Title"'],
			["'My Title'", "Edited Title", "'Edited Title'"],
			["MyTitle", "Edited Title", '"Edited Title"'],
			['"My Title"', 'Edited "Title"', "'Edited \"Title\"'"],
			["'My Title'", "It's a [Title]", '"It\'s a [Title]"'],
			["MyTitle", 'Edited] "Title"', "'Edited] \"Title\"'"],
			["MyTitle", 'Ed"ited\'s Title', '[title[Ed"ited\'s Title]]'],
		];
		cases.forEach(([filter, text, expected]) => {
			const tree = $tw.wiki.parseFilter(filter);
			tree[0].operators[0].operands[0].text = text;
			const serialized = $tw.utils.serializeFilterParseTree(tree);
			expect(serialized).withContext(filter + " -> " + text).toBe(expected);
			const reparsed = $tw.wiki.parseFilter(serialized);
			expect(reparsed.length).toBe(1);
			expect(reparsed[0].operators.length).toBe(1);
			expect(reparsed[0].operators[0].operator).toBe("title");
			expect(reparsed[0].operators[0].operands[0].text).toBe(text);
		});
	});

	it("keeps an edited title containing both quotes, a closing bracket and percent escapes",function() {
		const text = "A \"title\" with 'quotes' ] %5D 中文",
			tree = $tw.wiki.parseFilter("=Original");
		tree[0].operators[0].operands[0].text = text;
		const serialized = $tw.utils.serializeFilterParseTree(tree);
		expect(serialized.startsWith("=[title[")).toBe(true);
		expect($tw.wiki.filterTiddlers(serialized)).toEqual([text]);
		expect($tw.utils.serializeFilterParseTree($tw.wiki.parseFilter(serialized))).toBe(serialized);
	});

	it("should preserve run prefixes when serializing edited shorthand titles", function () {
		const cases = [
			["+MyTitle", "Edited Title", '+"Edited Title"', "+"],
			["-MyTitle", "It's a Title", '-"It\'s a Title"', "-"],
			["=MyTitle", ">EditedTitle", '=">EditedTitle"', "="],
			["=>MyTitle", "Edited Title", '=>"Edited Title"', "=>"],
			["~MyTitle", 'Both "quotes" \'here\'', '~[title[Both "quotes" \'here\']]', "~"],
		];
		cases.forEach(([filter, text, expected, prefix]) => {
			const tree = $tw.wiki.parseFilter(filter);
			tree[0].operators[0].operands[0].text = text;
			const serialized = $tw.utils.serializeFilterParseTree(tree);
			expect(serialized).toBe(expected);
			const reparsed = $tw.wiki.parseFilter(serialized);
			expect(reparsed.length).toBe(1);
			expect(reparsed[0].prefix).toBe(prefix);
			expect(reparsed[0].operators[0].operands[0].text).toBe(text);
		});
	});

	// --- Formatting options ---

	it("should support maxRunsPerLine and custom indent", function () {
		const tree = $tw.wiki.parseFilter("[tag[a]] [tag[b]] [tag[c]] [tag[d]]");
		expect($tw.utils.serializeFilterParseTree(tree, {maxRunsPerLine: 2}))
			.toBe("[tag[a]] [tag[b]]\n  [tag[c]] [tag[d]]");
		expect($tw.utils.serializeFilterParseTree(tree, {maxRunsPerLine: 1, indent: "\t"}))
			.toBe("[tag[a]]\n\t[tag[b]]\n\t[tag[c]]\n\t[tag[d]]");
		// default: no wrapping
		expect($tw.utils.serializeFilterParseTree(tree))
			.toBe("[tag[a]] [tag[b]] [tag[c]] [tag[d]]");
	});

	it("should support wrapAt column width with explicit indent", function () {
		const tree = $tw.wiki.parseFilter("[tag[alpha]] [tag[beta]] [tag[gamma]]");
		// [tag[alpha]] = 12 chars; adding " [tag[beta]]" (12) = 24 which exceeds wrapAt:20
		expect($tw.utils.serializeFilterParseTree(tree, {wrapAt: 20, indent: "\t"}))
			.toBe("[tag[alpha]]\n\t[tag[beta]]\n\t[tag[gamma]]");
	});

});
