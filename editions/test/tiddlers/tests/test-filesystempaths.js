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

var filepath = require("$:/plugins/tiddlywiki/filesystempaths/filepath.js");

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

	// TiddlyWiki5-c8pq: the startup module records the titles of $tw.wiki; here the test records them itself.
	// By hand: in tw5.com, add three tiddlers tagged only Community/Robot. Expected: ../../../community/people/<title>.tid for each.
	it("should not let new tiddlers outvote a pinned folder",function() {
		filepath.recordExisting(wiki);
		["1","2","3"].forEach(function(n) {
			wiki.addTiddler({title: "New Logo " + n, tags: "picture"});
		});
		expect(path("New Logo 1")).toBe("../shared/New Logo 1.tid");
		expect(path("New Logo 3")).toBe("../shared/New Logo 3.tid");
		expect(wiki.filterTiddlers("[[Other Logo]tiddlerfilepath:new[],[picture]]")).toEqual(["../shared/Other Logo.tid"]);
	});

	// By hand: in tw5.com, run checkfilesystempaths. Expected: $:/tw5.com/releases/ViewTemplateBodyFilters stays in _system, not next to the pinned community card that shares its tag.
	it("should keep a tiddler that existed at startup out of a pinned sibling's folder",function() {
		wiki.addTiddler({title: "Photo", tags: "picture"});
		filepath.recordExisting(wiki);
		expect(path("Photo")).toBe("Photo.tid");
	});

	it("should not follow a pinned minority that existed at startup",function() {
		wiki.addTiddlers([{title: "Photo 1", tags: "picture"},{title: "Photo 2", tags: "picture"},{title: "Photo 3", tags: "picture"}]);
		filepath.recordExisting(wiki);
		wiki.addTiddler({title: "New Photo", tags: "picture"});
		expect(path("New Photo")).toBe("New Photo.tid");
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

// An entry can ask for a value first, eg the number of the pull request for change and impact notes.
// By hand: in tw5.com, switch the button on as above, open $:/changenotes/5.4.0/#8972/impacts/parenthesised-field-names,
// click the button, type a number and press Enter. Expected:
//   10063  one draft, title $:/changenotes/5.5.0/#10063/impacts/
//   99999  a dropdown for the version, then two drafts, the change note $:/changenotes/5.5.0/#99999 and its impact note
//   no number, or a title that exists already: nothing happens
describe("A new tiddler like this one that asks first",function() {

	var TEMPLATE = "$:/plugins/tiddlywiki/filesystempaths/ui/like-this",
		wiki,hasDropdown,links;

	// Opens the box on a tiddler, types the answer, optionally chooses from the dropdown and clicks "Create".
	// Returns the titles and the pr, parent and version fields of the drafts
	function answer(title,text,choice) {
		var widget = wiki.makeTranscludeWidget(TEMPLATE,{document: $tw.fakeDocument, variables: {currentTiddler: title}}),
			container = $tw.fakeDocument.createElement("div"),
			buttons = [];
		function collect(w) {
			if(w.parseTreeNode && w.parseTreeNode.type === "button") {
				// The fake DOM has no layout, which $action-navigate asks for
				w.getBoundingClientRect = function() { return {}; };
				buttons.push(w);
			}
			w.children.forEach(collect);
		}
		wiki.addTiddler({title: "$:/state/filesystempaths/like-this/" + title, text: "open"});
		wiki.addTiddler({title: "$:/temp/filesystempaths/like-this/answer/" + title, text: text});
		if(choice) {
			wiki.addTiddler({title: "$:/temp/filesystempaths/like-this/choice/" + title, text: choice});
		}
		widget.render(container,null);
		hasDropdown = container.innerHTML.includes("<select");
		links = container.innerHTML.match(/href="[^"]*"/g);
		collect(widget);
		buttons[1].invokeActionString(buttons[1].actions,buttons[1],null,{});
		return wiki.filterTiddlers("[has[draft.of]sort[]]").map(function(draft) {
			var fields = wiki.getTiddler(draft).fields;
			return [fields["draft.title"],fields.pr,fields.parent,fields.version];
		});
	}

	function entry(title,lines) {
		return {title: title, type: "application/x-tiddler-dictionary", tags: "$:/tags/FileSystemPaths/LikeThis", text: lines.join("\n")};
	}

	beforeEach(function() {
		wiki = new $tw.Wiki();
		wiki.addTiddlers([
			$tw.wiki.getTiddler(TEMPLATE),
			{title: "$:/config/FileSystemPaths/LikeThisButton", text: "yes"},
			entry("Note entry",["filter: [prefix[Note ]!suffix[/Impact]]","ask: Number","accept: [trim[#]regexp[^\\d+$]]","new-title: Note $(answer)$","exists: [tag[Note]pr<answer>]","set-pr: $(answer)$","choose: Version","choices: v2 v1","set-version: $(choice)$"]),
			entry("Hub entry",["filter: [match[Hub]]","choose: Type","choices: Note Page","like: [<choice>match[Note]then[Note 1]] ~[[Page]]"]),
			entry("Impact entry",["filter: [suffix[/Impact]]","ask: Number","accept: [trim[#]regexp[^\\d+$]]","target: [tag[Note]pr<answer>]",
				"missing-like: [prefix[Note ]!suffix[/Impact]]","new-title: $(target)$/Impact","set-parent: $(target)$"]),
			{title: "Note 1", tags: "Note", pr: "1", version: "v1"},
			{title: "Note 2", tags: "Note", pr: "2"},
			// Its title does not follow the entry
			{title: "Old note", tags: "Note", pr: "3"},
			{title: "Note 1/Impact", tags: "Impact", parent: "Note 1"},
			{title: "Hub", tags: "Index"},
			{title: "Page", tags: "Doc"}
		]);
	});

	it("should use the answer for the title and the fields",function() {
		expect(answer("Note 1","#7")).toEqual([["Note 7","7",undefined,"v2"]]);
	});

	it("should use the choice from the dropdown, also for the missing tiddler",function() {
		expect(answer("Note 1/Impact","7","v1")).toEqual([["Note 7","7",undefined,"v1"],["Note 7/Impact",undefined,"Note 7",undefined]]);
		expect(hasDropdown).toBe(true);
	});

	it("should find the tiddler that the new one belongs to",function() {
		expect(answer("Note 1/Impact","3")).toEqual([["Old note/Impact",undefined,"Old note",undefined]]);
		// The existing tiddler has its version already
		expect(hasDropdown).toBe(false);
	});

	it("should also create the tiddler that the new one belongs to if it is missing",function() {
		expect(answer("Note 1/Impact","7")).toEqual([["Note 7","7",undefined,"v2"],["Note 7/Impact",undefined,"Note 7",undefined]]);
	});

	it("should not open the missing tiddler twice",function() {
		answer("Note 1","7");
		expect(answer("Note 1/Impact","7")).toEqual([["Note 7","7",undefined,"v2"],["Note 7/Impact",undefined,"Note 7",undefined]]);
	});

	it("should create a new tiddler like the chosen one",function() {
		expect(answer("Hub","7")).toEqual([["Note 7","7",undefined,"v2"]]);
		expect(hasDropdown).toBe(true);
	});

	it("should not ask if the chosen one does not",function() {
		expect(answer("Hub","","Page").map(function(row) { return row[0]; })).toEqual(["New Tiddler"]);
	});

	it("should create nothing for an invalid answer, an existing title or an existing tiddler for that answer",function() {
		expect(answer("Note 1","x")).toEqual([]);
		expect(answer("Note 1","2")).toEqual([]);
		// Old note has pr 3, under another title
		expect(answer("Note 1","3")).toEqual([]);
		expect(links).toEqual(['href="#Old%20note"']);
	});
});
