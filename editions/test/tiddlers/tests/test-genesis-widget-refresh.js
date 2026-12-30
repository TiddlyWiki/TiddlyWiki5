/*\
title: test-genesis-widget-refresh.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that the genesis widget does not rebuild on unrelated refreshes for partial $names/$values configurations.
This is a JS spec because it counts rebuilds, which are not visible in wikitext test output.

\*/

"use strict";

describe("Genesis widget refresh",function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	function renderGenesis(attributes,wiki) {
		var parser = wiki.parseText("text/vnd.tiddlywiki","<$genesis " + attributes + ">content</$genesis>",{parseAsInline: true}),
			widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument}),
			wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		var genesis = widgetNode.children[0],
			rebuilds = {count: 0},
			original = genesis.refreshSelf;
		genesis.refreshSelf = function() {
			rebuilds.count++;
			return original.apply(this,arguments);
		};
		return {widgetNode: widgetNode,rebuilds: rebuilds};
	}

	function expectNoRebuild(attributes) {
		var wiki = new $tw.Wiki(),
			rendered = renderGenesis(attributes,wiki);
		rendered.widgetNode.refresh({Unrelated: {modified: true}});
		rendered.widgetNode.refresh({Unrelated: {modified: true}});
		expect(rendered.rebuilds.count).toBe(0);
	}

	it("does not rebuild with $names but no $values",function() {
		expectNoRebuild("$type='div' $names='[[a]]'");
	});

	it("does not rebuild with $values but no $names",function() {
		expectNoRebuild("$type='div' $values='[[a]]'");
	});

	it("does not rebuild with $names and $values but no $type",function() {
		expectNoRebuild("$names='[[a]]' $values='[[b]]'");
	});

	it("does not rebuild with $names and $values but a blank $type",function() {
		expectNoRebuild("$type='' $names='[[a]]' $values='[[b]]'");
	});

	it("does not rebuild with a complete configuration",function() {
		expectNoRebuild("$type='div' $names='[[a]]' $values='[[b]]'");
	});

	it("still rebuilds when the $names filter result changes",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler({title: "Names",text: "a"});
		var rendered = renderGenesis("$type='div' $names='[{Names}]' $values='[[b]]'",wiki);
		wiki.addTiddler({title: "Names",text: "c"});
		rendered.widgetNode.refresh({Names: {modified: true}});
		expect(rendered.rebuilds.count).toBe(1);
	});

});
