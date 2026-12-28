/*\
title: test-widget-droppable.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for the enable and stopPropagation attributes of the droppable widget. These need JS specs because wikitext
tests cannot dispatch drag events.

\*/

"use strict";

describe("Droppable widget", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	var originalKeyboardManager,
		originalBrowser;

	beforeEach(function() {
		originalKeyboardManager = $tw.keyboardManager;
		originalBrowser = $tw.browser;
		$tw.browser = {};
		$tw.keyboardManager = {
			getEventModifierKeyDescriptor: function() { return "normal"; }
		};
	});

	afterEach(function() {
		$tw.keyboardManager = originalKeyboardManager;
		$tw.browser = originalBrowser;
	});

	function render(text,wiki) {
		var parser = wiki.parseText("text/vnd.tiddlywiki",text,{parseAsInline: true}),
			widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument});
		widgetNode.render($tw.fakeDocument.createElement("div"),null);
		return widgetNode;
	}

	function findAll(node,type,results) {
		results = results || [];
		if(node.parseTreeNode && node.parseTreeNode.type === type) {
			results.push(node);
		}
		node.children.forEach(function(child) {
			findAll(child,type,results);
		});
		return results;
	}

	// Call a handler on each widget from the inside out, as DOM bubbling would
	function dispatch(widgets,handler) {
		var event = {
			target: {tagName: "DIV"},
			defaultPrevented: false,
			stopped: false,
			preventDefault: function() { this.defaultPrevented = true; },
			stopPropagation: function() { this.stopped = true; },
			dataTransfer: {
				types: ["text/vnd.tiddler"],
				getData: function(type) {
					return type === "text/vnd.tiddler" ? JSON.stringify([{title: "Item"}]) : "";
				}
			}
		};
		for(var i = 0; i < widgets.length && !event.stopped; i++) {
			widgets[i][handler](event);
		}
		return event;
	}

	function log(name) {
		return "<$action-listops $tiddler='Log' $subfilter='" + name + "'/>";
	}

	// Drop onto an inner widget nested in an outer one and report who received it
	function dropNested(innerAttributes) {
		var wiki = new $tw.Wiki(),
			root = render('<$droppable actions="""' + log("outer") + '"""><$droppable ' + innerAttributes + '>x</$droppable></$droppable>',wiki),
			widgets = findAll(root,"droppable").reverse();
		dispatch(widgets,"handleDropEvent");
		return wiki.getTiddlerList("Log").join(" ");
	}

	var actions = ' actions="""' + log("inner") + '"""',
		listActions = ' listActions="""' + log("inner") + '"""';

	it("consumes by default, with or without actions",function() {
		expect(dropNested(actions)).toBe("inner");
		expect(dropNested("")).toBe("");
	});

	it("consumes with onaction only if there are actions or listActions",function() {
		expect(dropNested('stopPropagation="onaction"' + actions)).toBe("inner");
		expect(dropNested('stopPropagation="onaction"' + listActions)).toBe("inner");
		expect(dropNested('stopPropagation="onaction"')).toBe("outer");
	});

	it("passes items on with never, after performing any actions",function() {
		expect(dropNested('stopPropagation="never"' + actions)).toBe("inner outer");
		expect(dropNested('stopPropagation="never"')).toBe("outer");
	});

	it("ignores drags when disabled, whatever stopPropagation says",function() {
		["always","onaction","never"].forEach(function(value) {
			expect(dropNested('enable="no" stopPropagation="' + value + '"' + actions)).toBe("outer");
		});
	});

	it("does not touch any drag event when disabled",function() {
		var root = render('<$droppable enable="no"' + actions + '>x</$droppable>',new $tw.Wiki()),
			widgets = findAll(root,"droppable");
		["handleDragEnterEvent","handleDragOverEvent","handleDragLeaveEvent","handleDropEvent"].forEach(function(handler) {
			var event = dispatch(widgets,handler);
			expect(event.defaultPrevented).toBe(false);
			expect(event.stopped).toBe(false);
		});
	});

	it("updates enable and disabledClass in place",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler({title: "Enable",text: "yes"});
		var root = render('<$droppable class="box" disabledClass="off" enable={{Enable}}' + actions + '>x</$droppable>',wiki),
			droppable = findAll(root,"droppable")[0],
			domNode = droppable.domNodes[0];
		function setEnable(value) {
			wiki.addTiddler({title: "Enable",text: value});
			root.refresh({Enable: {modified: true}});
		}
		function classes() {
			return domNode.getAttribute("class").split(" ").sort().join(" ");
		}
		setEnable("no");
		expect(droppable.domNodes[0] === domNode).toBe(true);
		expect(classes()).toBe("box off tc-droppable");
		expect(dispatch([droppable],"handleDropEvent").defaultPrevented).toBe(false);
		setEnable("yes");
		expect(droppable.domNodes[0] === domNode).toBe(true);
		expect(classes()).toBe("box tc-droppable");
		expect(dispatch([droppable],"handleDropEvent").defaultPrevented).toBe(true);
	});
});
