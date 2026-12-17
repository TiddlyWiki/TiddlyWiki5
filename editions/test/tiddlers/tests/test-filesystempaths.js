/*\
title: test-filesystempaths.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the folder map behind [<title>tiddlerfilepath:conflict[]], which reports an
existing folder that differs from the computed one only in letter case, the folder
of new tiddlers that share a tag with pinned ones, and where the button "New
tiddler like this one" shows.

Reproduce the folder map by hand in the F12 console of a wiki that has the filesystempaths
plugin, such as editions/test. A new $tw.Wiki() leaves the open wiki untouched:

	var wiki = new $tw.Wiki();
	wiki.addTiddler({title: "$:/config/FileSystemPaths", text: "[tag[Lower]addprefix[howtos/]]\n[tag[Upper]addprefix[Howtos/]]"});
	wiki.addTiddler({title: "A", tags: "Lower"});
	wiki.addTiddler({title: "B", tags: "Upper"});
	wiki.filterTiddlers("B +[tiddlerfilepath:conflict[]]");    // expected: ["howtos"]
	wiki.addTiddler({title: "A", tags: "Upper"});
	wiki.filterTiddlers("B +[tiddlerfilepath:conflict[]]");    // expected: []

\*/

"use strict";

describe("tiddlerfilepath:conflict", function() {

	var wiki;

	function conflict() {
		return wiki.filterTiddlers("B +[tiddlerfilepath:conflict[]]");
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddler({title: "$:/config/FileSystemPaths", text: "[tag[Lower]addprefix[howtos/]]\n[tag[Upper]addprefix[Howtos/]]"});
		wiki.addTiddler({title: "A", tags: "Lower"});
		wiki.addTiddler({title: "B", tags: "Upper"});
	});

	// Must be correct in the same tick, before any change event is sent.
	// By hand: the recipe above, with each change below in place of its last addTiddler.
	it("should follow every change of a saved tiddler", function() {
		expect(conflict()).toEqual(["howtos"]);
		wiki.addTiddler({title: "A", tags: "Upper"});
		expect(conflict()).toEqual([]);
		wiki.addTiddler({title: "C", tags: "Lower"});
		expect(conflict()).toEqual(["howtos"]);
		wiki.deleteTiddler("C");
		expect(conflict()).toEqual([]);
		wiki.addTiddler({title: "$:/config/FileSystemPaths", text: "[match[A]addprefix[HOWTOS/]]\n[tag[Upper]addprefix[Howtos/]]"});
		expect(conflict()).toEqual(["HOWTOS"]);
	});

	// Each key press writes a draft or a state tiddler, so a rebuild there makes typing slow.
	// By hand: in tw5.com, run this line twice. Expected: a few milliseconds the second time, not hundreds.
	//   $tw.wiki.addTiddler({title: "$:/temp/x"}); console.time("c"); $tw.wiki.filterTiddlers("HelloThere +[tiddlerfilepath:conflict[]]"); console.timeEnd("c");
	it("should not compute all paths again while typing", function() {
		conflict();
		var computed = spyOn($tw.utils,"sanitizeTiddlerFilepath").and.callThrough();
		[
			{title: "Draft of 'A'", "draft.of": "A", "draft.title": "A", text: "x"},
			{title: "$:/state/tab-1", text: "x"},
			{title: "$:/temp/search", text: "x"}
		].forEach(function(fields) {
			computed.calls.reset();
			wiki.addTiddler(fields);
			expect(conflict()).toEqual(["howtos"]);
			// Only the path of B itself
			expect(computed.calls.count()).toBe(1);
		});
	});
});

