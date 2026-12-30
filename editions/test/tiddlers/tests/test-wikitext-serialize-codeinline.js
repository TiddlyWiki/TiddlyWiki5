/*\
title: test-wikitext-serialize-codeinline.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Inline code built by an editor must survive backtick delimiter collisions (#9898).
\*/

"use strict";

describe("WikiText serialize inline code delimiters", function() {

	function renderText(source) {
		var parser = $tw.wiki.parseText("text/vnd.tiddlywiki",source),
			widget = $tw.wiki.makeWidget(parser),
			container = $tw.fakeDocument.createElement("div");
		widget.render(container,null);
		return container.textContent;
	}

	// The parser cannot produce these code bodies, so each test builds the tree by hand,
	// as an editor would, serializes it and checks that the rendered text is unchanged.
	//
	// Manual replay:
	// 1. Open empty.html and import the plugin $:/plugins/tiddlywiki/wikitext-serialize
	// 2. Paste this helper into the F12 browser console:
	//
	//	var check = function(code) {
	//		var out = $tw.utils.serializeWikitextParseTree([{type: "element", tag: "p", rule: "parseblock",
	//			children: [{type: "element", tag: "code", rule: "codeinline", children: [{type: "text", text: code}]}]}]);
	//		return {out: out, ok: $tw.wiki.renderText("text/plain","text/vnd.tiddlywiki",out) === code};
	//	};
	//
	// 3. Run check() with each case below. Every call must return ok: true, and out must be:
	//
	//	check("a`b") -> "``a`b``\n\n"
	//	check("before``after") -> "<code>before&#96;&#96;after</code>\n\n"
	//	check("value`") -> "<code>value&#96;</code>\n\n"
	//	check("`value`") -> "<code>&#96;value&#96;</code>\n\n"
	//	check("before\n```\nafter") -> "<code>before&#10;&#96;&#96;&#96;&#10;after</code>\n\n"
	//	check("`js\nbody") -> "<code>&#96;js&#10;body</code>\n\n"
	//	check("before``after\tend") -> "<code>before&#96;&#96;after&#09;end</code>\n\n"
	//	check("before``after __x__") -> "<code>before&#96;&#96;after &#95;&#95;x&#95;&#95;</code>\n\n"
	//	check("``<&amp;> ''bold'' <<now>> {{X}} 中文 📝") -> "<code>&#96;&#96;&#60;&#38;amp&#59;&#62; &#39;&#39;bold&#39;&#39; &#60;&#60;now&#62;&#62; &#123;&#123;X&#125;&#125; &#20013;&#25991; &#128221;</code>\n\n"
	//
	// Without the fix only "a`b" returns ok: true; the others lose or reinterpret backticks.
	["a`b", "before``after", "value`", "`value`", "before\n```\nafter", "`js\nbody", "before``after\tend", "before``after __x__", "``<&amp;> ''bold'' <<now>> {{X}} 中文 📝"].forEach(function(code) {
		it("retains literal inline code: " + JSON.stringify(code), function() {
			var output = $tw.utils.serializeWikitextParseTree([{
				type: "element",
				tag: "p",
				rule: "parseblock",
				children: [{type: "element", tag: "code", rule: "codeinline", children: [{type: "text", text: code}]}]
			}]);
			expect(renderText(output)).toBe(code);
		});
	});
});
