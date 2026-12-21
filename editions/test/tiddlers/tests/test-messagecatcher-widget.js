/*\
title: test-messagecatcher-widget.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that the messagecatcher widget replaces its message handlers when it is re-rendered by a refresh.

This has to be a JS spec because wikitext tests cannot dispatch messages into the rendered widget tree.

\*/

"use strict";

describe("Messagecatcher widget refresh", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	var MESSAGE = "tm-test-message-m1a";

	var wiki;

	beforeEach(function() {
		wiki = new $tw.Wiki();
	});

	function setActions(text) {
		wiki.addTiddler({title: "Actions",text: text});
	}

	// Renders a messagecatcher with its actions attribute taken from the "Actions" tiddler
	function render() {
		var parser = wiki.parseText("text/vnd.tiddlywiki","<$messagecatcher type=\"" + MESSAGE + "\" actions={{Actions}}>content</$messagecatcher>",{parseAsInline: true}),
			widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument}),
			wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		return {widgetNode: widgetNode,catcher: widgetNode.children[0]};
	}

	function changeActions(rendered,text) {
		setActions(text);
		rendered.widgetNode.refresh({"Actions": {modified: true}});
	}

	function dispatch(rendered) {
		return rendered.catcher.dispatchEvent({type: MESSAGE,paramObject: {}});
	}

	function listenerCount(rendered) {
		return (rendered.catcher.eventListeners[MESSAGE] || []).length;
	}

	function hasRun(title) {
		return wiki.tiddlerExists(title);
	}

	it("runs the actions on the initial render", function() {
		setActions("<$action-setfield $tiddler=\"RanA\" text=\"yes\"/>");
		var rendered = render();
		expect(listenerCount(rendered)).toBe(1);
		expect(dispatch(rendered)).toBe(false);
		expect(hasRun("RanA")).toBe(true);
	});

	it("only runs the new actions after the actions attribute changes", function() {
		setActions("<$action-setfield $tiddler=\"RanA\" text=\"yes\"/>");
		var rendered = render();
		var catcher = rendered.catcher;
		changeActions(rendered,"<$action-setfield $tiddler=\"RanB\" text=\"yes\"/>");
		// The refresh re-renders the same widget instance, which must not keep the old handler
		expect(rendered.widgetNode.children[0]).toBe(catcher);
		expect(listenerCount(rendered)).toBe(1);
		dispatch(rendered);
		expect(hasRun("RanB")).toBe(true);
		expect(hasRun("RanA")).toBe(false);
	});

	it("keeps a single handler across repeated refreshes", function() {
		setActions("<$action-setfield $tiddler=\"RanA\" text=\"yes\"/>");
		var rendered = render();
		changeActions(rendered,"<$action-setfield $tiddler=\"RanB\" text=\"yes\"/>");
		changeActions(rendered,"<$action-setfield $tiddler=\"RanC\" text=\"yes\"/>");
		expect(listenerCount(rendered)).toBe(1);
		dispatch(rendered);
		expect(hasRun("RanC")).toBe(true);
		expect(hasRun("RanA")).toBe(false);
		expect(hasRun("RanB")).toBe(false);
	});

	it("stops handling the message when the actions attribute is emptied", function() {
		setActions("<$action-setfield $tiddler=\"RanA\" text=\"yes\"/>");
		var rendered = render();
		changeActions(rendered,"");
		expect(listenerCount(rendered)).toBe(0);
		expect(dispatch(rendered)).toBe(true);
		expect(hasRun("RanA")).toBe(false);
	});

	it("clears the listeners when the widget is destroyed", function() {
		setActions("<$action-setfield $tiddler=\"RanA\" text=\"yes\"/>");
		var rendered = render();
		rendered.widgetNode.destroy();
		expect(listenerCount(rendered)).toBe(0);
	});

});