// Community cards are pinned in community/people, outside of the wiki folder, and new cards belong there too.
// By hand: in tw5.com, run the lines below. Expected: ../../../community/people/@new1.tid both times.
//   $tw.wiki.addTiddler({title: "@new1", tags: "Community/Person"});
//   $tw.wiki.filterTiddlers("@new1 +[tiddlerfilepath[]]");
//   $tw.wiki.addTiddler({title: "@new2", tags: "Community/Person"});
//   $tw.wiki.filterTiddlers("@new1 +[tiddlerfilepath[]]");
describe("tiddlerfilepath of tiddlers that share a tag with pinned ones",function() {

	var wiki;

	function path(title) {
		return wiki.filterTiddlers("[<title>tiddlerfilepath[]]",{getVariable: function() { return title; }})[0];
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddlers([
			{title: "$:/config/OriginalTiddlerPaths", type: "application/json", text: JSON.stringify({"@a": "../people/a.tid", "@b": "../people/b.tid", "Logo": "../shared/Logo.tid"})},
			{title: "@a", tags: "Person"},
			{title: "@b", tags: "Person"},
			{title: "Logo", tags: "picture"}
		]);
	});

	it("should put several new tiddlers into the pinned folder",function() {
		wiki.addTiddler({title: "@new1", tags: "Person"});
		expect(path("@new1")).toBe("../people/@new1.tid");
		wiki.addTiddler({title: "@new2", tags: "Person"});
		expect(path("@new1")).toBe("../people/@new1.tid");
		expect(path("@new2")).toBe("../people/@new2.tid");
	});

	it("should ignore drafts",function() {
		wiki.addTiddler({title: "New Logo", tags: "picture"});
		["1","2","3"].forEach(function(n) {
			wiki.addTiddler({title: "Draft " + n, tags: "picture", "draft.of": "Logo " + n, "draft.title": "Logo " + n});
		});
		expect(path("New Logo")).toBe("../shared/New Logo.tid");
	});

	it("should not follow a pinned minority",function() {
		wiki.addTiddlers([{title: "Photo 1", tags: "picture"},{title: "Photo 2", tags: "picture"},{title: "Photo 3", tags: "picture"}]);
		expect(path("Photo 1")).toBe("Photo 1.tid");
	});
});

// The button creates a draft with the tags and field names of the current tiddler.
// By hand: in tw5.com, run the line below and open HelloThere, $:/changenotes/5.5.0/#10063, Motovun Jack.jpg
// and $:/SiteTitle. Expected: the button at the top right of the first two, none on the other two.
//   $tw.wiki.addTiddler({title: "$:/config/FileSystemPaths/LikeThisButton", text: "yes"});
describe("New tiddler like this one",function() {

	var TEMPLATE = "$:/plugins/tiddlywiki/filesystempaths/ui/like-this",
		wiki;

	function titlesWithButton(setting) {
		wiki.addTiddler({title: "$:/config/FileSystemPaths/LikeThisButton", text: setting});
		return ["Text","Image.jpg","External.jpg","$:/changenotes/5.5.0/#1","$:/SiteTitle","Draft of 'Text'","Missing"].filter(function(title) {
			var html = wiki.renderText("text/html","text/vnd.tiddlywiki",'<$tiddler tiddler="' + title + '">{{||' + TEMPLATE + "}}</$tiddler>");
			return html.includes("tc-filesystempaths-like-chip");
		});
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddlers([
			$tw.wiki.getTiddler(TEMPLATE),
			{title: "Text", tags: "Howto"},
			{title: "Image.jpg", tags: "picture", type: "image/jpeg"},
			// Saved as a .tid file, because the image itself is elsewhere
			{title: "External.jpg", tags: "picture", type: "image/jpeg", _canonical_uri: "./images/External.jpg"},
			{title: "$:/changenotes/5.5.0/#1"},
			{title: "$:/SiteTitle"},
			{title: "Draft of 'Text'", "draft.of": "Text", "draft.title": "Text"}
		]);
	});

	it("should show on text tiddlers and on system tiddlers with an entry",function() {
		wiki.addTiddler({title: "Entry", type: "application/x-tiddler-dictionary", tags: "$:/tags/FileSystemPaths/LikeThis", text: "filter: [prefix[$:/changenotes/]]"});
		expect(titlesWithButton("yes")).toEqual(["Text","$:/changenotes/5.5.0/#1"]);
	});

	it("should never show while it is switched off",function() {
		expect(titlesWithButton("no")).toEqual([]);
	});
});

