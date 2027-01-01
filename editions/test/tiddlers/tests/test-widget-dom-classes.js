/*\
title: test-widget-dom-classes.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for Widget.prototype.applyDomNodeClasses and the widgets that use it

\*/

"use strict";

describe("Widget DOM node classes", function() {

	const Widget = require("$:/core/modules/widgets/widget.js").widget;

	function createElement(classString) {
		const domNode = $tw.fakeDocument.createElement("div");
		if(classString !== undefined) {
			domNode.setAttribute("class",classString);
		}
		return domNode;
	}

	function apply(domNode,options) {
		const widget = new Widget({type: "widget", attributes: {}},{wiki: new $tw.Wiki(), document: $tw.fakeDocument});
		return widget.applyDomNodeClasses(domNode,options);
	}

	describe("applyDomNodeClasses", function() {

		it("replaces all classes when there is no old class string", function() {
			[{},{oldClassString: undefined},{oldClassString: null}].forEach(function(options) {
				const domNode = createElement("x y");
				apply(domNode,Object.assign({newClassString: "a b"},options));
				expect(domNode.getAttribute("class")).toBe("a b");
			});
		});

		it("keeps other classes when there is an old class string", function() {
			const domNode = createElement("a b dynamic");
			apply(domNode,{oldClassString: "a b", newClassString: "c"});
			expect(domNode.getAttribute("class")).toBe("dynamic c");
		});

		it("removes the old classes when the new class string is empty", function() {
			const domNode = createElement("a dynamic");
			apply(domNode,{oldClassString: "a", newClassString: ""});
			expect(domNode.getAttribute("class")).toBe("dynamic");
		});

		it("includes reserved classes once, given as a string or an array", function() {
			["r s",["r","s"]].forEach(function(reserved) {
				const domNode = createElement("r a");
				apply(domNode,{oldClassString: "r a", newClassString: "s  b", reservedClasses: reserved});
				expect(domNode.getAttribute("class")).toBe("s b r");
			});
		});

		it("returns the new class string without the reserved classes", function() {
			expect(apply(createElement(),{newClassString: "a", reservedClasses: "r"})).toBe("a");
		});

		it("returns the old class string when domNode is not an element", function() {
			expect(apply(null,{oldClassString: "a", newClassString: "b"})).toBe("a");
			expect(apply($tw.fakeDocument.createTextNode("x"),{newClassString: "b"})).toBe("");
		});

	});

	describe("on refresh", function() {

		// Render a widget whose class attribute is transcluded from a tiddler
		function renderWidget(widgetName,initialClass) {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "cls", text: initialClass});
			const parser = wiki.parseText("text/vnd.tiddlywiki",`<$${widgetName} class={{cls}}>x</$${widgetName}>`,{parseAsInline: true});
			const rootWidget = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			const container = $tw.fakeDocument.createElement("div");
			rootWidget.render(container,null);
			let widget = rootWidget;
			while(widget.parseTreeNode.type !== widgetName) {
				widget = widget.children[0];
			}
			return {
				domNode: widgetName === "edit-text" ? widget.engine.domNode : widget.domNodes[0],
				setClass: function(value) {
					wiki.addTiddler({title: "cls", text: value});
					rootWidget.refresh({"cls": {modified: true}},container,null);
				}
			};
		}

		function getClasses(domNode) {
			return (domNode.getAttribute("class") || "").split(" ").filter(Boolean).sort();
		}

		const widgets = {
			"button": [],
			"draggable": ["tc-draggable"],
			"droppable": ["tc-droppable"],
			"reveal": ["tc-reveal"],
			"eventcatcher": ["tc-eventcatcher"],
			"keyboard": ["tc-keyboard"],
			"scrollable": ["tc-scrollable"],
			"edit-text": []
		};

		Object.keys(widgets).forEach(function(widgetName) {
			["a b",""].forEach(function(initialClass) {
				it(`updates the classes of $${widgetName} starting from "${initialClass}"`, function() {
					const rendered = renderWidget(widgetName,initialClass);
					const initialClasses = getClasses(rendered.domNode);
					const added = initialClass.split(" ").filter(Boolean);
					// Classes that the widget sets itself, apart from the class attribute
					const own = initialClasses.filter((c) => !added.includes(c));
					widgets[widgetName].forEach((c) => expect(own).toContain(c));
					rendered.domNode.setAttribute("class",initialClasses.concat("dynamic").join(" "));
					rendered.setClass("c d");
					expect(getClasses(rendered.domNode)).toEqual(own.concat("dynamic","c","d").sort());
					rendered.setClass("");
					expect(getClasses(rendered.domNode)).toEqual(own.concat("dynamic").sort());
				});
			});
		});

	});

});
