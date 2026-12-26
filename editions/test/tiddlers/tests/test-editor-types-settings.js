/*\
title: test-editor-types-settings.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests Editor Types settings: default mappings and dropdown option discovery.

\*/

"use strict";

describe("Editor Types settings", function() {

	const wiki = $tw.wiki;

	function makeEditorTypesFilter(variables) {
		const parser = wiki.parseText("text/vnd.tiddlywiki", wiki.getTiddlerText("$:/core/ui/ControlPanel/Settings/EditorTypes"));
		let node = wiki.makeWidget(parser, {variables: variables || {}});
		$tw.fakeDocument.setSequenceNumber(0);
		node.render($tw.fakeDocument.createElement("div"), null);
		while(node.children.length > 0) {
			node = node.children[0];
		}
		return function(name) {
			const filter = node.getVariableInfo(name, {allowSelfAssigned: true}).text;
			return wiki.filterTiddlers(filter, node);
		};
	}

	it("should provide default editor mappings for image and wikitext types", function() {
		expect(wiki.getTiddlerText("$:/config/EditorTypeMappings/image/png")).toBe("bitmap");
		expect(wiki.getTiddlerText("$:/config/EditorTypeMappings/text/vnd.tiddlywiki")).toBe("text");
	});

	it("should discover editor types from widget module exports for dropdown options", function() {
		const runFilter = makeEditorTypesFilter();
		const results = runFilter("editor-types-filter");
		expect(results).toContain("text");
		expect(results).toContain("bitmap");
		expect(results).toContain("binary");
		expect(results).not.toContain("shortcut");
	});

	it("should export editor types from content editor widget modules", function() {
		expect(require("$:/core/modules/widgets/edit-text.js")["edit-types"]).toEqual(["text"]);
		expect(require("$:/core/modules/widgets/edit-bitmap.js")["edit-types"]).toEqual(["bitmap"]);
		expect(require("$:/core/modules/widgets/edit-binary.js")["edit-types"]).toEqual(["binary"]);
		expect(require("$:/core/modules/widgets/edit-shortcut.js")["edit-types"]).toBeUndefined();
	});

	it("should not register editor metadata as a widget constructor", function() {
		expect(wiki.renderText("text/plain","text/vnd.tiddlywiki","<$edit-types/>")).toBe("Undefined widget 'edit-types'");
	});

	it("should discover third-party editor types and retain an unregistered current mapping", function() {
		const moduleName = "$:/plugins/test/editor-types/edit-third-party.js",
			mappingTiddler = "$:/config/EditorTypeMappings/application/x-third-party",
			previousModule = $tw.modules.titles[moduleName],
			previousWidgetModule = $tw.modules.types.widget[moduleName];
		try {
			$tw.modules.define(moduleName, "widget", {"edit-types": ["third-party"]});
			wiki.addTiddler({title: mappingTiddler, text: "unregistered"});
			const runFilter = makeEditorTypesFilter({mappingTiddler: mappingTiddler}),
				editorTypes = runFilter("editor-types-filter"),
				options = runFilter("editor-types-select-options");
			expect(editorTypes).toContain("third-party");
			expect(editorTypes).not.toContain("unregistered");
			expect(options).toContain("third-party");
			expect(options).toContain("unregistered");
		} finally{
			wiki.deleteTiddler(mappingTiddler);
			if(previousModule) {
				$tw.modules.titles[moduleName] = previousModule;
			} else {
				delete $tw.modules.titles[moduleName];
			}
			if(previousWidgetModule) {
				$tw.modules.types.widget[moduleName] = previousWidgetModule;
			} else {
				delete $tw.modules.types.widget[moduleName];
			}
		}
	});

	it("should combine current mapping with installed editor types for select options", function() {
		const runFilter = makeEditorTypesFilter({mappingTiddler: "$:/config/EditorTypeMappings/image/png"});
		const results = runFilter("editor-types-select-options");
		expect(results.filter((title) => title === "bitmap")).toEqual(["bitmap"]);
		expect(results).toEqual(results.slice().sort());
	});

});
