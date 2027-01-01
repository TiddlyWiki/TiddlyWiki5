/*\
title: test-draggable.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the draggable widget and the list-tagged-draggable macro.

\*/

"use strict";

describe("Draggable", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	function render(text) {
		var wiki = new $tw.Wiki();
		wiki.addTiddlers([
			$tw.wiki.getTiddler("$:/core/macros/list"),
			$tw.wiki.getTiddler("$:/core/wiki/macros/dragndrop"),
			{title: "Alpha", tags: "Subject"},
			{title: "Beta", tags: "Subject"},
			{title: "Subject", list: "Alpha Beta"}
		]);
		var parser = wiki.parseText("text/vnd.tiddlywiki","\\import [[$:/core/macros/list]]\n" + text),
			widgetNode = new widget.widget({type: "widget", children: parser.tree},{
				wiki: wiki,
				document: $tw.fakeDocument
			}),
			wrapper = $tw.fakeDocument.createElement("div");
		$tw.fakeDocument.setSequenceNumber(0);
		widgetNode.render(wrapper,null);
		return {wiki: wiki, widgetNode: widgetNode, wrapper: wrapper};
	}

	function findDraggables(widgetNode,results) {
		results = results || [];
		if(widgetNode.parseTreeNode && widgetNode.parseTreeNode.type === "draggable") {
			results.push(widgetNode);
		}
		$tw.utils.each(widgetNode.children,function(child) {
			findDraggables(child,results);
		});
		return results;
	}

	it("should keep track of its element once", function() {
		var draggables = findDraggables(render("<$draggable tiddler='Alpha'>Alpha</$draggable>").widgetNode);
		expect(draggables.length).toBe(1);
		expect(draggables[0].domNodes.length).toBe(1);
	});

	it("should run the startactions and endactions of list-tagged-draggable", function() {
		var rendered = render("<<list-tagged-draggable tag:'Subject' startactions:'<$action-setfield $tiddler=Started item=<<currentTiddler>> dragged=<<actionTiddler>>/>' endactions:'<$action-setfield $tiddler=Ended item=<<currentTiddler>> dragged=<<actionTiddler>>/>'>>"),
			wiki = rendered.wiki,
			beta = findDraggables(rendered.widgetNode)[1];
		beta.invokeActionString(beta.startActions,beta,null,{actionTiddler: "Beta"});
		expect(wiki.getTiddler("Started") && wiki.getTiddler("Started").fields.item).toBe("Beta");
		expect(wiki.getTiddler("Started") && wiki.getTiddler("Started").fields.dragged).toBe("Beta");
		expect(wiki.tiddlerExists("Ended")).toBe(false);
		beta.invokeActionString(beta.endActions,beta,null,{actionTiddler: "Beta"});
		expect(wiki.getTiddler("Ended") && wiki.getTiddler("Ended").fields.item).toBe("Beta");
		expect(wiki.getTiddler("Ended") && wiki.getTiddler("Ended").fields.dragged).toBe("Beta");
		// The list looks after the drag itself as well
		expect(wiki.filterTiddlers("[tag[$:/tags/dragState]]")).toEqual([]);
	});

	it("should use the elementTag of list-tagged-draggable for the items", function() {
		function countItems(params,tag) {
			return render("<<list-tagged-draggable tag:'Subject'" + params + ">>").wrapper.innerHTML.split("<" + tag + " class=\"tc-menu-list-item").length - 1;
		}
		expect(countItems("","div")).toBe(2);
		expect(countItems(" elementTag:'li'","li")).toBe(2);
		expect(countItems(" elementTag:'li'","div")).toBe(0);
	});

});
