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
//	var blanks = function(nodes) { return nodes.filter(function(node) { return node.rule === "blankline"; }).map(function(node) { return node.start; }); };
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

	// The LF and CRLF blocks run the same cases; a CRLF source has two bytes per line end, so its positions differ.
	["\n", "\r\n"].forEach(function(lineEnd) {
		describe(lineEnd === "\n" ? "LF" : "CRLF", function() {
			function source(text) {
				return text.replace(/\n/g,lineEnd);
			}

			function rules(text) {
				return parse(source(text)).map(function(node) { return node.rule; });
			}

			//	blanks(parse("\n\n\nA")) -> [1,2], CRLF blanks(parse("\r\n\r\n\r\nA")) -> [2,4]
			//	blanks(parse("A\n\n\n\nB")) -> [3,4], CRLF [5,7]
			//	blanks(parse("A\n\n\n\n")) -> [3,4], CRLF [5,7]
			//	blanks(parse("\n\n\n")) -> [1,2], CRLF [2,4]
			//	blanks(parse("|a|\n \t\n\t\nB")) -> [8], CRLF [10]
			//	blanks(parse("|a|\n\n\n\nB")) -> [5,6], CRLF [7,9]
			// Each node's end equals its start.
			it("anchors separate blank lines to their own source lines", function() {
				[
					["\n\n\nA", [1,2]],
					["A\n\n\n\nB", [3,4]],
					["A\n\n\n\n", [3,4]],
					["\n\n\n", [1,2]],
					["|a|\n \t\n\t\nB", [8]],
					["|a|\n\n\n\nB", [5,6]]
				].forEach(function(testCase) {
					var input = source(testCase[0]),
						blanks = parse(input).filter(function(node) { return node.rule === "blankline"; }),
						expected = testCase[1].map(function(offset) { return source(testCase[0].slice(0,offset)).length; });
					expect(blanks.map(function(node) { return node.start; })).toEqual(expected);
					expect(blanks.map(function(node) { return node.end; })).toEqual(expected);
				});
			});

			//	blanks(parse("<div>\n\n\n\nInside\n</div>")[0].children) -> [7,8], CRLF [9,11]
			//	blanks(parse("<<<\n\n\nInside\n<<<")[0].children) -> [4,5], CRLF [5,7]
			it("keeps nested blank line anchors inside their own block body", function() {
				["<div>\n\n\n\nInside\n</div>", "<<<\n\n\nInside\n<<<"].forEach(function(text) {
					var input = source(text),
						blanks = parse(input)[0].children.filter(function(node) { return node.rule === "blankline"; }),
						bodyStart = input.indexOf(lineEnd) + lineEnd.length;
					expect(blanks.length).toBe(2);
					blanks.forEach(function(node,index) {
						expect(node.start).toBe(bodyStart + (text.slice(0,4) === "<div" ? index + 1 : index) * lineEnd.length);
						expect(node.end).toBe(node.start);
					});
				});
			});

			//	rules("|a|\n\n\nB") -> ["table","blankline","parseblock"]
			//	rules("---\n\n\nB") -> ["horizrule","blankline","parseblock"]
			//	rules("{{X}}\n\n\nB") -> ["transcludeblock","blankline","parseblock"]
			//	rules("* one\n\n\nB") -> ["list","blankline","parseblock"]
			//	rules("<<now YYYY>>\n\n\nB") -> ["macrocallblock","blankline","parseblock"]
			//	rules("|a|\n \t\n\t\nB") -> ["table","blankline","parseblock"]
			// The same with CRLF line ends.
			it("counts the entire whitespace run after a block only once", function() {
				["|a|", "---", "{{X}}", "* one", "<<now YYYY>>"].forEach(function(block) {
					var tree = parse(source(block + "\n\n\nB"));
					expect(tree.length).toBe(3);
					expect(tree[1].rule).toBe("blankline");
					expect(tree[2].rule).toBe("parseblock");
				});
				expect(rules("|a|\n \t\n\t\nB")).toEqual(["table", "blankline", "parseblock"]);
			});

			//	rules of parse("<div>\n\nfoo\n</div>")[0].children -> ["parseblock"]
			//	rules of parse("<div>\n\n\nfoo\n</div>")[0].children -> ["blankline","parseblock"]
			// The same with CRLF line ends.
			it("excludes the HTML opening tag's line end from the body blank lines", function() {
				var body = parse(source("<div>\n\nfoo\n</div>"))[0].children;
				expect(body.map(function(node) { return node.rule; })).toEqual(["parseblock"]);
				body = parse(source("<div>\n\n\nfoo\n</div>"))[0].children;
				expect(body.map(function(node) { return node.rule; })).toEqual(["blankline", "parseblock"]);
			});

			//	var c = parse("<%if [[x]]%>\n\nyes\n<%elseif [[y]]%>\n\nmaybe\n<%else%>\n\nno\n<%endif%>")[0], e = c.children[1].children[0];
			//	[c.children[0].children, e.children[0].children, e.children[1].children] mapped to rules -> [["parseblock"],["parseblock"],["parseblock"]]
			//	the same with "\n\n\n" after each marker -> [["blankline","parseblock"],["blankline","parseblock"],["blankline","parseblock"]]
			// The same with CRLF line ends.
			it("excludes if, elseif and else marker line ends from body blank lines", function() {
				["\n\n", "\n\n\n"].forEach(function(gap) {
					var text = "<%if [[x]]%>" + gap + "yes\n<%elseif [[y]]%>" + gap + "maybe\n<%else%>" + gap + "no\n<%endif%>",
						condition = parse(source(text))[0],
						elseif = condition.children[1].children[0],
						expected = gap.length === 2 ? ["parseblock"] : ["blankline", "parseblock"];
					expect(condition.children[0].children.map(function(node) { return node.rule; })).toEqual(expected);
					expect(elseif.children[0].children.map(function(node) { return node.rule; })).toEqual(expected);
					expect(elseif.children[1].children.map(function(node) { return node.rule; })).toEqual(expected);
				});
			});

			//	parse("\n\n\nA")[0].isLeadingBlankLine -> true; parse("\n\n\nA")[1].isLeadingBlankLine -> false
			//	parse("<<<\n\nfoo\n<<<")[0].children[0].isLeadingBlankLine -> false
			//	parse("<div>\n\n\nfoo\n</div>")[0].children[0].isLeadingBlankLine -> false
			//	parse("<%if [[x]]%>\n\n\nfoo\n<%endif%>")[0].children[0].children[0].isLeadingBlankLine -> false
			// The same with CRLF line ends.
			it("marks a leading blank line only at the root", function() {
				var tree = parse(source("\n\n\nA"));
				expect(tree[0].isLeadingBlankLine).toBe(true);
				expect(tree[1].isLeadingBlankLine).toBe(false);
				["<<<\n\nfoo\n<<<", "<div>\n\n\nfoo\n</div>"].forEach(function(text) {
					expect(parse(source(text))[0].children[0].isLeadingBlankLine).toBe(false);
				});
				expect(parse(source("<%if [[x]]%>\n\n\nfoo\n<%endif%>"))[0].children[0].children[0].isLeadingBlankLine).toBe(false);
			});

			//	rules("\n") -> []
			//	rules("\n\n") -> ["blankline"]
			//	rules("A\n\n\n") -> ["parseblock","blankline"]
			//	rules("|a|\n\n\n") -> ["table","blankline"]
			// The same with CRLF line ends.
			it("handles whitespace-only input and trailing blank lines", function() {
				expect(rules("\n")).toEqual([]);
				expect(rules("\n\n")).toEqual(["blankline"]);
				expect(rules("A\n\n\n")).toEqual(["parseblock", "blankline"]);
				expect(rules("|a|\n\n\n")).toEqual(["table", "blankline"]);
			});
		});
	});

	// Set $:/config/Parser/PreserveBlankLines to "yes", then delete it afterwards:
	//	parse("<div>\n\nA\n\n\nB\n</div>",{preserveBlankLines: false})[0].children.map(function(n) { return n.rule; }) -> ["parseblock","parseblock"]
	it("lets an explicit false override the wiki configuration in nested blocks", function() {
		var previous = $tw.wiki.getTiddler(PRESERVE_BLANK_LINES_CONFIG);
		try {
			$tw.wiki.addTiddler({title: PRESERVE_BLANK_LINES_CONFIG, text: "yes"});
			var tree = parse("<div>\n\nA\n\n\nB\n</div>", {preserveBlankLines: false});
			expect(tree[0].children.map(function(node) { return node.rule; })).toEqual(["parseblock", "parseblock"]);
		} finally{
			if(previous) {
				$tw.wiki.addTiddler(previous);
			} else {
				$tw.wiki.deleteTiddler(PRESERVE_BLANK_LINES_CONFIG);
			}
		}
	});

	//	parse("\n\n",{parseAsInline: true, preserveBlankLines: true}) -> []
	it("keeps whitespace-only inline parsing unchanged", function() {
		expect(parse("\n\n", {parseAsInline: true, preserveBlankLines: true})).toEqual([]);
	});
});

