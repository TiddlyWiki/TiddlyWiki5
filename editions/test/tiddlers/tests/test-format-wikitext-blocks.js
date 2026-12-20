/*\
title: test-format-wikitext-blocks.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

describe("format-wikitext block boundaries",function() {
	var format = require("$:/plugins/tiddlywiki/wikitext-serialize/text-operations/format-wikitext.js")["format-wikitext"],
		widget = "<$text text='Hi'/>",
		formatted = '<$text text="Hi"/>';

	function check(text,start,end,expected) {
		var operation = {text: text, selStart: start, selEnd: end},
			cutStart = start === end ? 0 : start,
			cutEnd = start === end ? text.length : end;
		format({},operation);
		expect(operation.cutStart).toBe(cutStart);
		expect(operation.cutEnd).toBe(cutEnd);
		expect(operation.replacement).toBe(expected);
		expect(operation.newSelStart).toBe(cutStart);
		expect(operation.newSelEnd).toBe(cutStart + expected.length);
		return $tw.wiki.parseText("text/vnd.tiddlywiki",text.slice(0,cutStart) + operation.replacement + text.slice(cutEnd)).tree.map(function(node) {
			return node.rule;
		});
	}

	it("keeps a final self-closing widget in block mode with a collapsed caret or full selection",function() {
		var text = widget + "\n";
		expect(check(text,2,2,formatted + "\n")).toEqual(["html"]);
		expect(check(text,0,text.length,formatted + "\n")).toEqual(["html"]);
	});

	it("leaves a widget without a line ending in its paragraph",function() {
		expect(check(widget,0,0,formatted)).toEqual(["parseblock"]);
	});

	it("uses the serializer's single block terminator even with trailing blank lines",function() {
		expect(check(widget + "\n\n  ",0,0,formatted + "\n")).toEqual(["html"]);
		expect(check("<<example>>",0,0,"<<example>>\n")).toEqual(["macrocallblock"]);
	});

	it("does not duplicate a macro line ending outside the selection",function() {
		var prefix = "Before\n\n", macro = "<<example>>";
		["\n","\r\n"].forEach(function(eol) {
			var text = prefix + macro + eol + "After";
			expect(check(text,prefix.length,prefix.length + macro.length,macro)).toEqual(["parseblock","macrocallblock","parseblock"]);
		});
	});

	it("does not add a block terminator to a selected inline macro in the middle or at EOF",function() {
		var macro = "<<example>>";
		["Before ","Before\n"].forEach(function(prefix) {
			var text = prefix + macro;
			expect(check(text + " after",prefix.length,text.length,macro)).toEqual(["parseblock"]);
			expect(check(text,prefix.length,text.length,macro)).toEqual(["parseblock"]);
			expect(check(text,0,text.length,text)).toEqual(["parseblock"]);
			expect(check(text,2,2,text)).toEqual(["parseblock"]);
		});
	});

	it("terminates a real final macro block even after a heading with just one newline",function() {
		var macro = "<<example>>";
		expect(check(macro,0,macro.length,macro + "\n")).toEqual(["macrocallblock"]);
		["Before\n\n","! Heading\n"].forEach(function(prefix) {
			var text = prefix + macro;
			expect(check(text,prefix.length,text.length,macro + "\n").pop()).toBe("macrocallblock");
		});
	});

	it("distinguishes final block and inline macros under a pragma",function() {
		var prefix = "\\define test() hi\n", macro = "<<example>>";
		check(prefix + macro,prefix.length,prefix.length + macro.length,macro + "\n");
		prefix += "Before ";
		check(prefix + macro,prefix.length,prefix.length + macro.length,macro);
	});

	it("keeps a whole or split paragraph separator at the start of a selection",function() {
		["\n","\r\n"].forEach(function(eol) {
			var prefix = "Before", text = prefix + eol + eol + widget;
			for(var start = prefix.length; start < prefix.length + 2 * eol.length; start++) {
				var expected = text.slice(start,text.length - widget.length) + formatted;
				expect(check(text,start,text.length,expected)).toEqual(["parseblock","parseblock"]);
				expect(check(text + " after",start,text.length,expected)).toEqual(["parseblock","parseblock"]);
			}
			expect(check(text,prefix.length,prefix.length + 2 * eol.length,eol + eol)).toEqual(["parseblock","parseblock"]);
			expect(check(text + "\n",prefix.length,text.length + 1,eol + eol + formatted + "\n")).toEqual(["parseblock","html"]);
		});
	});

	it("keeps the distinction between a soft break and a blank line after a selected widget",function() {
		expect(check(widget + "\nAfter",0,widget.length + 1,formatted + "\n")).toEqual(["parseblock"]);
		expect(check(widget + "\n\nAfter",0,widget.length + 1,formatted + "\n")).toEqual(["html","parseblock"]);
	});

	it("keeps paragraph whitespace and separators split across the selection boundary",function() {
		check("One  \t",0,0,"One  \t");
		check("One\n",0,0,"One\n");
		expect(check("One\n\nTwo",0,4,"One\n")).toEqual(["parseblock","parseblock"]);
		expect(check("One\n\nTwo",0,5,"One\n\n")).toEqual(["parseblock","parseblock"]);
	});
});
