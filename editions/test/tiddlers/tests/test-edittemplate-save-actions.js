/*\
title: test-edittemplate-save-actions.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for the save-tiddler-actions macro in $:/core/ui/EditTemplate.

When the user saves (or presses the save shortcut) any pending text in the
"new tag" and "new field" inputs is committed to the draft before
tm-save-tiddler is sent. This used to be done by sending tm-add-tag and
tm-add-field to a surrounding <$fieldmangler> widget; it is now done with
action widgets.

\*/

"use strict";

describe("EditTemplate save-tiddler-actions", function() {

	var DRAFT = "Draft of 'EditTemplateSaveTest'";

	function findWidget(widget,test) {
		if(test(widget)) {
			return widget;
		}
		for(var t=0; t<widget.children.length; t++) {
			var found = findWidget(widget.children[t],test);
			if(found) {
				return found;
			}
		}
		return null;
	}

	// Render the real edit template for the draft, then run the actions of its save keyboard shortcut.
	// Returns details about the state before/after and whether tm-save-tiddler was dispatched.
	function runSaveActions(draftFields,setup) {
		var wiki = $tw.wiki,
			created = [DRAFT];
		wiki.addTiddler(new $tw.Tiddler({
			title: DRAFT,
			"draft.of": "EditTemplateSaveTest",
			"draft.title": "EditTemplateSaveTest"
		},draftFields));
		var widgetNode = wiki.makeTranscludeWidget("$:/core/ui/EditTemplate",{
			document: $tw.fakeDocument,
			importPageMacros: true,
			variables: {currentTiddler: DRAFT}
		});
		var saveMessages = 0;
		widgetNode.addEventListener("tm-save-tiddler",function() {
			saveMessages++;
			return false;
		});
		widgetNode.render($tw.fakeDocument.createElement("div"),null);
		var keyboard = findWidget(widgetNode,function(w) {
			return w.parseTreeNode && w.parseTreeNode.type === "keyboard" && w.getAttribute("key") === "((save-tiddler))";
		});
		expect(keyboard).not.toBeNull();
		var stateTitles = {
			tag: keyboard.getVariable("newTagNameTiddler"),
			field: keyboard.getVariable("newFieldNameTiddler")
		};
		stateTitles.value = wiki.filterTiddlers("[subfilter<get-field-value-tiddler-filter>]",keyboard)[0];
		// Seed the "new tag" and "new field" inputs like the user typing into them
		setup(wiki,stateTitles);
		keyboard.invokeActionString(keyboard.getAttribute("actions"),keyboard,null,{});
		return {
			fields: wiki.getTiddler(DRAFT).fields,
			stateTitles: stateTitles,
			saveMessages: saveMessages,
			cleanup: function() {
				wiki.deleteTiddler(DRAFT);
			}
		};
	}

	it("commits a pending tag and field to the draft, clears the input state and sends tm-save-tiddler", function() {
		var result = runSaveActions({tags: "existing"},function(wiki,titles) {
			wiki.addTiddler({title: titles.tag, text: "  new tag  "});
			wiki.addTiddler({title: titles.field, text: "myfield"});
			wiki.addTiddler({title: titles.value, text: "myvalue"});
		});
		try {
			expect(result.fields.tags).toEqual(["existing","new tag"]);
			expect(result.fields.myfield).toBe("myvalue");
			expect($tw.wiki.tiddlerExists(result.stateTitles.tag)).toBe(false);
			expect($tw.wiki.tiddlerExists(result.stateTitles.field)).toBe(false);
			expect($tw.wiki.tiddlerExists(result.stateTitles.value)).toBe(false);
			expect(result.saveMessages).toBe(1);
		} finally {
			result.cleanup();
		}
	});

	it("does not add a duplicate tag", function() {
		var result = runSaveActions({tags: "alpha beta"},function(wiki,titles) {
			wiki.addTiddler({title: titles.tag, text: "beta"});
		});
		try {
			expect(result.fields.tags).toEqual(["alpha","beta"]);
			expect(result.saveMessages).toBe(1);
		} finally {
			result.cleanup();
		}
	});

	it("ignores blank tag and field names but still saves", function() {
		var result = runSaveActions({tags: "existing"},function(wiki,titles) {
			wiki.addTiddler({title: titles.tag, text: "   "});
			wiki.addTiddler({title: titles.field, text: "  "});
			wiki.addTiddler({title: titles.value, text: "ignored"});
		});
		try {
			expect(result.fields.tags).toEqual(["existing"]);
			expect(result.fields["  "]).toBeUndefined();
			expect(result.fields[""]).toBeUndefined();
			expect(result.saveMessages).toBe(1);
		} finally {
			result.cleanup();
		}
	});

	it("creates a new field with an empty value when no value was typed", function() {
		var result = runSaveActions({},function(wiki,titles) {
			wiki.addTiddler({title: titles.field, text: "emptyfield"});
		});
		try {
			expect(result.fields.emptyfield).toBe("");
			expect(result.saveMessages).toBe(1);
		} finally {
			result.cleanup();
		}
	});

	it("keeps the existing value of a field when the typed value is blank", function() {
		var result = runSaveActions({keepme: "original"},function(wiki,titles) {
			wiki.addTiddler({title: titles.field, text: "keepme"});
		});
		try {
			expect(result.fields.keepme).toBe("original");
		} finally {
			result.cleanup();
		}
	});

	it("overwrites an existing field when a value was typed", function() {
		var result = runSaveActions({keepme: "original"},function(wiki,titles) {
			wiki.addTiddler({title: titles.field, text: "keepme"});
			wiki.addTiddler({title: titles.value, text: "changed"});
		});
		try {
			expect(result.fields.keepme).toBe("changed");
		} finally {
			result.cleanup();
		}
	});
});