// A click must create a tiddler that is saved in the folder of the original, if its tags or its title allow that.
// By hand: in tw5.com, switch the button on as above and click it on the tiddlers below. Expected in the new draft:
//   Core Macros                         tags Macros and Core Macros
//   ButtonWidget/Example/Accessibility  title ButtonWidget/Example/New Tiddler
//   HelloThere                          tag Welcome, the tag of HelloThere itself
//   SystemTag: $:/tags/Macro            title SystemTag: $:/tags/
describe("A new tiddler like this one",function() {

	var TEMPLATE = "$:/plugins/tiddlywiki/filesystempaths/ui/like-this",
		wiki;

	function findButton(widget) {
		return widget.parseTreeNode && widget.parseTreeNode.type === "button" ? widget : widget.children.map(findButton).find(Boolean);
	}

	// Clicks the button on a tiddler and returns the fields of the draft
	function like(title) {
		var widget = wiki.makeTranscludeWidget(TEMPLATE,{document: $tw.fakeDocument, variables: {currentTiddler: title}});
		widget.render($tw.fakeDocument.createElement("div"),null);
		var button = findButton(widget);
		// The fake DOM has no layout, which $action-navigate asks for
		button.getBoundingClientRect = function() { return {}; };
		button.invokeActions(button,{});
		return wiki.getTiddler(wiki.filterTiddlers("[has[draft.of]]")[0]).getFieldStrings();
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddlers([
			$tw.wiki.getTiddler(TEMPLATE),
			{title: "$:/config/FileSystemPaths/LikeThisButton", text: "yes"},
			{title: "$:/config/FileSystemPaths", text: [
				"[tag[Macros]tag[Core Macros]] [match[Core Macros]] +[addprefix[macros/core/]]",
				"[tag[Test]addprefix[testcases/]]",
				"[!is[system]] :filter[tagging[]] :map[addsuffix[/]addsuffix<currentTiddler>]",
				"[has[tags]] :map[tags[]first[]addsuffix[/]addsuffix<currentTiddler>]"
			].join("\n")}
		]);
	});

	it("should get all tags that the rule of the original needs",function() {
		wiki.addTiddler({title: "Core Macros", tags: "Reference"});
		expect(like("Core Macros").tags).toBe("Macros [[Core Macros]]");
	});

	it("should keep the title up to the last slash if that makes the folder",function() {
		wiki.addTiddler({title: "Widget/Example/One", tags: "Test"});
		expect(like("Widget/Example/One")["draft.title"]).toBe("Widget/Example/New Tiddler");
	});

	it("should be a sibling of a tiddler that is a tag itself",function() {
		wiki.addTiddlers([{title: "Hub", tags: "Welcome"},{title: "Child", tags: "Hub"}]);
		expect(like("Hub")).toEqual(jasmine.objectContaining({"draft.title": "New Tiddler", tags: "Welcome"}));
	});

	it("should follow the first matching entry",function() {
		wiki.addTiddlers([
			{title: "Entry 1", type: "application/x-tiddler-dictionary", tags: "$:/tags/FileSystemPaths/LikeThis", text: "filter: [prefix[Other: ]]\nnew-title: Other"},
			{title: "Entry 2", type: "application/x-tiddler-dictionary", tags: "$:/tags/FileSystemPaths/LikeThis", text: [
				"filter: [prefix[Special: ]]",
				"new-title: Special: $" + "{ [<currentTiddler>get[version]] }$/",
				"new-tags: Extra",
				"keep-fields: version"
			].join("\n")},
			{title: "Special: One", tags: "Test", version: "5", other: "x"}
		]);
		expect(like("Special: One")).toEqual(jasmine.objectContaining({"draft.title": "Special: 5/", tags: "Extra", version: "5", other: ""}));
	});
});
