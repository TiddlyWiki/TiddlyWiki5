/*\
title: test-modal-customisation.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the customisation of modals by tm-modal message parameters

\*/
"use strict";

describe("Modal customisation tests", function() {

	var wiki = new $tw.Wiki(),
		modal = new $tw.utils.Modal(wiki),
		tiddler = new $tw.Tiddler({title: "Modal", text: "Body", subtitle: "Field subtitle", "mask-closable": "no"});

	it("should use tiddler fields when there are no parameters", function() {
		expect(modal.getCustomisation("subtitle",tiddler,undefined)).toBe("Field subtitle");
		expect(modal.getCustomisation("mask-closable",tiddler,Object.create(null))).toBe("no");
	});

	it("should return undefined when neither a field nor a parameter is present", function() {
		expect(modal.getCustomisation("footer",tiddler,Object.create(null))).toBeUndefined();
		expect(modal.getCustomisation("class",tiddler,{})).toBeUndefined();
	});

	it("should give parameters precedence over fields", function() {
		var params = Object.create(null);
		params["modal-subtitle"] = "Param subtitle";
		params["modal-mask-closable"] = "yes";
		expect(modal.getCustomisation("subtitle",tiddler,params)).toBe("Param subtitle");
		expect(modal.getCustomisation("mask-closable",tiddler,params)).toBe("yes");
	});

	it("should ignore unprefixed parameters", function() {
		var params = Object.create(null);
		params.subtitle = "Unprefixed";
		expect(modal.getCustomisation("subtitle",tiddler,params)).toBe("Field subtitle");
	});

	it("should treat an empty parameter as an override", function() {
		var params = Object.create(null);
		params["modal-subtitle"] = "";
		expect(modal.getCustomisation("subtitle",tiddler,params)).toBe("");
	});

	it("should display a modal customised by parameters instead of fields", function() {
		var wiki = new $tw.Wiki(),
			doc = Object.create($tw.fakeDocument);
		doc.body = doc.createElement("body");
		doc.defaultView = {innerHeight: 0, setTimeout: function() {}};
		wiki.addTiddler({title: "Modal", text: "Body", subtitle: "Field subtitle", footer: "Field footer", help: "http://field.example"});
		var m = new $tw.utils.Modal(wiki);
		m.display("Modal",{
			variables: {"modal-subtitle": "Param ''subtitle''", "modal-footer": "Param footer", "modal-help": "http://param.example"},
			event: {event: {target: {ownerDocument: doc}}}
		});
		var html = doc.body.children[0].innerHTML;
		expect(html).toContain("<strong>subtitle</strong>");
		expect(html).toContain("Param footer");
		expect(html).toContain("http://param.example");
		expect(html).not.toContain("Field subtitle");
		expect(html).not.toContain("Field footer");
		expect(html).not.toContain("field.example");
	});

	it("should render wikitext supplied as a parameter", function() {
		var widget = modal.makeWidgetForParameter("''bold'' text",{variables: {}}),
			container = $tw.fakeDocument.createElement("div");
		widget.render(container,null);
		expect(container.innerHTML).toBe("<div><strong>bold</strong> text</div>");
	});

	it("should let modal-shortcut-closable override the field for one modal", function() {
		var wiki = new $tw.Wiki(),
			modal = new $tw.utils.Modal(wiki),
			doc = Object.create($tw.fakeDocument),
			event = {event: {target: {ownerDocument: doc}}},
			escape = $tw.keyboardManager.parseKeyDescriptors("Escape")[0],
			keydown;
		doc.body = doc.createElement("body");
		doc.defaultView = {innerHeight: 0, setTimeout: function(fn) {fn();}};
		doc.body.addEventListener = function(type,listener) {keydown = listener;};
		doc.body.removeEventListener = function() {keydown = undefined;};
		wiki.addTiddler({title: "Modal", text: "Body", "shortcut-closable": "no", "mask-closable": "no"});
		modal.display("Modal",{event: event});
		expect(keydown).toBeUndefined();
		modal.display("Modal",{event: event, variables: {"modal-shortcut-closable": "yes"}});
		escape.preventDefault = escape.stopPropagation = function() {};
		// The fake DOM doesn't implement querySelector or removeEventListener
		doc.body.children[1].querySelector = function() {return null;};
		doc.body.children[1].removeEventListener = function() {};
		keydown(escape);
		expect(doc.body.children.length).toBe(1);
		expect(keydown).toBeUndefined();
	});
});
