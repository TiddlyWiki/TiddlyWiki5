/*\
title: test-wikitext-parser.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for wikitext parser

\*/

"use strict";

describe("WikiText parser tests", function() {

	// Create a wiki
	var wiki = $tw.test.wiki();

	// Define a parsing shortcut
	var parse = function(text) {
		var tree = wiki.parseText("text/vnd.tiddlywiki",text).tree;
		return tree;
	};

	it("should parse tags", function() {
		expect(parse("<br>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 4, children : [ { type : "element", tag : "br", start : 0, end : 4, openTagStart: 0, openTagEnd: 4, rule: "html", isBlock : false, attributes : {  }, orderedAttributes: [ ] } ] } ]

		);
		expect(parse("</br>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 5, children : [ { type : "text", text : "</br>", start : 0, end : 5 } ] } ]

		);
		expect(parse("<div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 5, children : [ { type : "element", tag : "div", start : 0, end : 5, openTagStart: 0, openTagEnd: 5, closeTagStart: 5, closeTagEnd: 5, rule: "html", isBlock : false, attributes : {  }, orderedAttributes: [ ], children : [  ] } ] } ]

		);
		expect(parse("<div/>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 6, children : [ { type : "element", tag : "div", isSelfClosing : true, isBlock : false, attributes : {  }, orderedAttributes: [ ], start : 0, end : 6, rule: "html" } ] } ]

		);
		expect(parse("<div></div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 11, children : [ { type : "element", tag : "div", isBlock : false, attributes : {  }, orderedAttributes: [ ], children : [ ], start : 0, end : 11, openTagStart: 0, openTagEnd: 5, closeTagStart: 5, closeTagEnd: 11, rule: "html" } ] } ]

		);
		expect(parse("<div>some text</div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 20, children : [ { type : "element", tag : "div", openTagStart: 0, openTagEnd: 5, closeTagStart: 14, closeTagEnd: 20, rule: "html", isBlock : false, attributes : {  }, orderedAttributes: [ ], children : [ { type : "text", text : "some text", start : 5, end : 14 } ], start : 0, end : 20 } ] } ]

		);
		expect(parse("<div attribute>some text</div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 30, children : [ { type : "element", tag : "div", isBlock : false, attributes : { attribute : { type : "string", value : "true", start : 4, end : 14, name: "attribute" } }, orderedAttributes: [ { type : "string", value : "true", start : 4, end : 14, name: "attribute" } ], children : [ { type : "text", text : "some text", start : 15, end : 24 } ], start : 0, end : 30, openTagStart: 0, openTagEnd: 15, closeTagStart: 24, closeTagEnd: 30, rule: "html" } ] } ]

		);
		expect(parse("<div attribute='value'>some text</div>")).toEqual(
			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 38, children : [ { type : "element", tag : "div", openTagStart: 0, openTagEnd: 23, closeTagStart: 32, closeTagEnd: 38, rule: "html", isBlock : false, attributes : { attribute : { type : "string", name: "attribute", value : "value", start: 4, end: 22 } }, orderedAttributes: [ { type: "string", name: "attribute", value : "value", start: 4, end: 22 } ], children : [ { type : "text", text : "some text", start : 23, end : 32 } ], start : 0, end : 38 } ] } ]

		);
		expect(parse("<div attribute={{TiddlerTitle}}>some text</div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 47, children : [ { type : "element", tag : "div", isBlock : false, attributes : { attribute : { type : "indirect", name: "attribute", textReference : "TiddlerTitle", start : 4, end : 31 } }, orderedAttributes: [ { type : "indirect", name: "attribute", textReference : "TiddlerTitle", start : 4, end : 31 } ], children : [ { type : "text", text : "some text", start : 32, end : 41 } ], start : 0, end : 47, openTagStart: 0, openTagEnd: 32, closeTagStart: 41, closeTagEnd: 47, rule: "html" } ] } ]

		);
		expect(parse("<$reveal state='$:/temp/search' type='nomatch' text=''>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 55, children : [ { type : "reveal", tag: "$reveal", rule: "html", attributes : { state : { start : 8, name : "state", type : "string", value : "$:/temp/search", end : 31 }, type : { start : 31, name : "type", type : "string", value : "nomatch", end : 46 }, text : { start : 46, name : "text", type : "string", value : "", end : 54 } }, orderedAttributes: [ { start : 8, name : "state", type : "string", value : "$:/temp/search", end : 31 }, { start : 31, name : "type", type : "string", value : "nomatch", end : 46 }, { start : 46, name : "text", type : "string", value : "", end : 54 } ], start: 0, end : 55, openTagStart: 0, openTagEnd: 55, closeTagStart: 55, closeTagEnd: 55, isBlock : false, children : [  ] } ] } ]

		);
		expect(parse("<div attribute={{TiddlerTitle!!field}}>some text</div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 54, children : [ { type : "element", tag : "div", rule: "html", isBlock : false, attributes : { attribute : { type : "indirect", name : "attribute", textReference : "TiddlerTitle!!field", start : 4, end : 38 } }, orderedAttributes: [ { type : "indirect", name : "attribute", textReference : "TiddlerTitle!!field", start : 4, end : 38 } ], children : [ { type : "text", text : "some text", start : 39, end : 48 } ], start : 0, end : 54, openTagStart: 0, openTagEnd: 39, closeTagStart: 48, closeTagEnd: 54 } ] } ]

		);
		expect(parse("<div attribute={{Tiddler Title!!field}}>some text</div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 55, children : [ { type : "element", tag : "div", rule: "html", isBlock : false, attributes : { attribute : { type : "indirect", name : "attribute", textReference : "Tiddler Title!!field", start : 4, end : 39 } }, orderedAttributes: [ { type : "indirect", name : "attribute", textReference : "Tiddler Title!!field", start : 4, end : 39 } ], children : [ { type : "text", text : "some text", start : 40, end : 49 } ], start : 0, end : 55, openTagStart: 0, openTagEnd: 40, closeTagStart: 49, closeTagEnd: 55 } ] } ]

		);
		expect(parse("<div attribute={{TiddlerTitle!!field}}>\n\nsome text</div>")).toEqual(

			[ { type : "element", start : 0, attributes : { attribute : { start : 4, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 38 } }, orderedAttributes: [ { start : 4, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 38 } ], tag : "div", rule: "html", end : 56, openTagStart: 0, openTagEnd: 39, closeTagStart: 50, closeTagEnd: 56, isBlock : true, children : [ { type : "element", tag : "p", rule: "parseblock", start : 41, end : 50, children : [ { type : "text", text : "some text", start : 41, end : 50 } ] } ] } ]

		);
		expect(parse("<div><div attribute={{TiddlerTitle!!field}}>\n\nsome text</div></div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 67, children : [ { type : "element", start : 0, end: 67, openTagStart: 0, openTagEnd: 5, closeTagStart: 61, closeTagEnd: 67, attributes : {  }, orderedAttributes: [ ], tag : "div", rule: "html", isBlock : false, children : [ { type : "element", start : 5, attributes : { attribute : { start : 9, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 43 } }, orderedAttributes: [ { start : 9, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 43 } ], tag : "div", end : 61, openTagStart: 5, openTagEnd: 44, closeTagStart: 55, closeTagEnd: 61, rule: "html", isBlock : true, children : [ { type : "element", tag : "p", rule: "parseblock", start : 46, end : 55, children : [ { type : "text", text : "some text", start : 46, end : 55 } ] } ] } ] } ] } ]

		);
		expect(parse("<div><div attribute={{TiddlerTitle!!field}}>\n\n!some heading</div></div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 71, children : [ { type : "element", start : 0, end: 71, openTagStart: 0, openTagEnd: 5, closeTagStart: 71, closeTagEnd: 71, attributes : {  }, orderedAttributes: [ ], tag : "div", rule: "html", isBlock : false, children : [ { type : "element", start : 5, attributes : { attribute : { start : 9, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 43 } }, orderedAttributes: [ { start : 9, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 43 } ], tag : "div", end : 71, openTagStart: 5, openTagEnd: 44, closeTagStart: 71, closeTagEnd: 71, rule: "html", isBlock : true, children : [ { type : "element", tag : "h1", start: 46, end: 71, rule: "heading", attributes : { class : { type : "string", value : "", start: 47, end: 47 } }, children : [ { type : "text", text : "some heading</div></div>", start : 47, end : 71 } ] } ] } ] } ] } ]

		);
		expect(parse("<div><div attribute={{TiddlerTitle!!field}}>\n!some heading</div></div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 70, children : [ { type : "element", start : 0, end: 70, openTagStart: 0, openTagEnd: 5, closeTagStart: 64, closeTagEnd: 70, attributes : {  }, orderedAttributes: [ ], tag : "div", rule: "html", isBlock : false, children : [ { type : "element", start : 5, attributes : { attribute : { start : 9, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 43 } }, orderedAttributes: [ { start : 9, name : "attribute", type : "indirect", textReference : "TiddlerTitle!!field", end : 43 } ], tag : "div", end : 64, openTagStart: 5, openTagEnd: 44, closeTagStart: 58, closeTagEnd: 64, rule: "html", isBlock : false, children : [ { type : "text", text : "\n!some heading", start : 44, end : 58 } ] } ] } ] } ]

		);
		// Regression test for issue (#3306)
		expect(parse("<div><span><span>\n\nSome text</span></span></div>")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start: 0, end: 48, children : [ { type : "element", start : 0, end: 48, openTagStart: 0, openTagEnd: 5, closeTagStart: 42, closeTagEnd: 48, attributes : {  }, orderedAttributes: [ ], tag : "div", rule: "html", isBlock : false, children : [ { type : "element", start : 5, attributes : {  }, orderedAttributes: [ ], tag : "span", end : 42, openTagStart: 5, openTagEnd: 11, closeTagStart: 35, closeTagEnd: 42, rule: "html", isBlock : false, children : [ { type : "element", start : 11, attributes : {  }, orderedAttributes: [ ], tag : "span", end : 35, openTagStart: 11, openTagEnd: 17, closeTagStart: 28, closeTagEnd: 35, rule: "html", isBlock : true, children : [ { type : "element", tag : "p", rule: "parseblock", start : 19, end : 28, children : [ { type : "text", text : "Some text", start : 19, end : 28 } ] } ] } ] } ] } ] } ]

		);
	});

	it("should parse macro definitions", function() {
		expect(parse("\\define myMacro()\nnothing\n\\end\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"isMacroDefinition":true,"isBlock":false,"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"start":0,"end":30,"rule":"macrodef"}]

		);
		expect(parse("\\define myMacro() nothing\n\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"isMacroDefinition":true,"isBlock":true,"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"start":0,"end":25,"rule":"macrodef"}]

		);
	});

	it("should parse macro definitions with end statements followed by spaces", function() {
		expect(parse("\\define myMacro()\nnothing\n\\end   \n")).toEqual(

			[{"type":"set","isBlock": false,"attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"isMacroDefinition":true,"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"start":0,"end":33,"rule":"macrodef"}]

		);
	});

	it("should parse macro definitions with named end statements followed by spaces", function() {
		expect(parse("\\define myMacro()\nnothing\n\\end myMacro  \n")).toEqual(

			[{"type":"set","isBlock": false,"attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"isMacroDefinition":true,"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"start":0,"end":40,"rule":"macrodef"}]

		);
	});

	it("should parse procedure definitions with no parameters", function() {
		expect(parse("\\procedure myMacro()\nnothing\n\\end\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isProcedureDefinition":true,"start":0,"end":33,"rule":"fnprocdef"}]

		);
	});

	it("should parse single line procedure definitions with no parameters", function() {
		expect(parse("\\procedure myMacro() nothing\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isProcedureDefinition":true,"start":0,"end":28,"rule":"fnprocdef"}]

		);
	});

	it("should parse procedure definitions with end statements followed by spaces", function() {
		expect(parse("\\procedure myMacro()\nnothing\n\\end   \n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isProcedureDefinition":true,"start":0,"end":36,"rule":"fnprocdef"}]

		);
	});

	it("should parse procedure definitions with named end statements followed by spaces", function() {
		expect(parse("\\procedure myMacro()\nnothing\n\\end myMacro  \n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isProcedureDefinition":true,"start":0,"end":43,"rule":"fnprocdef"}]

		);
	});

	it("should parse procedure definitions with parameters", function() {
		expect(parse("\\procedure myMacro(one,two,three,four:elephant)\nnothing\n\\end\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[{"name":"one"},{"name":"two"},{"name":"three"},{"name":"four","default":"elephant"}],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isProcedureDefinition":true,"start":0,"end":60,"rule":"fnprocdef"}]

		);
	});

	it("should parse procedure definitions", function() {
		expect(parse("\\procedure myMacro(one:'Jaguar')\n<$text text=<<one>>/>\n\\end\n\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"<$text text=<<one>>/>"}},"children":[],"params":[{"name":"one","default":"Jaguar"}],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"<$text text=<<one>>/>"}],"isProcedureDefinition":true,"start":0,"end":59,"rule":"fnprocdef"}]

		);

	});	it("should parse function definitions with no parameters", function() {
		expect(parse("\\function myMacro()\nnothing\n\\end\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isFunctionDefinition":true,"start":0,"end":32,"rule":"fnprocdef"}]

		);
	});

	it("should parse function definitions with end statements followed by spaces", function() {
		expect(parse("\\function myMacro()\nnothing\n\\end   \n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isFunctionDefinition":true,"start":0,"end":35,"rule":"fnprocdef"}]

		);
	});

	it("should parse function definitions with named end statements followed by spaces", function() {
		expect(parse("\\function myMacro()\nnothing\n\\end myMacro  \n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isFunctionDefinition":true,"start":0,"end":42,"rule":"fnprocdef"}]

		);
	});

	it("should parse single line function definitions with no parameters", function() {
		expect(parse("\\function myMacro() nothing\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isFunctionDefinition":true,"start":0,"end":27,"rule":"fnprocdef"}]

		);
	});

	it("should parse function definitions with parameters", function() {
		expect(parse("\\function myMacro(one,two,three,four:elephant)\nnothing\n\\end\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[{"name":"one"},{"name":"two"},{"name":"three"},{"name":"four","default":"elephant"}],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"nothing"}],"isFunctionDefinition":true,"start":0,"end":59,"rule":"fnprocdef"}]

		);
	});

	it("should parse function definitions", function() {
		expect(parse("\\function myMacro(one:'Jaguar')\n<$text text=<<one>>/>\n\\end\n\n")).toEqual(

			[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"myMacro"},"value":{"name":"value","type":"string","value":"<$text text=<<one>>/>"}},"children":[],"params":[{"name":"one","default":"Jaguar"}],"orderedAttributes":[{"name":"name","type":"string","value":"myMacro"},{"name":"value","type":"string","value":"<$text text=<<one>>/>"}],"isFunctionDefinition":true,"start":0,"end":58,"rule":"fnprocdef"}]

		);
	});

	it("should parse comment in pragma area. Comment will be invisible", function() {
		expect(parse("<!-- comment in pragma area -->\n\\define aMacro()\nnothing\n\\end\n")).toEqual(

			[{"type":"void","children":[{"type":"set","attributes":{"name":{"name":"name","type":"string","value":"aMacro"},"value":{"name":"value","type":"string","value":"nothing"}},"children":[],"params":[],"isMacroDefinition":true,"isBlock":false,"orderedAttributes":[{"name":"name","type":"string","value":"aMacro"},{"name":"value","type":"string","value":"nothing"}],"start":32,"end":61,"rule":"macrodef"}],"text":"<!-- comment in pragma area -->","start":0,"end":31,"rule":"commentblock"}]

		);
	});

	it("should block mode filtered transclusions", function() {
		expect(parse("{{{ filter }}}")).toEqual(

			[ { type: "list", attributes: { filter: { type: "string", value: " filter ", start: 3, end: 11 } }, isBlock: true, start: 0, end: 14, rule: "filteredtranscludeblock" } ]

		);
		expect(parse("{{{ fil\nter }}}")).toEqual(

			[ { type: "list", attributes: { filter: { type: "string", value: " fil\nter ", start: 3, end: 12 } }, isBlock: true, start: 0, end: 15, rule: "filteredtranscludeblock" } ]

		);
	});

	it("should parse inline macro calls", function() {
		expect(parse("<<john>><<paul>><<george>><<ringo>>")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"transclude","start":0,"end":8,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"}]},{"type":"transclude","start":8,"end":16,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"paul"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"paul"}]},{"type":"transclude","start":16,"end":26,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"george"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"george"}]},{"type":"transclude","start":26,"end":35,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"ringo"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"ringo"}]}],"start":0,"end":35}]

		);
		expect(parse("text <<john one:val1 two: 'val \"2\"' three: \"val '3'\" four: \"\"\"val 4\"5'\"\"\" five: [[val 5]] >>")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"text","text":"text ","start":0,"end":5},{"type":"transclude","start":5,"end":92,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"john"},"one":{"name":"one","assignmentOperator":":","type":"string","value":"val1","start":11,"end":20},"two":{"name":"two","assignmentOperator":":","type":"string","value":"val \"2\"","quoted":true,"start":20,"end":35},"three":{"name":"three","assignmentOperator":":","type":"string","value":"val '3'","quoted":true,"start":35,"end":52},"four":{"name":"four","assignmentOperator":":","type":"string","value":"val 4\"5'","quoted":true,"start":52,"end":73},"five":{"name":"five","assignmentOperator":":","type":"string","value":"val 5","quoted":true,"start":73,"end":89}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"},{"name":"one","assignmentOperator":":","type":"string","value":"val1","start":11,"end":20},{"name":"two","assignmentOperator":":","type":"string","value":"val \"2\"","quoted":true,"start":20,"end":35},{"name":"three","assignmentOperator":":","type":"string","value":"val '3'","quoted":true,"start":35,"end":52},{"name":"four","assignmentOperator":":","type":"string","value":"val 4\"5'","quoted":true,"start":52,"end":73},{"name":"five","assignmentOperator":":","type":"string","value":"val 5","quoted":true,"start":73,"end":89}]}],"start":0,"end":92}]

		);
		expect(parse("ignored << carrots <<john>>")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"text","text":"ignored << carrots ","start":0,"end":19},{"type":"transclude","start":19,"end":27,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"}]}],"start":0,"end":27}]

		);
		expect(parse("text <<<john>>")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"text","text":"text ","start":0,"end":5},{"type":"transclude","start":5,"end":14,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"<john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"<john"}]}],"start":0,"end":14}]

		);
		expect(parse("before\n<<john>>")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"text","text":"before\n","start":0,"end":7},{"type":"transclude","start":7,"end":15,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"}]}],"start":0,"end":15}]

		);
		// A single space will cause it to be inline
		expect(parse("<<john>> ")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"transclude","start":0,"end":8,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"}]},{"type":"text","text":" ","start":8,"end":9}],"start":0,"end":9}]

		);
		expect(parse("text <<outie one:'my <<innie>>' >>")).toEqual(

			[{"type":"element","tag":"p",rule:"parseblock","children":[{"type":"text","text":"text ","start":0,"end":5},{"type":"transclude","start":5,"end":34,"rule":"macrocallinline","attributes":{"$variable":{"name":"$variable","type":"string","value":"outie"},"one":{"name":"one","assignmentOperator":":","type":"string","value":"my <<innie>>","quoted":true,"start":12,"end":31}},"orderedAttributes":[{"name":"$variable","type":"string","value":"outie"},{"name":"one","assignmentOperator":":","type":"string","value":"my <<innie>>","quoted":true,"start":12,"end":31}]}],"start":0,"end":34}]

		);

	});

	it("should parse block macro calls", function() {
		expect(parse("<<john>>\n<<paul>>\r\n<<george>>\n<<ringo>>")).toEqual(

			[ { type: "transclude", start: 0, rule: "macrocallblock", attributes: { $variable: { name: "$variable", type: "string", value: "john" }}, orderedAttributes: [ { name: "$variable", type: "string", value: "john" }], end: 8, isBlock: true }, { type: "transclude", start: 9, rule: "macrocallblock", attributes: { $variable: { name: "$variable", type: "string", value: "paul" }}, orderedAttributes: [ { name: "$variable", type: "string", value: "paul" }], end: 17, isBlock: true }, { type: "transclude", start: 19, rule: "macrocallblock", attributes: { $variable: { name: "$variable", type: "string", value: "george" }}, orderedAttributes: [ { name: "$variable", type: "string", value: "george" }], end: 29, isBlock: true }, { type: "transclude", start: 30, rule: "macrocallblock", attributes: { $variable: { name: "$variable", type: "string", value: "ringo" }}, orderedAttributes: [ { name: "$variable", type: "string", value: "ringo" }], end: 39, isBlock: true } ]

		);
		expect(parse("<<john one:val1 two: 'val \"2\"' three: \"val '3'\" four: \"\"\"val 4\"5'\"\"\" five: [[val 5]] >>")).toEqual(

			[{"type":"transclude","start":0,"end":87,"rule":"macrocallblock","attributes":{"$variable":{"name":"$variable","type":"string","value":"john"},"one":{"name":"one","assignmentOperator":":","type":"string","value":"val1","start":6,"end":15},"two":{"name":"two","assignmentOperator":":","type":"string","value":"val \"2\"","quoted":true,"start":15,"end":30},"three":{"name":"three","assignmentOperator":":","type":"string","value":"val '3'","quoted":true,"start":30,"end":47},"four":{"name":"four","assignmentOperator":":","type":"string","value":"val 4\"5'","quoted":true,"start":47,"end":68},"five":{"name":"five","assignmentOperator":":","type":"string","value":"val 5","quoted":true,"start":68,"end":84}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"},{"name":"one","assignmentOperator":":","type":"string","value":"val1","start":6,"end":15},{"name":"two","assignmentOperator":":","type":"string","value":"val \"2\"","quoted":true,"start":15,"end":30},{"name":"three","assignmentOperator":":","type":"string","value":"val '3'","quoted":true,"start":30,"end":47},{"name":"four","assignmentOperator":":","type":"string","value":"val 4\"5'","quoted":true,"start":47,"end":68},{"name":"five","assignmentOperator":":","type":"string","value":"val 5","quoted":true,"start":68,"end":84}],"isBlock":true}]

		);
		expect(parse("<< carrots\n\n<<john>>")).toEqual(

			[ { type: "element", tag: "p", rule: "parseblock", start : 0, end : 10, children: [ { type: "text", text: "<< carrots", start : 0, end : 10 } ] }, { type: "transclude", start: 12, rule: "macrocallblock", attributes: { $variable: {name: "$variable", type:"string", value: "john"} }, orderedAttributes: [ {name: "$variable", type:"string", value: "john"} ], end: 20, isBlock: true } ]

		);
		expect(parse("before\n\n<<john>>")).toEqual(

			[ { type: "element", tag: "p", rule: "parseblock", start : 0, end : 6, children: [ { type: "text", text: "before", start : 0, end : 6 } ] }, { type: "transclude", start: 8, rule: "macrocallblock", attributes: { $variable: {name: "$variable", type:"string", value: "john"} }, orderedAttributes: [ {name: "$variable", type:"string", value: "john"} ], end: 16, isBlock: true } ]

		);
		expect(parse("<<john>>\nafter")).toEqual(

			[ { type: "transclude", start: 0, rule: "macrocallblock", attributes: { $variable: {name: "$variable", type:"string", value: "john"} }, orderedAttributes: [ {name: "$variable", type:"string", value: "john"} ], end: 8, isBlock: true }, { type: "element", tag: "p", rule: "parseblock", start: 9, end: 14, children: [ { type: "text", text: "after", start: 9, end: 14 } ] } ]

		);
		expect(parse("<<multiline arg:\"\"\"\n\nwikitext\n\"\"\" >>")).toEqual(

			[{"type":"transclude","start":0,"end":36,"rule":"macrocallblock","attributes":{"$variable":{"name":"$variable","type":"string","value":"multiline"},"arg":{"name":"arg","assignmentOperator":":","type":"string","value":"\n\nwikitext\n","quoted":true,"start":11,"end":33}},"orderedAttributes":[{"name":"$variable","type":"string","value":"multiline"},{"name":"arg","assignmentOperator":":","type":"string","value":"\n\nwikitext\n","quoted":true,"start":11,"end":33}],"isBlock":true}]

		);
		expect(parse("<<outie one:'my <<innie>>' >>")).toEqual(

			[ { type: "transclude", start: 0, rule: "macrocallblock", attributes: { $variable: {name: "$variable", type:"string", value: "outie"}, one: {name: "one", assignmentOperator: ":", type:"string", value: "my <<innie>>", quoted: true, start: 7, end: 26} }, orderedAttributes: [ {name: "$variable", type:"string", value: "outie"}, {name: "one", assignmentOperator: ":", type:"string", value: "my <<innie>>", quoted: true, start: 7, end: 26} ], end: 29, isBlock: true } ]

		);
	});

	it("should parse tricky macrocall parameters", function() {
		expect(parse("<<john pa>am>>")).toEqual(

			[{"type":"transclude","start":0,"end":14,"attributes":{"0":{"name":"0","type":"string","value":"pa>am","start":6,"end":12,"isPositional":true},"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"},{"name":"0","type":"string","value":"pa>am","start":6,"end":12,"isPositional":true}],"isBlock":true,"rule":"macrocallblock"}]

		);
		expect(parse("<<john param> >>")).toEqual(

			[{"type":"transclude","start":0,"end":16,"attributes":{"0":{"name":"0","type":"string","value":"param>","start":6,"end":13,"isPositional":true},"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"},{"name":"0","type":"string","value":"param>","start":6,"end":13,"isPositional":true}],"isBlock":true,"rule":"macrocallblock"}]

		);
		expect(parse("<<john param>>>")).toEqual(

			[{"type":"element","rule":"parseblock","tag":"p","children":[{"type":"transclude","start":0,"end":14,"rule":"macrocallinline","attributes":{"0":{"name":"0","type":"string","value":"param","start":6,"end":12,"isPositional":true},"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"},{"name":"0","type":"string","value":"param","start":6,"end":12,"isPositional":true}]},{"type":"text","text":">","start":14,"end":15}],"start":0,"end":15}]

		);
		// equals signs should be allowed
		expect(parse("<<john var>=4 >>")).toEqual(

			[{"type":"transclude","start":0,"end":16,"attributes":{"0":{"name":"0","type":"string","value":"var>=4","start":6,"end":13,"isPositional":true},"$variable":{"name":"$variable","type":"string","value":"john"}},"orderedAttributes":[{"name":"$variable","type":"string","value":"john"},{"name":"0","type":"string","value":"var>=4","start":6,"end":13,"isPositional":true}],"isBlock":true,"rule":"macrocallblock"}]

		);

	});

	it("should parse horizontal rules", function() {
		expect(parse("---Not a rule\n\n----\n\nBetween\n\n---")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", start : 0, end : 13, children : [ { type : "entity", entity : "&mdash;", start: 0, end: 3, rule: "dash" }, { type : "text", text : "Not a rule", start : 3, end : 13 } ] }, { type : "element", tag : "hr", start: 15, end: 20, rule: "horizrule" }, { type : "element", tag : "p", rule: "parseblock", start : 21, end : 28, children : [ { type : "text", text : "Between", start : 21, end : 28 } ] }, { type : "element", tag : "hr", start: 30, end: 33, rule: "horizrule" } ]

		);

	});

	it("should parse hard linebreak areas", function() {
		expect(parse("\"\"\"Something\nin the\nway she moves\n\"\"\"\n\n")).toEqual(

			[ { type : "element", tag : "p", rule: "parseblock", children : [ { type : "text", text : "Something", start : 3, end : 12, rule: "hardlinebreaks", isRuleStart: true }, { type : "element", tag : "br", rule: "hardlinebreaks", start: 12, end: 13 }, { type : "text", text : "in the", start : 13, end : 19, rule: "hardlinebreaks" }, { type : "element", tag : "br", rule: "hardlinebreaks", start: 19, end: 20 }, { type : "text", text : "way she moves", start : 20, end : 33, rule: "hardlinebreaks" }, { type : "element", tag : "br", rule: "hardlinebreaks", start: 33, end: 34, isRuleEnd: true } ], start : 0, end : 37 } ]

		);

	});

	it("should parse tables", function() {
		let wikitext = `
|!Cell1 |!Cell2 |
|Cell3 |Cell4 |`.trim();

		let expectedParseTree = [{
			type: "element",
			tag: "table",
			start: 0,
			end: 33,
			rule: "table",
			children: [{
				type: "element",
				tag: "tbody",
				start: 0,
				end: 33,
				children: [{
					type: "element",
					tag: "tr",
					attributes: {
						"class": { name: "class", type: "string", value: "evenRow" },
					},
					orderedAttributes: [
						{ name: "class", type: "string", value: "evenRow" },
					],
					start: 0,
					end: 18,
					children: [{
						type: "element",
						tag: "th",
						attributes: {
							"align": { name: "align", type: "string", value: "left" },
						},
						orderedAttributes: [
							{ name: "align", type: "string", value: "left" },
						],
						start: 1,
						end: 8,
						children: [{type: "text", text: "Cell1", start: 2, end: 7}],
					}, {
						type: "element",
						tag: "th",
						attributes: {
							"align": { name: "align", type: "string", value: "left" },
						},
						orderedAttributes: [
							{ name: "align", type: "string", value: "left" },
						],
						start: 9,
						end: 16,
						children: [{type: "text", text: "Cell2", start: 10, end: 15}],
					}],
				}, {
					type: "element",
					tag: "tr",
					attributes: {
						"class": { name: "class", type: "string", value: "oddRow" },
					},
					orderedAttributes: [
						{ name: "class", type: "string", value: "oddRow" },
					],
					start: 18,
					end: 33,
					children: [{
						type: "element",
						tag: "td",
						attributes: {
							"align": { name: "align", type: "string", value: "left" },
						},
						orderedAttributes: [
							{ name: "align", type: "string", value: "left" },
						],
						start: 19,
						end: 25,
						children: [{type: "text", text: "Cell3", start: 19, end: 24}],
					}, {
						type: "element",
						tag: "td",
						attributes: {
							"align": { name: "align", type: "string", value: "left" },
						},
						orderedAttributes: [
							{ name: "align", type: "string", value: "left" },
						],
						start: 26,
						end: 32,
						children: [{type: "text", text: "Cell4", start: 26, end: 31}],
					}],
				}],
			}],
		}];

		expect(parse(wikitext)).toEqual(expectedParseTree);
	});

	it("should reject unquoted macro parameter values that start with <<", function() {
		var attribute = $tw.utils.parseMacroParameterAsAttribute("d=<<d> />",0);
		expect(attribute).toBeNull();
	});

	describe("finishTree",function() {
		const type = "text/vnd.tiddlywiki";

		it("gives each rule that produced nodes the complete tree once in rule order",function() {
			const classes = wiki.parseText(type,"").ruleClasses,
				calls = [];
			function tracked(Rule) {
				return class extends Rule {
					finishTree(tree) {
						expect(tree).toBe(this.parser.tree);
						expect(tree[0].children.map((node) => node.tag)).toEqual(["p","h1","p"]);
						calls.push(this.name);
					}
				};
			}
			// The whitespace pragma returns no nodes. Dash matches first and twice.
			const rules = {
				pragma: {whitespace: tracked(classes.pragma.whitespace), macrodef: tracked(classes.pragma.macrodef)},
				block: {heading: tracked(classes.block.heading)},
				inline: {entity: tracked(classes.inline.entity), dash: tracked(classes.inline.dash)}
			};
			const parser = new $tw.Wiki.parsers[type](type,"\\whitespace trim\n\\define a() abc\n-- &copy;\n\n! Title\n\n--",{wiki,rules});
			expect(parser.configTrimWhiteSpace).toBe(true);
			expect(calls).toEqual(["macrodef","heading","entity","dash"]);
		});

		function spyOnAnchor() {
			const rules = wiki.parseText(type,"").ruleClasses;
			return spyOn(rules.inline.anchor.prototype,"finishTree").and.callThrough();
		}

		it("skips unparsed and disabled anchor matches",function() {
			const finish = spyOnAnchor();
			expect(parse("```\nLiteral ^code\n```")[0].attributes.code.value).toBe("Literal ^code");
			expect(parse("\\rules except anchor\nLiteral ^off")[0].children[0].children[0].text).toBe("Literal ^off");
			expect(finish).not.toHaveBeenCalled();
		});

		it("wraps a block within inline HTML but leaves a bare inline marker alone",function() {
			const finish = spyOnAnchor(),
				tree = wiki.parseText(type,"<div>\n\nBody ^inner\n\n</div>",{parseAsInline: true}).tree,
				bare = wiki.parseText(type,"Text ^bare",{parseAsInline: true}).tree;
			expect(finish).toHaveBeenCalledTimes(2);
			expect(tree[0].tag).toBe("div");
			expect(tree[0].children[0].attributes.id.value).toBe("inner");
			expect(tree[0].children[0].children[0].tag).toBe("p");
			expect(bare[1].attributes.name.value).toBe("true");
		});

		it("finishes a typed block's WikiText independently of its opening line",function() {
			const finish = spyOnAnchor(),
				innerOnly = parse("$$$text/vnd.tiddlywiki\nBody ^inner\n$$$");
			expect(finish).toHaveBeenCalledTimes(1);
			expect(finish.calls.argsFor(0)[0]).toBe(innerOnly[0].children);
			const both = parse("$$$text/vnd.tiddlywiki ^outer\nBody ^inner\n$$$"),
				body = both[0].children[0].children;
			expect(finish).toHaveBeenCalledTimes(3);
			expect(finish.calls.argsFor(1)[0]).toBe(body);
			expect(finish.calls.argsFor(2)[0]).toBe(both);
			expect(both[0].attributes.id.value).toBe("outer");
			expect(body[0].attributes.id.value).toBe("inner");
			expect(body[0].children[0].tag).toBe("p");
		});

		it("finishes a quote and its nested list items in one pass",function() {
			const finish = spyOnAnchor(),
				tree = parse("<<< ^quote\r\n* Parent ^parent\r\n** Child ^child\r\n<<<");
			expect(finish).toHaveBeenCalledTimes(1);
			expect(["quote","parent","child"].map((id) => $tw.utils.findNodeWithAnchor(tree,id).children[0].tag))
				.toEqual(["blockquote","li","li"]);
		});

		it("caches the finished tree with both ends of an anchor range",function() {
			const finish = spyOnAnchor();
			wiki.addTiddler({title: "Anchor range", text: "Before\n\nA ^a\n\nMiddle\n\nB ^b\n\nAfter"});
			const parser = wiki.parseTiddler("Anchor range");
			expect($tw.utils.extractAnchorNodes(parser.tree,"a","b")).toEqual(parser.tree.slice(1,4));
			expect(wiki.parseTiddler("Anchor range")).toBe(parser);
			expect(finish).toHaveBeenCalledTimes(1);
		});
	});

	it("should parse section marks (wrapped in anchor container)", function () {
		const result = parse("There is an anchor that is invisible. ^BlockLevelLinksID1");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("anchor");
		expect(result[0].attributes.id.value).toBe("BlockLevelLinksID1");
		expect(result[0].attributes.target.value).toBe("true");
		const pNode = result[0].children[0];
		expect(pNode.type).toBe("element");
		expect(pNode.tag).toBe("p");
		// Name anchor should be present in the paragraph's children
		const lastChild = pNode.children[pNode.children.length - 1];
		expect(lastChild.type).toBe("anchor");
		expect(lastChild.attributes.name.value).toBe("true");
		expect(lastChild.attributes.id.value).toBe("BlockLevelLinksID1");
	});


	it("should parse link to anchors", function () {
		expect(parse("[[Link to BlockLevelLinksID1|Block Level Links in WikiText^BlockLevelLinksID1]]")).toEqual(

			[{"type":"element","tag":"p","rule":"parseblock","children":[{"type":"link","attributes":{"to":{"type":"string","value":"Block Level Links in WikiText","start":29,"end":58},"anchor":{"type":"string","value":"BlockLevelLinksID1","start":59,"end":77}},"children":[{"type":"text","text":"Link to BlockLevelLinksID1","start":2,"end":28}],"start":0,"end":79,"rule":"prettylink"}],"start":0,"end":79}]

		);
	});

	it("keeps carets in external link labels and href source ranges", function() {
		const url = "https://example.org/a^b",
			prefixes = ["","Caption|"];
		for(const prefix of prefixes) {
			const source = "[[" + prefix + url + "]]",
				link = parse(source)[0].children[0],
				href = link.attributes.href;
			expect(href.value).toBe(url);
			expect(source.slice(href.start,href.end)).toBe(url);
			expect(link.children[0].text).toBe(prefix ? "Caption" : url);
		}
	});

	it("should parse code block with anchor (inline syntax)", function () {
		const result = parse("```css ^codeId\ncode block\n```");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("anchor");
		expect(result[0].attributes.id.value).toBe("codeId");
		expect(result[0].attributes.target.value).toBe("true");
		const codeblock = result[0].children[0];
		expect(codeblock.type).toBe("codeblock");
		expect(codeblock.attributes.code.value).toBe("code block");
		expect(codeblock.attributes.language.value).toBe("css");
	});

	it("should parse link without anchor", function () {
		expect(parse("[[Simple Link]]")).toEqual(

			[{"type":"element","tag":"p","rule":"parseblock","children":[{"type":"link","attributes":{"to":{"type":"string","value":"Simple Link","start":2,"end":13},"anchor":{"type":"string","value":"","start":13,"end":13}},"children":[{"type":"text","text":"Simple Link","start":2,"end":13}],"start":0,"end":15,"rule":"prettylink"}],"start":0,"end":15}]

		);
	});

	it("should parse link with alias and anchor", function () {
		expect(parse("[[Click here|TiddlerTitle^mark123]]")).toEqual(

			[{"type":"element","tag":"p","rule":"parseblock","children":[{"type":"link","attributes":{"to":{"type":"string","value":"TiddlerTitle","start":13,"end":25},"anchor":{"type":"string","value":"mark123","start":26,"end":33}},"children":[{"type":"text","text":"Click here","start":2,"end":12}],"start":0,"end":35,"rule":"prettylink"}],"start":0,"end":35}]

		);
	});

	it("should parse transclusion with anchor", function () {
		const result = parse("{{SomeTitle^myAnchor}}");
		expect(result.length).toBe(1);
		const tiddlerNode = result[0];
		expect(tiddlerNode.type).toBe("tiddler");
		const transclude = tiddlerNode.children[0];
		expect(transclude.type).toBe("transclude");
		expect(transclude.attributes.$tiddler.value).toBe("SomeTitle");
		expect(transclude.attributes.$anchor.value).toBe("myAnchor");
	});

	it("should parse transclusion with anchor range", function () {
		const result = parse("{{SomeTitle^startId^endId}}");
		expect(result.length).toBe(1);
		const tiddlerNode = result[0];
		expect(tiddlerNode.type).toBe("tiddler");
		const transclude = tiddlerNode.children[0];
		expect(transclude.type).toBe("transclude");
		expect(transclude.attributes.$tiddler.value).toBe("SomeTitle");
		expect(transclude.attributes.$anchor.value).toBe("startId");
		expect(transclude.attributes.$anchorEnd.value).toBe("endId");
	});

	it("should parse text reference with anchor range", function () {
		const result = $tw.utils.parseTextReference("MyTitle^blockA^blockZ");
		expect(result.title).toBe("MyTitle");
		expect(result.anchor).toBe("blockA");
		expect(result.anchorEnd).toBe("blockZ");
	});

	it("should parse text reference with single anchor", function () {
		const result = $tw.utils.parseTextReference("MyTitle^singleBlock");
		expect(result.title).toBe("MyTitle");
		expect(result.anchor).toBe("singleBlock");
		expect(result.anchorEnd).toBeUndefined();
	});

	it("should parse heading with anchor", function () {
		const result = parse("!! My Heading ^headingId");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("anchor");
		expect(result[0].attributes.id.value).toBe("headingId");
		expect(result[0].attributes.target.value).toBe("true");
		const heading = result[0].children[0];
		expect(heading.type).toBe("element");
		expect(heading.tag).toBe("h2");
	});

	it("should parse list items with anchors", function () {
		const result = parse("* item A ^listA\n* item B ^listB\n* item C");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("element");
		expect(result[0].tag).toBe("ul");
		// First li is wrapped in target anchor
		expect(result[0].children[0].type).toBe("anchor");
		expect(result[0].children[0].attributes.id.value).toBe("listA");
		expect(result[0].children[0].attributes.target.value).toBe("true");
		// Second li is wrapped in target anchor
		expect(result[0].children[1].type).toBe("anchor");
		expect(result[0].children[1].attributes.id.value).toBe("listB");
		// Third li has no anchor
		expect(result[0].children[2].type).toBe("element");
		expect(result[0].children[2].tag).toBe("li");
	});

	it("assigns each marker to its nearest block only once",function() {
		function targets(nodes) {
			const ids = [];
			nodes.forEach(function(node) {
				if(node.type === "anchor" && node.attributes.target) {
					ids.push(node.attributes.id.value);
				}
				if(node.children) {
					ids.push(...targets(node.children));
				}
			});
			return ids;
		}
		expect(targets(parse("* Parent\n** Child ^note"))).toEqual(["note"]);
		expect(targets(parse("<<<\nhello ^note\n<<<"))).toEqual(["note"]);
		expect(targets(parse("* Parent ^parent\n** Child ^child"))).toEqual(["parent","child"]);
	});

	it("should parse typedblock with anchor (inline syntax)", function () {
		const result = parse("$$$text/plain ^typedId\nhello world\n$$$");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("anchor");
		expect(result[0].attributes.id.value).toBe("typedId");
		expect(result[0].attributes.target.value).toBe("true");
		const inner = result[0].children[0];
		expect(inner.type).toBe("void");
	});

	it("should parse quoteblock with anchor (inline syntax)", function () {
		const result = parse("<<< ^quoteId\nQuote body.\n<<<");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("anchor");
		expect(result[0].attributes.id.value).toBe("quoteId");
		expect(result[0].attributes.target.value).toBe("true");
		const blockquote = result[0].children[0];
		expect(blockquote.type).toBe("element");
		expect(blockquote.tag).toBe("blockquote");
	});

	it("keeps fenced languages literal with or without an anchor", function () {
		["foo--bar","c++","text/plain"].forEach(function(language) {
			const plain = parse("```" + language + "\nbody\n```")[0],
				anchored = parse("```" + language + " ^example\r\nbody\r\n```")[0];
			expect(anchored.type).toBe("anchor");
			expect(anchored.attributes.id.value).toBe("example");
			[plain,anchored.children[0]].forEach(function(block) {
				expect(block.type).toBe("codeblock");
				expect(block.attributes.language.value).toBe(language);
				expect(block.attributes.code.value).toBe("body");
			});
		});
	});

	it("should parse code block without anchor", function () {
		const result = parse("```\nplain code\n```");
		expect(result.length).toBe(1);
		expect(result[0].type).toBe("codeblock");
		expect(result[0].attributes.code.value).toBe("plain code");
	});
});
