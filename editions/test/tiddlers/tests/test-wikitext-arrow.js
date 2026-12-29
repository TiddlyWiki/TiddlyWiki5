/*\
title: test-wikitext-arrow.js
type: application/javascript
tags: [[$:/tags/test-spec]]

The arrow and doublearrow rules of the extended-wikitext plugin, requested in
https://github.com/TiddlyWiki/TiddlyWiki5/pull/10026

Reproduce in the browser F12 console, after enabling both rules in
$:/plugins/tiddlywiki/extended-wikitext/settings and reloading:

	$tw.wiki.renderText("text/plain","text/vnd.tiddlywiki","a <-> b -> c <- d")
	// "a ↔ b → c ← d"

\*/

"use strict";

describe("WikiText arrow rule tests", function() {

	var WikiParser = $tw.Wiki.parsers["text/vnd.tiddlywiki"],
		wiki = $tw.test.wiki();

	wiki.addTiddlers([
		{title: "$:/config/WikiParserRules/Inline/arrow", text: "enable"},
		{title: "$:/config/WikiParserRules/Inline/doublearrow", text: "enable"}
	]);

	// The parser caches the rule config of the first wiki that parses, so rebuild it from this wiki and then from the shared one
	function withRules(callback) {
		delete WikiParser.prototype.inlineRuleClasses;
		try {
			return callback();
		} finally{
			delete WikiParser.prototype.inlineRuleClasses;
			$tw.wiki.parseText("text/vnd.tiddlywiki","");
		}
	}

	function render(text) {
		return withRules(function() {
			return wiki.renderText("text/plain","text/vnd.tiddlywiki",text);
		});
	}

	function serialize(text) {
		return withRules(function() {
			return $tw.utils.serializeWikitextParseTree(wiki.parseText("text/vnd.tiddlywiki",text).tree).trimEnd();
		});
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

	it("should serialize single and double arrows byte-exact", function() {
		var text = "a <-> b -> c <- d\n\na <=> b => c <= d";
		expect(serialize(text)).toBe(text);
	});

	it("should leave arrows alone in a wiki that keeps the rules disabled", function() {
		expect($tw.wiki.renderText("text/plain","text/vnd.tiddlywiki","a -> b => c")).toBe("a -> b => c");
	});

});
