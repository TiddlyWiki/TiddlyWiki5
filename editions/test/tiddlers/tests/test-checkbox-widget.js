/*\
title: test-checkbox-widget.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the checkbox widget thoroughly.

\*/


/*jslint node: true, browser: true */
/*global $tw: false */
"use strict";
    
describe("Checkbox widget", function() {
    
	const widget = require("$:/core/modules/widgets/widget.js");
    
	function createWidgetNode(parseTreeNode,wiki) {
		return new widget.widget(parseTreeNode,{
			wiki: wiki,
			document: $tw.fakeDocument
		});
	}
    
	function parseText(text,wiki,options) {
		const parser = wiki.parseText("text/vnd.tiddlywiki",text,options);
		return parser ? {type: "widget", children: parser.tree} : undefined;
	}
    
	function renderWidgetNode(widgetNode) {
		$tw.fakeDocument.setSequenceNumber(0);
		const wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		return wrapper;
	}

	// Recursively collect all checkbox widget nodes in a subtree.
	// Used by the wikitext inline checkbox tests.
	function findCheckboxes(widgetNode) {
		let results = [];
		if(widgetNode.parseTreeNode.type === "checkbox") {
			results.push(widgetNode);
		}
		for(const child of widgetNode.children) {
			results = results.concat(findCheckboxes(child));
		}
		return results;
	}

	// Simulate a user clicking a wikitext inline checkbox widget.
	// Sets the DOM property and fires the change event, mirroring what the browser does.
	function clickCheckbox(checkbox, checked) {
		checkbox.inputDomNode.checked = checked;
		checkbox.handleChangeEvent({});
	}

	// Find a particular type of node from inside the widget tree
	// Less brittle than wrapper.children[0].children[0] if the parse
	// tree ever changes in the future
	function findNodeOfType(targetType, currentNode) {
		if(currentNode.parseTreeNode && currentNode.parseTreeNode.type === targetType) {
			return currentNode;
		} else if(currentNode.children && currentNode.children.length) {
			for(const child of currentNode.children) {
				const result = findNodeOfType(targetType, child);
				if(result) return result;
			}
		}
		return undefined;
	}

	/*
         * Test data for checkbox widget tests
         */
    
	const fieldModeTests = [
		{
			testName: "field mode checked",
			tiddlers: [{title: "TiddlerOne", text: "Jolly Old World", expand: "yes"}],
			widgetText: "<$checkbox tiddler='TiddlerOne' field='expand' checked='yes' />",
			startsOutChecked: true,
			expectedChange: { "TiddlerOne": { expand: undefined } }
		},
		{
			testName: "field mode unchecked",
			tiddlers: [{title: "TiddlerOne", text: "Jolly Old World", expand: "no"}],
			widgetText: "<$checkbox tiddler='TiddlerOne' field='expand' unchecked='no' />",
			startsOutChecked: false,
			expectedChange: { "TiddlerOne": { expand: undefined } }
		},
		{
			testName: "field mode toggle",
			tiddlers: [{title: "TiddlerOne", text: "Jolly Old World", expand: "no"}],
			widgetText: "<$checkbox tiddler='TiddlerOne' field='expand' checked='yes' unchecked='no' />",
			startsOutChecked: false,
			expectedChange: { "TiddlerOne": { expand: "yes" } }
		},
		{
			testName: "field mode default when missing -> true",
			tiddlers: [],
			widgetText: "<$checkbox tiddler='TiddlerOne' field='expand' default='yes' checked='yes' unchecked='no' />",
			startsOutChecked: true,
			expectedChange: { "TiddlerOne": { expand: "no" } }
		},
		{
			testName: "field mode indeterminate -> true",
			tiddlers: [{title: "TiddlerOne", text: "Jolly Old World", expand: "some other value"}],
			widgetText: "<$checkbox tiddler='TiddlerOne' field='expand' indeterminate='yes' checked='yes' unchecked='no' />",
			startsOutChecked: undefined,
			expectedChange: { "TiddlerOne": { expand: "yes" } }
		},
		// true -> indeterminate cannot happen in field mode
		{
			testName: "field mode not indeterminate",
			tiddlers: [{title: "TiddlerOne", text: "Jolly Old World", expand: "some other value"}],
			widgetText: "<$checkbox tiddler='TiddlerOne' field='expand' indeterminate='' checked='yes' unchecked='no' />",
			startsOutChecked: false,
			expectedChange: { "TiddlerOne": { expand: "yes" } }
		},
	];

	const indexModeTests = fieldModeTests.map((data) => {
		const newData = Object.assign({}, data);
		const newName = data.testName.replace("field mode", "index mode");
		let tiddlerOneAlreadyExists = false;
		const newTiddlers = data.tiddlers.map((tiddler) => {
			if(tiddler.title === "TiddlerOne") {
				tiddlerOneAlreadyExists = true;
			}
			return {title: tiddler.title, type: "application/x-tiddler-dictionary", text: `one: a\nexpand: ${tiddler.expand}\ntwo: b`};
		});
		const newWidgetText = data.widgetText.replace("field='expand'", "index='expand'");
		const newChange = {};
		for(const key of Object.keys(data.expectedChange)) {
			const oldChange = data.expectedChange[key];
			let text;
			if(!tiddlerOneAlreadyExists) {
				// If it wasn't there, the created one will be JSON
				text = `{\n    "expand": "${oldChange.expand}"\n}`;
			} else if(oldChange.expand) {
				text = `one: a\nexpand: ${oldChange.expand}\ntwo: b`;
			} else {
				// In index tiddlers, the "expand" field gets completely removed, not turned into "expand: (undefined)"
				text = "one: a\ntwo: b";
			}
			newChange[key] = { text: text };
		}
		newData.testName = newName;
		newData.tiddlers = newTiddlers;
		newData.widgetText = newWidgetText;
		newData.expectedChange = newChange;
		return newData;
	});

	const listModeTestsForDateFields = [
		{
			testName: "list mode created date field",
			tiddlers: [{title: "Colors", created: "201304152222", modified: "202301022222"}],
			widgetText: "<$checkbox tiddler='Colors' listField='created' checked='green' />",
			startsOutChecked: false,
			finalValue: false,
			expectedChange: { "Colors": { created: new Date("2013-04-15T22:22:00Z")}} // created field should *not* be touched by a listField checkbox
		},
		{
			testName: "list mode modified date field",
			tiddlers: [{title: "Colors", created: "201304152222", modified: "202301022222"}],
			widgetText: "<$checkbox tiddler='Colors' listField='modified' checked='green' />",
			startsOutChecked: false,
			finalValue: false,
			expectedChange: { "Colors": { modified: new Date("2023-01-02T22:22:00Z")}} // modified field should *not* be touched by a listField checkbox
		},
	];

	const listModeTests = [
		{
			testName: "list mode add",
			tiddlers: [{title: "Colors", colors: "orange yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' checked='green' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "list mode remove",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' checked='green' />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "list mode remove inverted",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "list mode remove in middle position",
			tiddlers: [{title: "Colors", colors: "orange green yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' checked='green' />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "list mode remove in middle position inverted",
			tiddlers: [{title: "Colors", colors: "orange red yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "list mode remove in final position",
			tiddlers: [{title: "Colors", colors: "orange yellow green"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' checked='green' />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "list mode remove in final position inverted",
			tiddlers: [{title: "Colors", colors: "orange yellow red"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "list mode toggle",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' checked='green' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "green orange yellow" } }
		},
		{
			testName: "list mode toggle in middle position",
			tiddlers: [{title: "Colors", colors: "orange red yellow"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' checked='green' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange green yellow" } }
		},
		{
			testName: "list mode remove in final position",
			tiddlers: [{title: "Colors", colors: "orange yellow red"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' checked='green' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "list mode neither checked nor unchecked specified: field value remains unchanged",
			tiddlers: [{title: "Colors", colors: "orange yellow red"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' />",
			startsOutChecked: true,
			finalValue: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "list mode neither checked nor unchecked specified, but actions specified to change field value",
			tiddlers: [{title: "ExampleTiddler", someField: "yes"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='ExampleTiddler' $field='someField' $filter='yes'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='ExampleTiddler' $field='someField' $filter='-yes'/>\n" +
                            "<$checkbox tiddler='ExampleTiddler' listField='someField' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "ExampleTiddler": { someField: "" } }
		},
		{
			testName: "list mode neither checked nor unchecked specified, means field value is treated as empty=false, nonempty=true",
			tiddlers: [{title: "ExampleTiddler", someField: "yes"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='ExampleTiddler' $field='someField' $filter='yes -no'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='ExampleTiddler' $field='someField' $filter='-yes no'/>\n" +
                            "<$checkbox tiddler='ExampleTiddler' listField='someField' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			finalValue: true, // "no" is considered true when neither `checked` nor `unchecked` is specified
			expectedChange: { "ExampleTiddler": { someField: "no" } }
		},
		{
			testName: "list mode indeterminate -> true",
			tiddlers: [{title: "Colors", colors: "orange"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' indeterminate='yes' unchecked='red' checked='green' />",
			startsOutChecked: undefined,
			expectedChange: { "Colors": { colors: "orange green" } }
		},
		// true -> indeterminate cannot happen in list mode
		{
			testName: "list mode not indeterminate",
			tiddlers: [{title: "Colors", colors: "orange"}],
			widgetText: "<$checkbox tiddler='Colors' listField='colors' unchecked='red' checked='green' />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange green" } }
		},
	];

	// https://github.com/TiddlyWiki/TiddlyWiki5/issues/6871
	const listModeTestsWithListField = (
		listModeTests
			.filter((data) => data.widgetText.includes("listField='colors'"))
			.map((data) => {
				const newData = Object.assign({}, data, {
					tiddlers: data.tiddlers.map((tiddler) => Object.assign({}, tiddler, {list: tiddler.colors, colors: undefined})),
					widgetText: data.widgetText.replace("listField='colors'", "listField='list'"),
					expectedChange: {
						"Colors": { list: data.expectedChange.Colors.colors.split(" ") }
					},
				});
				return newData;
			})
	);
	const listModeTestsWithTagsField = (
		listModeTests
			.filter((data) => data.widgetText.includes("listField='colors'"))
			.map((data) => {
				const newData = Object.assign({}, data, {
					tiddlers: data.tiddlers.map((tiddler) => Object.assign({}, tiddler, {tags: tiddler.colors, colors: undefined})),
					widgetText: data.widgetText.replace("listField='colors'", "listField='tags'"),
					expectedChange: {
						"Colors": { tags: data.expectedChange.Colors.colors.split(" ") }
					},
				});
				return newData;
			})
	);

	const indexListModeTests = listModeTests.map((data) => {
		const newData = Object.assign({}, data);
		const newName = data.testName.replace("list mode", "index list mode");
		const newTiddlers = data.tiddlers.map((tiddler) => {
			if(tiddler.hasOwnProperty("colors")) {
				return {title: tiddler.title, type: "application/x-tiddler-dictionary", text: `one: a\ncolors: ${tiddler.colors}\ntwo: b`};
			} else if(tiddler.hasOwnProperty("someField")) {
				return {title: tiddler.title, type: "application/x-tiddler-dictionary", text: `one: a\nsomeField: ${tiddler.someField}\ntwo: b`};
			}
		});
		const newWidgetText = data.widgetText.replace("listField='colors'", "listIndex='colors'").replace(/\$field/g, "$index").replace("listField='someField'", "listIndex='someField'");
		const newChange = {};
		for(const key of Object.keys(data.expectedChange)) {
			const oldChange = data.expectedChange[key];
			if(oldChange.colors) {
				newChange[key] = { text: `one: a\ncolors: ${oldChange.colors}\ntwo: b` };
			} else if(oldChange.someField !== undefined) {
				newChange[key] = { text: `one: a\nsomeField: ${oldChange.someField}\ntwo: b` };
			} else {
				// In index tiddlers, fields with value undefined get completely removed
				newChange[key] = { text: "one: a\ntwo: b" };
			}
		}
		newData.testName = newName;
		newData.tiddlers = newTiddlers;
		newData.widgetText = newWidgetText;
		newData.expectedChange = newChange;
		return newData;
	});

	const filterModeTests = [
		{
			testName: "filter mode false -> true",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode true -> false",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "filter mode no default false -> true",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' unchecked='red' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode no default true -> false",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' unchecked='red' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "filter mode only checked specified false -> true",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode only checked specified true -> false",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "filter mode only checked specified no default false -> true",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode only checked specified no default true -> false",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "filter mode only unchecked specified false -> true",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode only unchecked specified true -> false",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "filter mode only unchecked specified no default false -> true",
			tiddlers: [{title: "Colors", colors: "red orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' unchecked='red' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode only unchecked specified no default true -> false",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-red green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='red -green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' unchecked='red' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "orange yellow red" } }
		},
		{
			testName: "filter mode neither checked nor unchecked specified false -> true",
			tiddlers: [{title: "Colors"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "green" } }
		},
		{
			testName: "filter mode neither checked nor unchecked specified true -> false",
			tiddlers: [{title: "Colors", colors: "green"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "" } }
		},
		{
			testName: "filter mode neither checked nor unchecked no default specified false -> true",
			tiddlers: [{title: "Colors", colors: ""}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "green" } }
		},
		{
			testName: "filter mode neither checked nor unchecked no default specified true -> false",
			tiddlers: [{title: "Colors", colors: "green"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			expectedChange: { "Colors": { colors: "" } }
		},

		{
			testName: "filter mode indeterminate -> true",
			tiddlers: [{title: "Colors", colors: "orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' indeterminate='yes' checked='green' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: undefined,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode true -> indeterminate",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' indeterminate='yes' checked='green' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			finalValue: undefined,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
		{
			testName: "filter mode not indeterminate -> true",
			tiddlers: [{title: "Colors", colors: "orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: false,
			expectedChange: { "Colors": { colors: "orange yellow green" } }
		},
		{
			testName: "filter mode true -> not indeterminate",
			tiddlers: [{title: "Colors", colors: "green orange yellow"}],
			widgetText: "\\define checkActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='green'/>\n" +
                            "\\define uncheckActions() <$action-listops $tiddler='Colors' $field='colors' $subfilter='-green'/>\n" +
                            "<$checkbox filter='[list[Colors!!colors]]' checked='green' unchecked='red' default='green' checkactions=<<checkActions>> uncheckactions=<<uncheckActions>> />",
			startsOutChecked: true,
			finalValue: false,
			expectedChange: { "Colors": { colors: "orange yellow" } }
		},
	];

	const checkboxTestData = fieldModeTests.concat(
		indexModeTests,
		listModeTests,
		listModeTestsForDateFields,
		listModeTestsWithListField,
		listModeTestsWithTagsField,
		indexListModeTests,
		filterModeTests,
	);
    
	/*
         * Checkbox widget tests using the test data above
         */
	// MAKE SURE TO USE $tw.utils.each HERE!!!
	// If you use a forloop, the closure of the tests will all use the last value "data" was assigned to, and thus all run the same test.
	$tw.utils.each(checkboxTestData, function(data) {
		it("checkbox widget test: " + data.testName, function() {
			// Setup
    
			const wiki = $tw.test.wiki();
			wiki.addTiddlers(data.tiddlers);
			const widgetNode = createWidgetNode(parseText(data.widgetText,wiki),wiki);
			renderWidgetNode(widgetNode);
    
			// Check initial state
    
			const widget = findNodeOfType("checkbox", widgetNode);
			// Verify that the widget is or is not checked as expected
			expect(widget.getValue()).toBe(data.startsOutChecked);
    
			// Fake an event that toggles the checkbox
    
			// fakedom elmenets don't have a "checked" property. so we fake it because
			// Checkbox.prototype.handleChangeEvent looks at the "checked" DOM property
			widget.inputDomNode.checked = !!widget.inputDomNode.attributes.checked;
			// Now simulate checking the box
			widget.inputDomNode.checked = !widget.inputDomNode.checked;
			widget.handleChangeEvent(null);
    
			// Check state again: in most tests, checkbox should be inverse of what it was
			const finalValue = data.hasOwnProperty("finalValue") ? data.finalValue : !data.startsOutChecked;
			expect(widget.getValue()).toBe(finalValue);
    
			// Check that tiddler(s) has/have gone through expected change(s)
			for(const key of Object.keys(data.expectedChange)) {
				const tiddler = wiki.getTiddler(key);
				const change = data.expectedChange[key];
				for(const fieldName of Object.keys(change)) {
					const expectedValue = change[fieldName];
					const fieldValue = tiddler.fields[fieldName];
					expect(fieldValue).toEqual(expectedValue);
				}
			}
		});
	});

	describe("Wikitext inline checkbox", function() {

		it("parseTiddler sets sourceTitle on AST node so clicking modifies the tiddler's own text", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "DirectTasks", text: "* [ ] Direct task"});

			const parser = wiki.parseTiddler("DirectTasks");
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(1);
			expect(checkboxes[0].parseTreeNode.sourceTitle).toBe("DirectTasks");
			expect(checkboxes[0].checkboxSourceTitle).toBe("DirectTasks");
			expect(checkboxes[0].parseTreeNode.checked).toBe(false);
			expect(checkboxes[0].parseTreeNode.markerStart).toBe(checkboxes[0].parseTreeNode.start + 1);
			expect(checkboxes[0].parseTreeNode.markerEnd).toBe(checkboxes[0].parseTreeNode.end - 1);
			expect(wiki.getTiddler("DirectTasks").fields.text.substring(
				checkboxes[0].parseTreeNode.markerStart,
				checkboxes[0].parseTreeNode.markerEnd
			)).toBe(" ");
			expect(checkboxes[0].getValue()).toBe(false);

			clickCheckbox(checkboxes[0],true);

			expect(wiki.getTiddler("DirectTasks").fields.text).toBe("* [x] Direct task");
		});

		it("clicking a checkbox inside {{transclusion}} modifies the SOURCE tiddler, not the host", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "SourceTasks", text: "* [ ] Source task"});
			wiki.addTiddler({title: "Container",   text: "Container intro\n\n{{SourceTasks}}"});

			const parser = wiki.parseTiddler("Container");
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(1);
			expect(checkboxes[0].parseTreeNode.sourceTitle).toBe("SourceTasks");
			expect(checkboxes[0].checkboxSourceTitle).toBe("SourceTasks");
			expect(checkboxes[0].getVariable("parseSourceTitle")).toBe("SourceTasks");

			clickCheckbox(checkboxes[0],true);

			// SourceTasks is updated
			expect(wiki.getTiddler("SourceTasks").fields.text).toBe("* [x] Source task");
			// Container is untouched
			expect(wiki.getTiddler("Container").fields.text).toBe("Container intro\n\n{{SourceTasks}}");
		});

		it("should render inline checkboxes and modify the source wikitext text field when changed", function() {
			const wiki = new $tw.Wiki();

			// Add a source tiddler with inline checkboxes
			wiki.addTiddler({
				title: "MyTasks",
				text: "Here are my tasks:\n\n* [ ] Task 1\n* [x] Task 2\n* [X] Task 3\n"
			});

			// Render via transclusion, so the checkboxes come from parsing MyTasks
			const widgetNode = createWidgetNode(parseText("{{MyTasks}}",wiki),wiki);
			widgetNode.render($tw.fakeDocument.createElement("div"),null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(3);

			expect(checkboxes[0].getValue()).toBe(false);
			expect(checkboxes[0].parseTreeNode.sourceTitle).toBe("MyTasks");
			expect(checkboxes[0].checkboxSourceTitle).toBe("MyTasks");
			expect(checkboxes[0].parseTreeNode.checked).toBe(false);
			expect(checkboxes[1].parseTreeNode.checked).toBe(true);
			expect(checkboxes[2].parseTreeNode.checked).toBe(true);

			// Simulate checking the first checkbox
			clickCheckbox(checkboxes[0],true);

			let myTasks = wiki.getTiddler("MyTasks");
			expect(myTasks.fields.text).toBe("Here are my tasks:\n\n* [x] Task 1\n* [x] Task 2\n* [X] Task 3\n");

			// Simulate unchecking the third checkbox
			clickCheckbox(checkboxes[2],false);

			myTasks = wiki.getTiddler("MyTasks");
			expect(myTasks.fields.text).toBe("Here are my tasks:\n\n* [x] Task 1\n* [x] Task 2\n* [ ] Task 3\n");
		});

		it("marks list items that start with a checkbox, so CSS can hide their bullet", function() {
			const wiki = new $tw.Wiki();
			const items = wiki.parseText("text/vnd.tiddlywiki","* [ ] task\n* plain",{}).tree[0].children;
			expect(items[0].attributes["data-task"].value).toBe("yes");
			expect(items[1].attributes).toBeUndefined();
		});

		it("accepts a checkbox after a list item class", function() {
			const wiki = new $tw.Wiki();
			const item = wiki.parseText("text/vnd.tiddlywiki","*.urgent [ ] task",{}).tree[0].children[0];
			expect(item.children[0].type).toBe("checkbox");
			expect(item.attributes.class.value).toBe("urgent");
		});

		it("leaves markers inside prose as text", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "Prose", text: "Use a[x] to index, press [X] to close, or split[ ] the text"});

			const widgetNode = wiki.makeWidget(wiki.parseTiddler("Prose"),{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			expect(findCheckboxes(widgetNode).length).toBe(0);
		});

		it("handles multiple checkboxes on the same line independently with the checkbox/inline flag", function() {
			const wiki = new $tw.Wiki();
			const text = "[ ] First [ ] Second [x] Third";
			wiki.addTiddler({title: "MultiCheck", text: text});
			// The checkbox/inline flag is disabled by config, so pass fresh rule classes that have no disabled flags
			const rules = {
				pragma: $tw.modules.createClassesFromModules("wikirule","pragma",$tw.WikiRuleBase),
				block: $tw.modules.createClassesFromModules("wikirule","block",$tw.WikiRuleBase),
				inline: $tw.modules.createClassesFromModules("wikirule","inline",$tw.WikiRuleBase)
			};

			const parser = wiki.parseText("text/vnd.tiddlywiki",text,{sourceTitle: "MultiCheck", rules: rules});
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(3);
			expect(checkboxes[0].parseTreeNode.checked).toBe(false);
			expect(checkboxes[1].parseTreeNode.checked).toBe(false);
			expect(checkboxes[2].parseTreeNode.checked).toBe(true);

			// Click the second checkbox; only it should change
			clickCheckbox(checkboxes[1],true);

			expect(wiki.getTiddler("MultiCheck").fields.text).toBe("[ ] First [x] Second [x] Third");
		});

		it("handles checkboxes in numbered lists", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "NumberedTasks", text: "# [ ] Step 1\n# [x] Step 2\n"});

			const parser = wiki.parseTiddler("NumberedTasks");
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(2);

			clickCheckbox(checkboxes[0],true);
			expect(wiki.getTiddler("NumberedTasks").fields.text).toBe("# [x] Step 1\n# [x] Step 2\n");
		});

		it("correctly identifies start/end offsets so adjacent checkboxes do not corrupt each other", function() {
			const wiki = new $tw.Wiki();
			// All three checkboxes on consecutive lines
			wiki.addTiddler({title: "ThreeTasks", text: "[ ] A\n[ ] B\n[ ] C\n"});

			const parser = wiki.parseTiddler("ThreeTasks");
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(3);

			// Check the middle one only
			clickCheckbox(checkboxes[1],true);
			expect(wiki.getTiddler("ThreeTasks").fields.text).toBe("[ ] A\n[x] B\n[ ] C\n");
		});

		it("does not modify text if stored checkbox offsets no longer match the source", function() {
			const wiki = new $tw.Wiki();
			wiki.addTiddler({title: "ShiftedTask", text: "[ ] Task"});

			const parser = wiki.parseTiddler("ShiftedTask");
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"), null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(1);

			wiki.addTiddler({title: "ShiftedTask", text: "prefix [ ] Task"});
			clickCheckbox(checkboxes[0],true);

			expect(checkboxes[0].inputDomNode.checked).toBe(false);
			expect(wiki.getTiddler("ShiftedTask").fields.text).toBe("prefix [ ] Task");
		});

		it("checkboxes parsed without a sourceTitle (macro expansion context) have no sourceTitle and are disabled", function() {
			// Offsets from text that is not a whole tiddler must never be written back to any tiddler
			const wiki = new $tw.Wiki();
			const parser = wiki.parseText("text/vnd.tiddlywiki","* [ ] Buy milk\n* [x] Write code",{});
			const widgetNode = wiki.makeWidget(parser,{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"),null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(2);
			expect(checkboxes[0].parseTreeNode.sourceTitle).toBeUndefined();
			expect(checkboxes[0].checkboxSourceTitle).toBeUndefined();
			expect(checkboxes[0].inputDomNode.getAttribute("disabled")).toBeTruthy();
			expect(checkboxes[1].inputDomNode.getAttribute("disabled")).toBeTruthy();
		});

		it("a checkbox in a slot fill modifies the tiddler that holds the fill, not the template", function() {
			const wiki = new $tw.Wiki();
			const callerText = '<$transclude $tiddler="Template">\n<$fill $name="s">\n\n[ ] task\n\n</$fill>\n</$transclude>';
			wiki.addTiddler({title: "Caller", text: callerText});
			wiki.addTiddler({title: "Template", text: '<$slot $name="s"/>'});

			const widgetNode = wiki.makeWidget(wiki.parseTiddler("Caller"),{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"),null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(1);
			expect(checkboxes[0].checkboxSourceTitle).toBe("Caller");

			clickCheckbox(checkboxes[0],true);

			expect(wiki.getTiddler("Caller").fields.text).toBe(callerText.replace("[ ]","[x]"));
			expect(wiki.getTiddler("Template").fields.text).toBe('<$slot $name="s"/>');
		});

		it("a checkbox in a list emptyMessage is read-only", function() {
			const wiki = new $tw.Wiki();
			const hostText = '[x] done\n\n<$list filter="[all[tiddlers]prefix[NoSuchPrefix]]" emptyMessage="[ ] nothing"/>';
			wiki.addTiddler({title: "Host", text: hostText});

			const widgetNode = wiki.makeWidget(wiki.parseTiddler("Host"),{document: $tw.fakeDocument});
			widgetNode.render($tw.fakeDocument.createElement("div"),null);

			const checkboxes = findCheckboxes(widgetNode);
			expect(checkboxes.length).toBe(2);
			expect(checkboxes[1].checkboxSourceTitle).toBeUndefined();
			expect(checkboxes[1].inputDomNode.getAttribute("disabled")).toBeTruthy();

			clickCheckbox(checkboxes[1],true);

			expect(wiki.getTiddler("Host").fields.text).toBe(hostText);
		});

	});

	// Browser repro: paste the widget text below into a tiddler at tiddlywiki.com, then tick and untick
	it("tag mode stays unchecked, not indeterminate, when a shadow without tags returns", function() {
		var title = "$:/language/DefaultNewTiddlerTitle",
			widgetText = `<$checkbox tiddler="${title}" tag="done" uncheckactions='<$action-deletetiddler $tiddler="${title}"/>'/>`,
			wiki = $tw.test.wiki();
		// Test scaffolding: a plugin provides the shadow tiddler without tags
		wiki.addTiddler({
			title: "$:/plugins/test/checkbox-shadow",
			type: "application/json",
			"plugin-type": "plugin",
			text: JSON.stringify({tiddlers: {[title]: {title: title, text: "New Tiddler"}}})
		});
		wiki.readPluginInfo();
		wiki.registerPluginTiddlers("plugin");
		wiki.unpackPluginTiddlers();
		var widgetNode = createWidgetNode(parseText(widgetText,wiki),wiki);
		renderWidgetNode(widgetNode);
		var widget = findNodeOfType("checkbox",widgetNode),
			changed = {[title]: {modified: true}};
		widget.inputDomNode.checked = true;
		widget.handleChangeEvent(null);
		widgetNode.refresh(changed);
		widget.inputDomNode.checked = false;
		widget.handleChangeEvent(null);
		widgetNode.refresh(changed);
		expect(wiki.tiddlerExists(title)).toBe(false);
		expect(widget.getValue()).toBe(false);
		expect(widget.inputDomNode.indeterminate).toBe(false);
	});

	// A JS spec because fakedom has no classList and does not serialise the checked property, so the update is not visible in wikitext test output
	it("in filter mode updates when the filter result changes because of another tiddler, and only then reports a refresh",function() {
		var wiki = $tw.test.wiki();
		wiki.addTiddler({title: "Source",text: "no"});
		var widgetNode = createWidgetNode(parseText("<$checkbox filter='[{Source}]' checked='yes' unchecked='no'/>",wiki),wiki);
		renderWidgetNode(widgetNode);
		var widget = findNodeOfType("checkbox",widgetNode);
		// An unrelated change leaves the state alone
		expect(widgetNode.refresh({Unrelated: {modified: true}})).toBe(false);
		wiki.addTiddler({title: "Source",text: "yes"});
		expect(widgetNode.refresh({Source: {modified: true}})).toBe(true);
		expect(widget.inputDomNode.checked).toBe(true);
		// The state is now unchanged again
		expect(widgetNode.refresh({Unrelated: {modified: true}})).toBe(false);
	});

});
