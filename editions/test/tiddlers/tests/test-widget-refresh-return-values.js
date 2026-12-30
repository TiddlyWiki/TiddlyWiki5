/*\
title: test-widget-refresh-return-values.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the values returned by the refresh() method of widgets that rebuild themselves.

This has to be a JS spec because the return value of refresh() is not observable from wikitext, and the element widget case needs a th-rendering-element hook.

\*/

"use strict";

describe("Widget refresh return values", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	var wiki;

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddler({title: "Source",text: "one"});
	});

	function render(text) {
		var parser = wiki.parseText("text/vnd.tiddlywiki",text,{parseAsInline: true}),
			widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument}),
			wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		return {widgetNode: widgetNode,wrapper: wrapper,child: widgetNode.children[0]};
	}

	it("refreshSelf() returns true", function() {
		var rendered = render("<div>text</div>");
		expect(rendered.child.refreshSelf()).toBe(true);
	});

	describe("element widget replaced by the th-rendering-element hook", function() {

		var hook = function(parseTreeNodes,elementWidget) {
			return elementWidget.tag === "div" ? [{type: "text",text: "replaced"}] : parseTreeNodes;
		};

		beforeEach(function() {
			$tw.hooks.addHook("th-rendering-element",hook);
		});

		afterEach(function() {
			$tw.hooks.removeHook("th-rendering-element",hook);
		});

		it("returns true from refresh() when a changed attribute rebuilds it", function() {
			var rendered = render("<div class={{Source}}>text</div>");
			expect(rendered.child.isReplaced).toBe(true);
			wiki.addTiddler({title: "Source",text: "two"});
			expect(rendered.child.refresh({"Source": {modified: true}})).toBe(true);
			expect(rendered.wrapper.textContent).toBe("replaced");
		});

		it("reports the refresh to its parent", function() {
			var rendered = render("<div class={{Source}}>text</div>");
			wiki.addTiddler({title: "Source",text: "two"});
			expect(rendered.widgetNode.refresh({"Source": {modified: true}})).toBe(true);
		});

	});

});
