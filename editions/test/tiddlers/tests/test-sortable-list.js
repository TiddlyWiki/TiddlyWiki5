/*\
title: test-sortable-list.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that list-tagged-draggable reorders through its droppable widgets. This needs a JS spec because it
dispatches into the rendered widget tree.

\*/

"use strict";

describe("Sortable list drag and drop", function() {

	var originalKeyboardManager;

	beforeEach(function() {
		originalKeyboardManager = $tw.keyboardManager;
		$tw.keyboardManager = {getEventModifierKeyDescriptor: function() { return ""; }};
	});

	afterEach(function() {
		$tw.keyboardManager = originalKeyboardManager;
	});

	function findDroppables(widget,found) {
		if(widget.droppableActions !== undefined) {
			found.push(widget);
		}
		widget.children.forEach(function(child) {
			findDroppables(child,found);
		});
		return found;
	}

	function setup() {
		var wiki = $tw.test.wiki();
		wiki.addTiddler($tw.wiki.getTiddler("$:/core/macros/list"));
		wiki.addTiddler({title: "Subject", list: "Alpha Beta Gamma"});
		["Alpha","Beta","Gamma"].forEach(function(title) {
			wiki.addTiddler({title: title, tags: "Subject"});
		});
		var parser = wiki.parseText("text/vnd.tiddlywiki","\\import [[$:/core/macros/list]]\n\n<<list-tagged-draggable tag:'Subject'>>"),
			widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
		widgetNode.render($tw.fakeDocument.createElement("div"),null);
		return {wiki: wiki, widgetNode: widgetNode, droppables: findDroppables(widgetNode,[])};
	}

	it("moves an item before the one it is dropped on", function() {
		var test = setup();
		test.droppables[0].performActions("Gamma",{});
		expect(test.wiki.getTiddlerList("Subject")).toEqual(["Gamma","Alpha","Beta"]);
		expect(test.wiki.getTiddlerText("$:/temp/list-tagged-draggable/dropped/Subject")).toBe("Gamma");
	});

	it("moves an item to the end when dropped after the last one", function() {
		var test = setup();
		test.droppables[3].performActions("Alpha",{});
		expect(test.wiki.getTiddlerList("Subject")).toEqual(["Beta","Gamma","Alpha"]);
	});

	it("refuses a drop just before or after the dragged item",function() {
		var test = setup();
		function effects() {
			return test.droppables.map(function(droppable) { return droppable.droppableEffect; }).join(" ");
		}
		function drag(title) {
			var changes = {"$:/temp/list-tagged-draggable/dragging/Subject": {modified: true}};
			test.wiki.addTiddler({title: "$:/temp/list-tagged-draggable/dragging/Subject",text: title});
			test.widgetNode.refresh(changes);
		}
		drag("Alpha");
		expect(effects()).toBe("none none copy copy");
		drag("Gamma");
		expect(effects()).toBe("copy copy none none");
	});
});
