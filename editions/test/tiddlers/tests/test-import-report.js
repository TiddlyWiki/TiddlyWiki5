/*\
title: test-import-report.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the report that tm-perform-import writes to the import tiddler.

\*/

"use strict";

describe("Import report", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	function performImport(titles,extraFields) {
		var wiki = $tw.test.wiki(),
			importData = {tiddlers: {}};
		titles.forEach(function(title) {
			importData.tiddlers[title] = {title: title, text: "Imported"};
		});
		wiki.addTiddler(Object.assign({title: "$:/Import", type: "application/json", "plugin-type": "import", text: JSON.stringify(importData)},extraFields));
		var navigator = new widget.widget({type: "widget", children: [{type: "navigator"}]},{wiki: wiki, document: $tw.fakeDocument});
		navigator.render($tw.fakeDocument.createElement("div"),null);
		navigator.children[0].dispatchEvent({type: "tm-perform-import", param: "$:/Import"});
		return wiki;
	}

	// Returns the target and text of each item in the rendered report
	function getReportItems(wiki) {
		var widgetNode = wiki.makeTranscludeWidget("$:/Import",{document: $tw.fakeDocument, parseAsInline: false}),
			container = $tw.fakeDocument.createElement("div"),
			links = [],
			items = [];
		widgetNode.render(container,null);
		(function visit(node) {
			if(node.parseTreeNode && node.parseTreeNode.type === "link") {
				links.push(node.getAttribute("to"));
			}
			$tw.utils.each(node.children,visit);
		})(widgetNode);
		(function visit(node) {
			if(node.tag === "li") {
				items.push(node.textContent);
			}
			$tw.utils.each(node.children,visit);
		})(container);
		return {links: links, items: items};
	}

	it("should link to the imported tiddlers whatever characters their titles contain", function() {
		var titles = [
			"Mr. world-wide-web | my World",
			"|",
			"a ]] b",
			"a [[b]] c",
			"a [[b",
			"list[1]",
			"[[a|b]]",
			"Say \"hello\"",
			"Don't say \"a|b\"",
			"\"\"\"a]]' | \"b\"",
			"<b>bold</b> | <$text text='x'/>",
			"a < b",
			"}}} | {{{ [[x]] }}} `$(y)$` 100% %7C",
			"Ünï | 日本語 🎉"
		];
		var wiki = performImport(titles),
			report = getReportItems(wiki);
		titles.forEach(function(title) {
			expect(wiki.getTiddlerText(title)).toBe("Imported");
		});
		expect(report.links).toEqual(titles);
		expect(report.items).toEqual(titles);
	});

	it("should use the new title of renamed tiddlers", function() {
		var report = getReportItems(performImport(["Old"],{"rename-Old": "New | title"}));
		expect(report.links).toEqual(["New | title"]);
		expect(report.items).toEqual(["New | title"]);
	});

	it("should use a plain pretty link for other titles", function() {
		var wiki = performImport(["HelloThere","$:/my/tiddler","With some spaces"]);
		expect(wiki.getTiddlerText("$:/Import").split("\n").slice(-3)).toEqual([
			"# [[HelloThere]]",
			"# [[$:/my/tiddler]]",
			"# [[With some spaces]]"
		]);
	});

});
