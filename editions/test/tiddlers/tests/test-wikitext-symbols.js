/*\
title: test-wikitext-symbols.js
type: application/javascript
tags: [[$:/tags/test-spec]]

The copyright and plusminus rules of the extended-wikitext plugin, requested in
https://github.com/TiddlyWiki/TiddlyWiki5/pull/10026

Reproduce in the browser F12 console, after enabling the symbol rules in
$:/plugins/tiddlywiki/extended-wikitext/settings and reloading:

	$tw.wiki.renderText("text/plain","text/vnd.tiddlywiki","(c) 2026, 20 +- 2")
	// "© 2026, 20 ± 2"

\*/

"use strict";

describe("WikiText symbol rule tests", function() {

	var WikiParser = $tw.Wiki.parsers["text/vnd.tiddlywiki"],
		wiki = $tw.test.wiki();

	wiki.addTiddlers(["copyright","plusminus","trademark","registered","ellipsis"].map(function(rule) {
		return {title: "$:/config/WikiParserRules/Inline/" + rule, text: "enable"};
	}));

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

	it("should turn (c) and (C) into the copyright sign", function() {
		expect(render("(c) 2026 (C)")).toBe("\u00A9 2026 \u00A9");
	});

	it("should turn +- into the plus-minus sign", function() {
		expect(render("20 +- 2")).toBe("20 \u00B1 2");
	});

	it("should turn (tm) and (r) in any case into the trademark and registered signs", function() {
		expect(render("A(tm) B(TM) C(r) D(R)")).toBe("A\u2122 B\u2122 C\u00AE D\u00AE");
	});

	it("should turn exactly three dots into an ellipsis and leave other runs of dots", function() {
		expect(render("Wait... ../path .... end")).toBe("Wait\u2026 ../path .... end");
	});

	it("should be switched off by \\rules except", function() {
		expect(render("\\rules except copyright plusminus trademark registered ellipsis\n(c) 20 +- 2 (tm) (r)...")).toBe("(c) 20 +- 2 (tm) (r)...");
	});

	it("should serialize the symbols byte-exact, keeping the case of (C), (TM) and (R)", function() {
		var text = "(c) 2026 (C) 20 +- 2 A(tm) B(TM) C(r) D(R) wait... ../path ....";
		expect(serialize(text)).toBe(text);
	});

});
