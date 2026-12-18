/*\
title: test-wikitext-arrow.js
type: application/javascript
tags: [[$:/tags/test-spec]]

The arrow and doublearrow rules of the extended-wikitext plugin, requested in
https://github.com/TiddlyWiki/TiddlyWiki5/pull/10026

Reproduce in the browser F12 console:

	$tw.wiki.renderText("text/plain","text/vnd.tiddlywiki","a <-> b -> c <- d")
	// "a ↔ b → c ← d"

\*/

"use strict";

describe("WikiText arrow rule tests", function() {

	var wiki = $tw.test.wiki();

	function render(text) {
		return wiki.renderText("text/plain","text/vnd.tiddlywiki",text);
	}

	it("should turn single arrows into arrow characters", function() {
		expect(render("a <-> b -> c <- d")).toBe("a \u2194 b \u2192 c \u2190 d");
	});

	it("should turn double arrows into double arrow characters", function() {
		expect(render("a <=> b => c <= d")).toBe("a \u21D4 b \u21D2 c \u21D0 d");
	});

	it("should be switched off by \\rules except", function() {
		expect(render("\\rules except arrow doublearrow\na -> b => c")).toBe("a -> b => c");
	});

});
