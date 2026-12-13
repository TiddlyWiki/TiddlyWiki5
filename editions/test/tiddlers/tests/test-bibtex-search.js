/*\
title: test-bibtex-search.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the BibTeX plugin's search results list. Reproduce in the browser console of a wiki with the plugin:
$tw.wiki.filterTiddlers($tw.wiki.getTiddler("$:/plugins/tiddlywiki/bibtex/ui/search-results").fields["first-search-filter"],$tw.rootWidget.makeFakeWidgetWithVariables({userInput: "Rune"}))

\*/
"use strict";

describe("BibTeX search results", function() {

	var LIST = "$:/plugins/tiddlywiki/bibtex/ui/search-results",
		FILTER = "$:/plugins/tiddlywiki/bibtex/ui/search-filter";

	function search(wiki,userInput) {
		var filter = $tw.wiki.getTiddler(LIST).fields["first-search-filter"];
		return wiki.filterTiddlers(filter,$tw.rootWidget.makeFakeWidgetWithVariables({userInput: userInput}));
	}

	function makeWiki() {
		var wiki = new $tw.Wiki();
		wiki.addTiddler($tw.wiki.getTiddler(FILTER));
		wiki.addTiddlers([
			{title: "Dalgaard2001", "bibtex-entry-type": "inproceedings", "bibtex-author": "Dalgaard, Rune"},
			{title: "Rare2002", "bibtex-entry-type": "book", "bibtex-keywords": "hypertext"},
			{title: "Plain tiddler", text: "Rune hypertext", "other-field": "Rune"},
			{
				title: "Stamped2003",
				"bibtex-entry-type": "book",
				created: new Date(Date.UTC(1999,5,15)),
				modified: new Date(Date.UTC(1998,5,15)),
				creator: "Zelda",
				modifier: "Yannick"
			}
		]);
		return wiki;
	}

	it("matches any bibtex field, including rare ones", function() {
		var wiki = makeWiki();
		expect(search(wiki,"Rune")).toEqual(["Dalgaard2001"]);
		expect(search(wiki,"hypertext")).toEqual(["Rare2002"]);
	});

	it("does not match the tiddler's own metadata", function() {
		var wiki = makeWiki();
		expect(search(wiki,"Zelda")).toEqual([]);
		expect(search(wiki,"Yannick")).toEqual([]);
		expect(search(wiki,"1999")).toEqual([]);
		expect(search(wiki,"1998")).toEqual([]);
	});

	it("shows the empty message when no entry matches", function() {
		var output = $tw.wiki.renderTiddler("text/plain",LIST,{variables: {userInput: "no such entry", configTiddler: LIST}});
		expect(output).toContain($tw.wiki.renderText("text/plain","text/vnd.tiddlywiki","{{$:/language/Search/Matches/NoResult}}"));
	});

	// Discussion #10093: the tab is off by default, and the config tab checkbox adds it beside the core list.
	// Browser repro: open $:/plugins/tiddlywiki/bibtex/config, tick "Show the BibTeX tab", search, untick.
	it("shows the tab only after the config tab checkbox is ticked", function() {
		var TABS = "[all[shadows+tiddlers]tag[$:/tags/SearchResults]!has[draft.of]]",
			wiki = new $tw.Wiki();
		wiki.addTiddler($tw.wiki.getTiddler("$:/plugins/tiddlywiki/bibtex"));
		wiki.readPluginInfo();
		wiki.registerPluginTiddlers("plugin");
		wiki.unpackPluginTiddlers();
		expect(wiki.filterTiddlers(TABS)).toEqual([]);
		// Test scaffolding: render the config tab in a fake DOM and toggle its checkbox
		var widget = require("$:/core/modules/widgets/widget.js"),
			parser = wiki.parseTiddler("$:/plugins/tiddlywiki/bibtex/config"),
			root = new widget.widget({type: "widget", children: parser.tree},{wiki: wiki, document: $tw.fakeDocument});
		root.render($tw.fakeDocument.createElement("div"),null);
		function findTabCheckbox(node) {
			if(node.parseTreeNode && node.parseTreeNode.type === "checkbox" && node.getAttribute("tag") === "$:/tags/SearchResults") {
				return node;
			}
			for(var i = 0; i < (node.children || []).length; i++) {
				var found = findTabCheckbox(node.children[i]);
				if(found) {
					return found;
				}
			}
			return null;
		}
		var checkbox = findTabCheckbox(root);
		// The stub's empty tags field keeps this false, not undefined, which a refresh shows as partly selected
		expect(checkbox.getValue()).toBe(false);
		checkbox.inputDomNode.checked = true;
		checkbox.handleChangeEvent(null);
		expect(wiki.filterTiddlers(TABS)).toEqual([LIST]);
		// The stored copy only points at plugin tiddlers, so plugin upgrades still reach the tab
		expect(wiki.getTiddler(LIST).fields["first-search-filter"]).toBe("[subfilter{" + FILTER + "}]");
		checkbox.inputDomNode.checked = false;
		checkbox.handleChangeEvent(null);
		expect(wiki.filterTiddlers(TABS)).toEqual([]);
		expect(wiki.tiddlerExists(LIST)).toBe(false);
		expect(checkbox.getValue()).toBe(false);
	});

});
