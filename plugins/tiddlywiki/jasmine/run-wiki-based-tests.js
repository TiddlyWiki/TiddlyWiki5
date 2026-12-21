/*\
title: $:/plugins/tiddlywiki/jasmine/run-wiki-based-tests.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the wiki based tests

\*/

"use strict";

var TEST_WIKI_TIDDLER_FILTER = "[all[tiddlers+shadows]type[text/vnd.tiddlywiki-multiple]tag[$:/tags/wiki-test-spec]]";

describe("Wiki-based tests", function() {

	// The wikitext parser caches the rule classes that it builds from the $:/config/WikiParserRules/ tiddlers
	function resetParserRuleCache() {
		var WikiParser = $tw.Wiki.parsers["text/vnd.tiddlywiki"];
		delete WikiParser.prototype.pragmaRuleClasses;
		delete WikiParser.prototype.blockRuleClasses;
		delete WikiParser.prototype.inlineRuleClasses;
	}

	// Step through the test tiddlers
	var tests = $tw.wiki.filterTiddlers(TEST_WIKI_TIDDLER_FILTER);
	$tw.utils.each(tests,function(title) {
		var tiddler = $tw.wiki.getTiddler(title);
		it(tiddler.fields.title + ": " + tiddler.fields.description, function() {
			// Add our tiddlers
			var wiki = $tw.test.wiki(),
				coreTiddler = $tw.wiki.getTiddler("$:/core");
			if(coreTiddler) {
				wiki.addTiddler(coreTiddler);
			}
			wiki.addTiddlers(readMultipleTiddlersTiddler(title));
			// A test that provides its own parser rule config needs the cache rebuilt before and after, so that it neither ignores the config nor leaks it
			var hasParserRuleConfig = wiki.filterTiddlers("[all[tiddlers]prefix[$:/config/WikiParserRules/]]").length > 0;
			if(hasParserRuleConfig) {
				resetParserRuleCache();
			}
			try {
				// Unpack plugin tiddlers
				wiki.readPluginInfo();
				wiki.registerPluginTiddlers("plugin");
				wiki.unpackPluginTiddlers();
				wiki.addIndexersToWiki();
				// Clear changes queue
				wiki.clearTiddlerEventQueue();
				// Complain if we don't have the ouput and expected results
				if(!wiki.tiddlerExists("Output")) {
					throw "Missing 'Output' tiddler";
				}
				if(wiki.tiddlerExists("ExpectedResult")) {
					// Construct the widget node
					var text = "{{Output}}\n\n";
					var widgetNode = createWidgetNode(parseText(text,wiki),wiki);
					// Render the widget node to the DOM
					var wrapper = renderWidgetNode(widgetNode);
					// Clear changes queue
					wiki.clearTiddlerEventQueue();
					// Run the actions if provided
					if(wiki.tiddlerExists("Actions")) {
						widgetNode.invokeActionString(wiki.getTiddlerText("Actions"));
						refreshWidgetNode(widgetNode,wrapper);
					}
					// Test the rendering
					expect(wrapper.innerHTML).toBe(wiki.getTiddlerText("ExpectedResult"));
				}
			} finally{
				if(hasParserRuleConfig) {
					resetParserRuleCache();
					// Restore the test edition's rules before another spec can
					// populate the shared prototype from a bare wiki.
					$tw.wiki.parseText("text/vnd.tiddlywiki","");
				}
			}
		});
	});

	function readMultipleTiddlersTiddler(title) {
		var rawTiddlers = $tw.wiki.getTiddlerText(title).split(/\r?\n\+\r?\n/mg);
		var tiddlers = [];
		$tw.utils.each(rawTiddlers,function(rawTiddler) {
			var fields = Object.create(null),
				split = rawTiddler.split(/\r?\n\r?\n/mg);
			if(split.length >= 1) {
				fields = $tw.utils.parseFields(split[0],fields);
			}
			if(split.length >= 2) {
				fields.text = split.slice(1).join("\n\n");
			}
			tiddlers.push(fields);
		});
		return tiddlers;
	}

	function createWidgetNode(parser,wiki) {
		return wiki.makeWidget(parser);
	}

	function parseText(text,wiki,options) {
		return wiki.parseText("text/vnd.tiddlywiki",text,options);
	}

	function renderWidgetNode(widgetNode) {
		$tw.fakeDocument.setSequenceNumber(0);
		var wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		// console.log(require("util").inspect(wrapper,{depth: 8}));
		return wrapper;
	}

	function refreshWidgetNode(widgetNode,wrapper) {
		widgetNode.refresh(widgetNode.wiki.changedTiddlers,wrapper);
		// console.log(require("util").inspect(wrapper,{depth: 8}));
	}

});
