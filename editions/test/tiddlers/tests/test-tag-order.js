/*\
title: test-tag-order.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Covers the order of a tiddler's tags, issue #8228 and PR #9994.

$:/config/Tags/SortFilter is a filter run applied to the tags shown on a
tiddler. The core default [sort[]] keeps them alphabetical, empty text keeps
the order they were added in, and the editor ignores a filter that drops tags.

manual: create a tiddler tagged "zulu Alpha .private mike", then set
$:/config/Tags/SortFilter to each value below and compare the tag pills.

\*/

"use strict";

describe("Tag order", function() {

	var TITLE = "$:/temp/test/tag-order",
		CONFIG = "$:/config/Tags/SortFilter";

	// Tag pills in the view and edit templates carry data-tag-title
	function collectTagTitles(node,results) {
		if(node.getAttribute && node.getAttribute("data-tag-title")) {
			results.push(node.getAttribute("data-tag-title"));
		}
		$tw.utils.each(node.childNodes,function(child) {
			collectTagTitles(child,results);
		});
		return results;
	}

	// The templates under test are core shadows, so this uses the test edition's own wiki
	function renderedTags(template) {
		var widgetNode = $tw.wiki.makeTranscludeWidget(template,{
				document: $tw.fakeDocument,
				importPageMacros: true,
				variables: {currentTiddler: TITLE}
			}),
			container = $tw.fakeDocument.createElement("div");
		widgetNode.render(container,null);
		return collectTagTitles(container,[]);
	}

	// sortFilter undefined means the core default, so no override tiddler is written
	function withTaggedTiddler(sortFilter,callback) {
		$tw.wiki.addTiddler({title: TITLE, tags: "zulu Alpha .private mike"});
		if(sortFilter !== undefined) {
			$tw.wiki.addTiddler({title: CONFIG, text: sortFilter});
		}
		try {
			return callback();
		} finally{
			$tw.wiki.deleteTiddler(TITLE);
			$tw.wiki.deleteTiddler(CONFIG);
		}
	}

	// manual: <$action-listops $tiddler="X" $tags="mike"/> on a tiddler tagged "zulu Alpha"
	// gives tags "zulu Alpha mike"; released versions stored "Alpha mike zulu"
	it("keeps the stored tag order when <$action-listops> adds a tag", function() {
		var wiki = new $tw.Wiki();
		wiki.addTiddlers([
			{title: "Root", text: ""},
			{title: "Target", tags: "zulu Alpha"}
		]);
		var widgetNode = wiki.makeTranscludeWidget("Root",{document: $tw.fakeDocument});
		widgetNode.render($tw.fakeDocument.createElement("div"),null);
		widgetNode.invokeActionString("<$action-listops $tiddler='Target' $tags='mike'/>",widgetNode,null,{});
		expect(wiki.getTiddler("Target").fields.tags).toEqual(["zulu","Alpha","mike"]);
	});

	it("shows a tiddler's tags in the order the setting gives", function() {
		var template = "$:/core/ui/ViewTemplate/tags/default";
		// The shadow default [sort[]] keeps tags alphabetical, as before version 5.5.0
		expect(withTaggedTiddler(undefined,function() {
			return renderedTags(template);
		})).toEqual([".private","Alpha","mike","zulu"]);
		// Empty text returns no tags, so the :else run shows them in the order they were added
		expect(withTaggedTiddler("",function() {
			return renderedTags(template);
		})).toEqual(["zulu","Alpha",".private","mike"]);
		// A custom filter may hide tags in the view
		expect(withTaggedTiddler("[!prefix[.]]",function() {
			return renderedTags(template);
		})).toEqual(["zulu","Alpha","mike"]);
	});

	// manual: with [!prefix[.]] the view hides .private, but editing the tiddler still shows it
	it("shows every tag in the editor when the setting would hide one", function() {
		expect(withTaggedTiddler("[!prefix[.]]",function() {
			return renderedTags("$:/core/ui/EditTemplate/tags");
		})).toEqual(["zulu","Alpha",".private","mike"]);
	});

});
