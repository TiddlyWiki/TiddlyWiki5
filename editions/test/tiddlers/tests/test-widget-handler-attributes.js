/*\
title: test-widget-handler-attributes.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests that attributes only used inside event handlers (or at positioning time) are read live, so that changing them
takes effect without rebuilding the widget. These need JS specs because they dispatch into the rendered widget tree.

\*/

"use strict";

describe("Handler-time widget attributes", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	var originalKeyboardManager,
		originalAnim;

	beforeEach(function() {
		originalKeyboardManager = $tw.keyboardManager;
		originalAnim = $tw.anim;
		// Minimal stand-in so the handlers can run regardless of the startup state
		$tw.keyboardManager = {
			handleKeydownEvent: function() { return false; },
			getMatchingKeyDescriptor: function() { return {}; },
			parseKeyDescriptors: function() { return [{}]; },
			getEventModifierKeyDescriptor: function() { return ""; },
			lookupNames: []
		};
		$tw.anim = {perform: function() {}};
	});

	afterEach(function() {
		$tw.keyboardManager = originalKeyboardManager;
		$tw.anim = originalAnim;
	});

	function render(text,wiki) {
		var parser = wiki.parseText("text/vnd.tiddlywiki",text,{parseAsInline: true}),
			widgetNode = new widget.widget({type: "widget",children: parser.tree},{wiki: wiki,document: $tw.fakeDocument}),
			wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		return {widgetNode: widgetNode,wrapper: wrapper};
	}

	function find(node,type) {
		if(node.parseTreeNode && node.parseTreeNode.type === type) {
			return node;
		}
		for(var i = 0; i < node.children.length; i++) {
			var result = find(node.children[i],type);
			if(result) {
				return result;
			}
		}
		return undefined;
	}

	function refresh(rendered,titles) {
		var changes = {};
		titles.forEach(function(title) {
			changes[title] = true;
		});
		return rendered.widgetNode.refresh(changes);
	}

	function actionsSetting(marker) {
		return "<$action-setfield $tiddler='Log' text='" + marker + "'/>";
	}

	function logText(wiki) {
		return wiki.getTiddlerText("Log");
	}

	it("checkbox reads actions, checkactions and uncheckactions live",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddlers([
			{title: "A",text: actionsSetting("a1")},
			{title: "C",text: actionsSetting("c1")},
			{title: "U",text: actionsSetting("u1")}
		]);
		var rendered = render("<$checkbox tiddler='T' field='f' checked='yes' unchecked='no' actions={{A}} checkactions={{C}} uncheckactions={{U}}/>",wiki),
			checkbox = find(rendered.widgetNode,"checkbox"),
			input = checkbox.inputDomNode;
		wiki.addTiddlers([
			{title: "A",text: actionsSetting("a2")},
			{title: "C",text: actionsSetting("c2")},
			{title: "U",text: actionsSetting("u2")}
		]);
		refresh(rendered,["A","C","U"]);
		// The DOM node is not rebuilt
		expect(checkbox.inputDomNode === input).toBe(true);
		input.checked = true;
		checkbox.handleChangeEvent(null);
		// actions runs first, then checkactions
		expect(logText(wiki)).toBe("c2");
		input.checked = false;
		checkbox.handleChangeEvent(null);
		expect(logText(wiki)).toBe("u2");
	});

	it("keyboard reads actions live",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler({title: "A",text: actionsSetting("a1")});
		var rendered = render("<$keyboard key='ctrl-a' actions={{A}}>x</$keyboard>",wiki),
			keyboard = find(rendered.widgetNode,"keyboard"),
			domNode = keyboard.domNodes[0],
			event = {key: "a",code: "KeyA",preventDefault: function() {},stopPropagation: function() {}};
		wiki.addTiddler({title: "A",text: actionsSetting("a2")});
		refresh(rendered,["A"]);
		expect(keyboard.domNodes[0] === domNode).toBe(true);
		expect(keyboard.handleChangeEvent(event)).toBe(true);
		expect(logText(wiki)).toBe("a2");
		// Removing the actions takes effect too
		wiki.addTiddler({title: "A",text: ""});
		refresh(rendered,["A"]);
		wiki.addTiddler({title: "Log",text: "untouched"});
		keyboard.handleChangeEvent(event);
		expect(logText(wiki)).toBe("untouched");
	});

	it("linkcatcher reads actions live",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler({title: "A",text: actionsSetting("a1")});
		var rendered = render("<$linkcatcher actions={{A}}>x</$linkcatcher>",wiki),
			catcher = find(rendered.widgetNode,"linkcatcher");
		wiki.addTiddler({title: "A",text: actionsSetting("a2")});
		refresh(rendered,["A"]);
		catcher.handleNavigateEvent({type: "tm-navigate",navigateTo: "Target"});
		expect(logText(wiki)).toBe("a2");
	});

	it("select reads actions live",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler({title: "A",text: actionsSetting("a1")});
		var rendered = render("<$select tiddler='T' actions={{A}}><option value='x'>x</option></$select>",wiki),
			select = find(rendered.widgetNode,"select"),
			domNode = select.getSelectDomNode();
		wiki.addTiddler({title: "A",text: actionsSetting("a2")});
		refresh(rendered,["A"]);
		expect(select.getSelectDomNode() === domNode).toBe(true);
		domNode.value = "x";
		select.handleChangeEvent({});
		expect(logText(wiki)).toBe("a2");
	});

	it("scrollable reads fallthrough live",function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler({title: "F",text: "yes"});
		var rendered = render("<$scrollable fallthrough={{F}}>x</$scrollable>",wiki),
			scrollable = find(rendered.widgetNode,"scrollable"),
			outer = scrollable.outerDomNode,
			scrolled = 0,
			event = {paramObject: {},target: {}};
		// Content smaller than the container, so the event falls through when fallthrough is yes
		outer.scrollWidth = 0;
		outer.scrollHeight = 0;
		outer.offsetWidth = 10;
		outer.offsetHeight = 10;
		scrollable.scrollIntoView = function() {
			scrolled++;
		};
		expect(scrollable.handleScrollEvent(event)).toBe(true);
		wiki.addTiddler({title: "F",text: "no"});
		refresh(rendered,["F"]);
		expect(scrollable.outerDomNode === outer).toBe(true);
		expect(scrollable.handleScrollEvent(event)).toBe(false);
		expect(scrolled).toBe(1);
		wiki.addTiddler({title: "F",text: "yes"});
		refresh(rendered,["F"]);
		expect(scrollable.handleScrollEvent(event)).toBe(true);
	});

	describe("reveal",function() {

		var STATE = "$:/state/handler-test";

		function renderReveal(attributes,wiki) {
			var rendered = render("<$reveal " + attributes + ">content</$reveal>",wiki);
			rendered.reveal = find(rendered.widgetNode,"reveal");
			return rendered;
		}

		it("reads retain live",function() {
			var wiki = new $tw.Wiki(),
				performed = [];
			$tw.anim = {perform: function(type,domNode,options) {
				performed.push(options);
			}};
			wiki.addTiddlers([
				{title: STATE,text: "yes"},
				{title: "Retain",text: "no"}
			]);
			var rendered = renderReveal("state='" + STATE + "' type='match' text='yes' retain={{Retain}}",wiki),
				domNode = rendered.reveal.domNodes[0];
			// Change retain and the state in the same refresh
			wiki.addTiddlers([
				{title: STATE,text: "no"},
				{title: "Retain",text: "yes"}
			]);
			refresh(rendered,[STATE,"Retain"]);
			expect(performed.length).toBe(1);
			performed[0].callback();
			expect(rendered.reveal.domNodes[0] === domNode).toBe(true);
			expect(rendered.reveal.children.length).toBe(1);
			expect(domNode.getAttribute("hidden")).toBe("true");
		});

		it("reads updatePopupPosition live",function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: STATE,text: "(0,0,10,10)"},
				{title: "Update",text: "no"}
			]);
			var rendered = renderReveal("state='" + STATE + "' type='popup' updatePopupPosition={{Update}}",wiki),
				positioned = 0;
			rendered.reveal.positionPopup = function() {
				positioned++;
			};
			refresh(rendered,[STATE]);
			expect(positioned).toBe(0);
			wiki.addTiddlers([
				{title: STATE,text: "(5,5,10,10)"},
				{title: "Update",text: "yes"}
			]);
			refresh(rendered,[STATE,"Update"]);
			expect(positioned).toBe(1);
		});

		it("repositions the popup when the state is a text reference to a field",function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddler({title: "PopupState",text: "",coords: "(0,0,10,10)"});
			var rendered = renderReveal("state='PopupState!!coords' type='popup' updatePopupPosition='yes'",wiki),
				positioned = 0;
			rendered.reveal.positionPopup = function() {
				positioned++;
			};
			wiki.addTiddler({title: "PopupState",text: "",coords: "(5,5,10,10)"});
			refresh(rendered,["PopupState"]);
			expect(positioned).toBe(1);
		});

		it("reads clamp live",function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: STATE,text: "(80,0,10,10)"},
				{title: "Clamp",text: "none"}
			]);
			var rendered = renderReveal("state='" + STATE + "' type='popup' clamp={{Clamp}}",wiki),
				domNode = rendered.reveal.domNodes[0];
			domNode.offsetParent = {offsetWidth: 100,offsetHeight: 100};
			domNode.offsetWidth = 60;
			domNode.offsetHeight = 10;
			rendered.reveal.positionPopup(domNode);
			expect(domNode.style.left === "80px").toBe(true);
			wiki.addTiddler({title: "Clamp",text: "both"});
			refresh(rendered,["Clamp"]);
			rendered.reveal.positionPopup(domNode);
			expect(domNode.style.left === "40px").toBe(true);
		});

	});

});
