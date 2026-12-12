/*\
title: test-html-toggles.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for switching off HTML elements and widgets individually with "html.element" and "html.widget"

\*/

"use strict";

describe("HTML element and widget toggles", () => {

	const WikiParser = $tw.Wiki.parsers["text/vnd.tiddlywiki"];

	// The parser caches its rule classes on the WikiParser prototype, so rebuild the cache around each change of config
	function resetRuleCache() {
		delete WikiParser.prototype.pragmaRuleClasses;
		delete WikiParser.prototype.blockRuleClasses;
		delete WikiParser.prototype.inlineRuleClasses;
	}

	// Parse text with the given config tiddlers and return the tags that were recognised
	function tags(text,config,options) {
		const wiki = new $tw.Wiki(),
			found = [],
			walk = (nodes = []) => {
				for(const node of nodes) {
					if(node.rule === "html") {
						found.push(node.tag);
					}
					walk(node.children);
				}
			};
		for(const [title,value] of Object.entries(config || {})) {
			wiki.addTiddler({title: `$:/config/WikiParserRules/${title}`, text: value});
		}
		resetRuleCache();
		try {
			walk(wiki.parseText("text/vnd.tiddlywiki",text,options).tree);
		} finally{
			resetRuleCache();
			$tw.wiki.parseText("text/vnd.tiddlywiki","");
		}
		return found;
	}

	function off(...names) {
		const config = {};
		for(const name of names) {
			config[`Inline/${name}`] = "disable";
			config[`Block/${name}`] = "disable";
		}
		return config;
	}

	const source = "<aside>text</aside> <$text text='x'/>",
		reversed = "<$text text='x'/> <aside>text</aside>",
		blocks = "<aside>\n\ntext\n\n</aside>\n\n<$reveal>\n\ntext\n\n</$reveal>\n\n";

	it("should parse both elements and widgets by default", () => {
		expect(tags(source)).toEqual(["aside","$text"]);
		expect(tags(blocks)).toEqual(["aside","$reveal"]);
	});

	it("should honour the config tiddlers", () => {
		expect(tags(source,off("html.element"))).toEqual(["$text"]);
		expect(tags(source,off("html.widget"))).toEqual(["aside"]);
		expect(tags(blocks,off("html.element"))).toEqual(["$reveal"]);
		expect(tags(source,off("html"))).toEqual([]);
		expect(tags(source,off("html.element","html.widget"))).toEqual([]);
	});

	it("should keep the block and inline config separate", () => {
		const config = {"Block/html.element": "disable"};
		expect(tags("<aside>\n\ntext\n\n</aside>",config)).toEqual(["aside"]);
		expect(tags("<aside>text</aside>",config,{parseAsInline: true})).toEqual(["aside"]);
		expect(tags("<aside>text</aside>",{"Inline/html.element": "disable"},{parseAsInline: true})).toEqual([]);
	});

	it("should keep html meaning both in the rules pragma", () => {
		expect(tags("\\rules only html\n" + source)).toEqual(["aside","$text"]);
		expect(tags("\\rules except html\n" + source)).toEqual([]);
		expect(tags("\\rules only html html.widget\n" + source)).toEqual(["aside","$text"]);
	});

	it("should select toggles in the rules pragma, whichever tag comes first", () => {
		for(const text of[source,reversed]) {
			expect(tags("\\rules only html.widget\n" + text)).toEqual(["$text"]);
			expect(tags("\\rules only html.element\n" + text)).toEqual(["aside"]);
			expect(tags("\\rules except html.widget\n" + text)).toEqual(["aside"]);
			expect(tags("\\rules except html.element\n" + text)).toEqual(["$text"]);
			expect(tags("\\rules except html.element html.widget\n" + text)).toEqual([]);
		}
		expect(tags("\\rules except html.element\n" + blocks)).toEqual(["$reveal"]);
	});

	it("should combine successive pragmas and config", () => {
		expect(tags("\\rules except html.element\n\\rules except html.widget\n" + source)).toEqual([]);
		expect(tags("\\rules only html.element\n\\rules only html\n" + source)).toEqual(["aside"]);
		expect(tags("\\rules only html.widget\n" + source,off("html.widget"))).toEqual([]);
		expect(tags("\\rules only html\n" + source,off("html.widget"))).toEqual(["aside"]);
	});

	it("should list the toggles of a rule separately from the rule names", () => {
		const rules = $tw.wiki.filterTiddlers("[wikiparserrules[block]]");
		expect(rules).toContain("html");
		expect(rules).not.toContain("html.element");
		expect($tw.wiki.filterTiddlers("html [[wikilink]] +[wikiparsertoggles[]]")).toEqual(["html.element","html.widget"]);
	});

	it("should limit a pragma to the parser that reads it", () => {
		const wiki = new $tw.Wiki(),
			render = (text) => wiki.renderText("text/html","text/vnd.tiddlywiki",text),
			text = "<aside>a</aside> <$text text='W'/>",
			both = "<p><aside>a</aside> W</p>";
		resetRuleCache();
		try {
			expect(render(text)).toBe(both);
			// Keep the same rule classes throughout, so that a change made to them would be seen
			const classes = WikiParser.prototype.inlineRuleClasses;
			expect(render("\\rules except html.widget\n" + text)).toBe("<p><aside>a</aside> &lt;$text text='W'/&gt;</p>");
			expect(render(text)).toBe(both);
			expect(WikiParser.prototype.inlineRuleClasses).toBe(classes);
		} finally{
			resetRuleCache();
			$tw.wiki.parseText("text/vnd.tiddlywiki","");
		}
	});

});