// Serializer round trips, with the same console helpers plus:
//
//	var write = function(text) { return $tw.utils.serializeWikitextParseTree(parse(text)); };
//
// Each write(text) below must return text itself, except where "->" names a different result.
describe("Wikitext blank line serializer round trip", function() {

	function write(text) {
		return $tw.utils.serializeWikitextParseTree($tw.wiki.parseText("text/vnd.tiddlywiki", text, { preserveBlankLines: true }).tree);
	}

	//	write("A\n\nB"), write("A\n\n\nB"), write("A\n\n\n\nB"), write("A\n\n\n")
	it("should write extra blank lines between and after paragraphs", function() {
		$tw.utils.each(["A\n\nB", "A\n\n\nB", "A\n\n\n\nB", "A\n\n\n"], function(text) {
			expect(write(text)).toBe(text);
		});
	});

	//	write("* one\n* two\n\n\n\nB"), write("|a|\n\n\nB"), write("---\n\n\nB"), write("{{X}}\n\n\nB")
	it("should write extra blank lines after non-paragraph blocks", function() {
		$tw.utils.each(["* one\n* two\n\n\n\nB", "|a|\n\n\nB", "---\n\n\nB", "{{X}}\n\n\nB"], function(text) {
			expect(write(text)).toBe(text);
		});
	});

	//	write("<div>\n\n\nfoo\n</div>"), write("<<<\n\nfoo\n<<<")
	it("should write blank lines inside block bodies", function() {
		$tw.utils.each(["<div>\n\n\nfoo\n</div>", "<<<\n\nfoo\n<<<"], function(text) {
			expect(write(text)).toBe(text);
		});
	});

	//	write("\n\nA"), write("\n\n\nA")
	//	write("\nA") -> "A"
	it("should write leading blank lines, dropping a single leading newline", function() {
		expect(write("\n\nA")).toBe("\n\nA");
		expect(write("\n\n\nA")).toBe("\n\n\nA");
		expect(write("\nA")).toBe("A");
	});
});
