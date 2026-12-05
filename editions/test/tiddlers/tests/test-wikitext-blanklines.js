/*\
title: test-wikitext-blanklines.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for preserving extra blank lines as <br> blocks.

\*/

"use strict";

// Manual replay:
// 1. Open a wiki built from this branch, eg: node tiddlywiki.js editions/empty --build index
// 2. Paste these helpers into the F12 browser console:
//
//	var parse = function(text,options) { return $tw.wiki.parseText("text/vnd.tiddlywiki",text,options || {preserveBlankLines: true}).tree; };
//	var rules = function(text,options) { return parse(text,options).map(function(node) { return node.rule; }); };
//
// 3. Run the calls listed above each test; each must return the value after "->".

describe("Wikitext blank line preservation", function() {
	var PRESERVE_BLANK_LINES_CONFIG = "$:/config/Parser/PreserveBlankLines";

	function parse(text, options) {
		options = options || { preserveBlankLines: true };
		return $tw.wiki.parseText("text/vnd.tiddlywiki", text, options).tree;
	}

	function rules(text, options) {
		return parse(text, options).map(function(node) { return node.rule; });
	}

	//	rules("A\n\nB") -> ["parseblock","parseblock"]
	it("should keep a single blank line as a paragraph separator", function() {
		expect(rules("A\n\nB")).toEqual(["parseblock", "parseblock"]);
	});

	//	rules("A\n\n\nB",{preserveBlankLines: false}) -> ["parseblock","parseblock"]
	it("should leave extra blank lines ignored when disabled", function() {
		expect(rules("A\n\n\nB", { preserveBlankLines: false })).toEqual(["parseblock", "parseblock"]);
	});

	// Set $:/config/Parser/PreserveBlankLines to "no", then to "yes", and delete it afterwards:
	//	rules("A\n\n\nB",{}) -> ["parseblock","parseblock"] with "no"
	//	rules("A\n\n\nB",{}) -> ["parseblock","blankline","parseblock"] with "yes"
	it("should use the parser config when no explicit option is provided", function() {
		var previousTiddler = $tw.wiki.getTiddler(PRESERVE_BLANK_LINES_CONFIG);
		try {
			$tw.wiki.addTiddler({title: PRESERVE_BLANK_LINES_CONFIG, text: "no"});
			expect(rules("A\n\n\nB", {})).toEqual(["parseblock", "parseblock"]);
			$tw.wiki.addTiddler({title: PRESERVE_BLANK_LINES_CONFIG, text: "yes"});
			expect(rules("A\n\n\nB", {})).toEqual(["parseblock", "blankline", "parseblock"]);
		} finally{
			if(previousTiddler) {
				$tw.wiki.addTiddler(previousTiddler);
			} else {
				$tw.wiki.deleteTiddler(PRESERVE_BLANK_LINES_CONFIG);
			}
		}
	});

	//	rules("A\n\n\nB") -> ["parseblock","blankline","parseblock"]
	//	parse("A\n\n\nB")[1].tag -> "br"
	//	$tw.wiki.renderText("text/html","text/vnd.tiddlywiki","A\n\n\nB",{preserveBlankLines: true}) -> "<p>A</p><br><p>B</p>"
	//	rules("A\n\n\n\nB") -> ["parseblock","blankline","blankline","parseblock"]
	it("should preserve extra blank lines as line breaks", function() {
		expect(rules("A\n\n\nB")).toEqual(["parseblock", "blankline", "parseblock"]);
		expect(parse("A\n\n\nB")[1].tag).toBe("br");
		expect($tw.wiki.renderText("text/html", "text/vnd.tiddlywiki", "A\n\n\nB", { preserveBlankLines: true })).toBe("<p>A</p><br><p>B</p>");
		expect(rules("A\n\n\n\nB")).toEqual(["parseblock", "blankline", "blankline", "parseblock"]);
	});

	//	rules("* one\n* two\n\n\n\nB") -> ["list","blankline","blankline","parseblock"]
	//	rules("* one\n* two\n\n\n\n<<now YYYY>>") -> ["list","blankline","blankline","macrocallblock"]
	it("should preserve extra blank lines after non-paragraph blocks", function() {
		expect(rules("* one\n* two\n\n\n\nB")).toEqual(["list", "blankline", "blankline", "parseblock"]);
		expect(rules("* one\n* two\n\n\n\n<<now YYYY>>")).toEqual(["list", "blankline", "blankline", "macrocallblock"]);
	});

	//	rules("|a|\n\n\nB") -> ["table","blankline","parseblock"]
	//	rules("---\n\n\nB") -> ["horizrule","blankline","parseblock"]
	//	rules("{{X}}\n\n\nB") -> ["transcludeblock","blankline","parseblock"]
	it("should preserve extra blank lines after blocks that consume their line end", function() {
		// These rules consume their own line end, so the blank run is measured from the block's last visible character
		expect(rules("|a|\n\n\nB")).toEqual(["table", "blankline", "parseblock"]);
		expect(rules("---\n\n\nB")).toEqual(["horizrule", "blankline", "parseblock"]);
		expect(rules("{{X}}\n\n\nB")).toEqual(["transcludeblock", "blankline", "parseblock"]);
	});

	//	parse("<div>\n\nfoo\n</div>")[0].children.map(function(n) { return n.rule; }) -> ["parseblock"]
	//	parse("<div>\n\n\nfoo\n</div>")[0].children.map(function(n) { return n.rule; }) -> ["blankline","parseblock"]
	//	parse("<%if [[x]]%>\n\nfoo\n<%endif%>")[0].children[0].children.map(function(n) { return n.rule; }) -> ["parseblock"]
	//	parse("<%if [[x]]%>\n\n\nfoo\n<%endif%>")[0].children[0].children.map(function(n) { return n.rule; }) -> ["blankline","parseblock"]
	//	parse("<<<\n\nfoo\n<<<")[0].children.map(function(n) { return n.rule; }) -> ["blankline","parseblock"]
	it("should not count the blank line that opens a block body", function() {
		function bodyRules(text, getBody) {
			return getBody(parse(text)[0]).map(function(node) { return node.rule; });
		}
		var htmlBody = function(node) { return node.children; },
			ifBody = function(node) { return node.children[0].children; };
		expect(bodyRules("<div>\n\nfoo\n</div>", htmlBody)).toEqual(["parseblock"]);
		expect(bodyRules("<div>\n\n\nfoo\n</div>", htmlBody)).toEqual(["blankline", "parseblock"]);
		expect(bodyRules("<%if [[x]]%>\n\nfoo\n<%endif%>", ifBody)).toEqual(["parseblock"]);
		expect(bodyRules("<%if [[x]]%>\n\n\nfoo\n<%endif%>", ifBody)).toEqual(["blankline", "parseblock"]);
		expect(bodyRules("<<<\n\nfoo\n<<<", htmlBody)).toEqual(["blankline", "parseblock"]);
	});

	//	parse("\n\nA")[0].isLeadingBlankLine -> true
	//	parse("<<<\n\n\nfoo\n<<<")[0].children[0].isLeadingBlankLine -> false
	//	parse("<div>\n\n\nfoo\n</div>")[0].children[0].isLeadingBlankLine -> false
	it("should mark only the first blank line of the whole text as leading", function() {
		// A serializer doubles the newline of a leading blank line; inside a container the marker line already ended
		expect(parse("\n\nA")[0].isLeadingBlankLine).toBe(true);
		expect(parse("<<<\n\n\nfoo\n<<<")[0].children[0].isLeadingBlankLine).toBe(false);
		expect(parse("<div>\n\n\nfoo\n</div>")[0].children[0].isLeadingBlankLine).toBe(false);
	});

	//	rules("A\n\n\n") -> ["parseblock","blankline"]
	it("should preserve trailing blank lines", function() {
		expect(rules("A\n\n\n")).toEqual(["parseblock", "blankline"]);
	});

	//	rules("\nA") -> ["parseblock"]
	it("should not turn a single leading newline into a blank line", function() {
		expect(rules("\nA")).toEqual(["parseblock"]);
	});

	//	rules("\n\nA") -> ["blankline","parseblock"]
	//	rules("\n\n\nA") -> ["blankline","blankline","parseblock"]
	it("should preserve leading blank lines when there are two or more leading newlines", function() {
		expect(rules("\n\nA")).toEqual(["blankline", "parseblock"]);
		expect(rules("\n\n\nA")).toEqual(["blankline", "blankline", "parseblock"]);
	});
});
