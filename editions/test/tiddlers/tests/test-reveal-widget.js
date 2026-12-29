/*\
title: test-reveal-widget.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the reveal widget's open and close animations without retain. Animations only exist in the browser, so a
stub animator is installed that records the animations and lets the tests complete them by hand.

\*/

"use strict";

describe("Reveal widget animation without retain", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	var STATE = "$:/state/reveal-test",
		originalAnim,
		performed,
		wiki;

	beforeEach(function() {
		originalAnim = $tw.anim;
		performed = [];
		$tw.anim = {
			perform: function(type,domNode,options) {
				performed.push({type: type,domNode: domNode,options: options || {}});
			}
		};
		wiki = new $tw.Wiki();
	});

	afterEach(function() {
		$tw.anim = originalAnim;
	});

	function setState(value) {
		wiki.addTiddler({title: STATE,text: value});
	}

	// Renders the reveal as the only child of a wrapper widget so that tests can refresh and replace it
	function render(attributes) {
		var parser = wiki.parseText("text/vnd.tiddlywiki","<$reveal state=\"" + STATE + "\" type=\"match\" text=\"yes\" " + (attributes || "") + ">content</$reveal>",{parseAsInline: true}),
			widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument}),
			wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		return {widgetNode: widgetNode,wrapper: wrapper,reveal: widgetNode.children[0]};
	}

	function refresh(rendered) {
		var changes = {};
		changes[STATE] = true;
		rendered.widgetNode.refresh(changes);
	}

	function isHidden(domNode) {
		return domNode.getAttribute("hidden") === "true";
	}

	function lastPerformed() {
		return performed[performed.length - 1];
	}

	it("renders the children before the open animation and keeps the same DOM node", function() {
		setState("no");
		var rendered = render("animate=\"yes\"");
		var domNode = rendered.reveal.domNodes[0];
		expect(isHidden(domNode)).toBe(true);
		expect(rendered.reveal.children.length).toBe(0);
		setState("yes");
		refresh(rendered);
		expect(rendered.reveal.domNodes[0] === domNode).toBe(true);
		expect(rendered.reveal.children.length).toBe(1);
		expect(domNode.textContent).toBe("content");
		expect(isHidden(domNode)).toBe(false);
		expect(performed.length).toBe(1);
		expect(lastPerformed().type).toBe("open");
		expect(lastPerformed().domNode === domNode).toBe(true);
	});

	it("keeps the children during the close animation and removes them when it completes", function() {
		setState("yes");
		var rendered = render("animate=\"yes\"");
		var domNode = rendered.reveal.domNodes[0];
		expect(rendered.reveal.children.length).toBe(1);
		setState("no");
		refresh(rendered);
		expect(performed.length).toBe(1);
		expect(lastPerformed().type).toBe("close");
		// Still fully rendered while animating
		expect(rendered.reveal.domNodes[0] === domNode).toBe(true);
		expect(rendered.reveal.children.length).toBe(1);
		expect(isHidden(domNode)).toBe(false);
		// Completing the animation discards the children and hides the widget
		lastPerformed().options.callback();
		expect(rendered.reveal.children.length).toBe(0);
		expect(rendered.reveal.domNodes.length).toBe(1);
		expect(isHidden(rendered.reveal.domNodes[0])).toBe(true);
		expect(rendered.reveal.domNodes[0].textContent).toBe("");
		expect(rendered.wrapper.children.length).toBe(1);
		expect(rendered.wrapper.children[0] === rendered.reveal.domNodes[0]).toBe(true);
	});

	it("can be reopened after the close animation has completed", function() {
		setState("yes");
		var rendered = render("animate=\"yes\"");
		setState("no");
		refresh(rendered);
		lastPerformed().options.callback();
		setState("yes");
		refresh(rendered);
		expect(lastPerformed().type).toBe("open");
		expect(rendered.reveal.children.length).toBe(1);
		expect(rendered.reveal.domNodes[0].textContent).toBe("content");
		expect(isHidden(rendered.reveal.domNodes[0])).toBe(false);
	});

	it("keeps the children if it is reopened before the close animation completes", function() {
		setState("yes");
		var rendered = render("animate=\"yes\"");
		setState("no");
		refresh(rendered);
		var closing = lastPerformed();
		setState("yes");
		refresh(rendered);
		expect(lastPerformed().type).toBe("open");
		closing.options.callback();
		expect(rendered.reveal.children.length).toBe(1);
		expect(isHidden(rendered.reveal.domNodes[0])).toBe(false);
	});

	it("does not refresh itself if it was removed during the close animation", function() {
		setState("yes");
		var rendered = render("animate=\"yes\"");
		setState("no");
		refresh(rendered);
		var closing = lastPerformed();
		// Remove the reveal in the same way as a parent widget being refreshed
		rendered.widgetNode.removeChildDomNodes();
		expect(rendered.wrapper.children.length).toBe(0);
		expect(function() {
			closing.options.callback();
		}).not.toThrow();
		expect(rendered.wrapper.children.length).toBe(0);
	});

	it("does not refresh itself if it was re-rendered during the close animation", function() {
		setState("yes");
		var rendered = render("animate=\"yes\"");
		setState("no");
		refresh(rendered);
		var closing = lastPerformed(),
			closingDomNode = rendered.reveal.domNodes[0];
		rendered.reveal.refreshSelf();
		var replacementDomNode = rendered.reveal.domNodes[0];
		expect(replacementDomNode === closingDomNode).toBe(false);
		closing.options.callback();
		expect(rendered.reveal.domNodes[0] === replacementDomNode).toBe(true);
		expect(rendered.wrapper.children.length).toBe(1);
	});

	it("still replaces the content without animating when animate is not set", function() {
		setState("no");
		var rendered = render();
		var domNode = rendered.reveal.domNodes[0];
		setState("yes");
		refresh(rendered);
		expect(performed.length).toBe(0);
		expect(rendered.reveal.domNodes[0] === domNode).toBe(false);
		expect(rendered.reveal.domNodes[0].textContent).toBe("content");
		setState("no");
		refresh(rendered);
		expect(performed.length).toBe(0);
		expect(rendered.reveal.children.length).toBe(0);
		expect(isHidden(rendered.reveal.domNodes[0])).toBe(true);
	});

	it("still retains the children when hidden if retain is yes", function() {
		setState("yes");
		var rendered = render("animate=\"yes\" retain=\"yes\"");
		var domNode = rendered.reveal.domNodes[0];
		setState("no");
		refresh(rendered);
		expect(lastPerformed().type).toBe("close");
		lastPerformed().options.callback();
		expect(rendered.reveal.domNodes[0] === domNode).toBe(true);
		expect(rendered.reveal.children.length).toBe(1);
		expect(isHidden(domNode)).toBe(true);
	});

});
