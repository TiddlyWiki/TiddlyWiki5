/*\
title: test-parse-cache.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for wiki.parseWikiTextCached()

\*/

"use strict";

describe("parseWikiTextCached", function() {
	it("should reuse the parse tree for the same text and options", function() {
		var wiki = new $tw.Wiki(),
			block = wiki.parseWikiTextCached("some ''text''");
		expect(wiki.parseWikiTextCached("some ''text''")).toBe(block);
		expect(wiki.parseWikiTextCached("some ''text''",{parseAsInline: true})).not.toBe(block);
		expect(wiki.parseWikiTextCached("some ''text''",{configTrimWhiteSpace: true})).not.toBe(block);
	});

	it("should discard the least recently used texts when full", function() {
		var wiki = new $tw.Wiki(),
			// Three of these exceed the limit of 500000 characters, two do not
			text = function(c) { return c.repeat(200000); },
			a = wiki.parseWikiTextCached(text("a")),
			b = wiki.parseWikiTextCached(text("b"));
		expect(wiki.parseWikiTextCached(text("a"))).toBe(a);
		wiki.parseWikiTextCached(text("c"));
		expect(wiki.parseWikiTextCached(text("a"))).toBe(a);
		expect(wiki.parseWikiTextCached(text("b"))).not.toBe(b);
	});

	it("should cache an oversized definition on its variable", function() {
		var wiki = new $tw.Wiki(),
			body = "x".repeat(600000),
			parses = 0,
			parseText = wiki.parseText;
		wiki.parseText = function(type,text) {
			if(text === body) {
				parses++;
			}
			return parseText.apply(this,arguments);
		};
		var parser = wiki.parseText("text/vnd.tiddlywiki","\\procedure big()\n" + body + "\n\\end\n\n<<big>><<big>>"),
			widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
		widgetNode.render($tw.fakeDocument.createElement("div"),null);
		expect(parses).toBe(1);
	});
});
