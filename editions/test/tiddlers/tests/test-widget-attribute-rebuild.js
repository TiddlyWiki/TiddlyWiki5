/*\
title: test-widget-attribute-rebuild.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that changing the tag or type attribute rebuilds the edit-text widget. This is a JS spec because the node
rendering of edit-text always produces a textarea, so the change is not visible in wikitext test output.

\*/

"use strict";

describe("edit-text widget attribute rebuild",function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	["tag","type"].forEach(function(attribute) {
		it("rebuilds when the " + attribute + " attribute changes",function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "Source",text: attribute === "tag" ? "input" : "text"},
				{title: "Target",text: "content"}
			]);
			var parser = wiki.parseText("text/vnd.tiddlywiki","<$edit-text tiddler='Target' " + attribute + "={{Source}}/>",{parseAsInline: true}),
				widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument}),
				wrapper = $tw.fakeDocument.createElement("div");
			widgetNode.render(wrapper,null);
			var editText = widgetNode.children[0],
				domNode = editText.domNodes[0],
				before = editText.engine;
			wiki.addTiddler({title: "Source",text: attribute === "tag" ? "textarea" : "password"});
			// The tag or type is read from the attribute, so a change must rebuild the widget
			expect(widgetNode.refresh({Source: true})).toBe(true);
			expect(editText.engine === before).toBe(false);
			expect(editText.domNodes[0] === domNode).toBe(false);
		});
	});

});
