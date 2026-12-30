/*\
title: test-alias.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for module aliases in require().

\*/
"use strict";

describe("Module aliases",() => {
	let wiki, previousWiki, titles, types, aliases;

	beforeEach(() => {
		previousWiki = $tw.wiki;
		wiki = new $tw.Wiki();
		$tw.wiki = wiki;
		titles = $tw.modules.titles;
		types = $tw.modules.types;
		aliases = $tw.modules.aliases;
		$tw.modules.titles = {};
		$tw.modules.types = {};
		$tw.modules.aliases = Object.create(null);
	});

	afterEach(() => {
		$tw.wiki = previousWiki;
		$tw.modules.titles = titles;
		$tw.modules.types = types;
		$tw.modules.aliases = aliases;
	});

	function library(title,names,text) {
		return {
			title: title,
			type: "application/javascript",
			"module-type": "library",
			"module-aliases": names,
			text: text || "exports.title = " + JSON.stringify(title) + ";"
		};
	}

	it("parses and serializes the field as a list",() => {
		const tiddler = new $tw.Tiddler(library("Library","foo [[hello world]]"));
		expect(tiddler.fields["module-aliases"]).toEqual(["foo","hello world"]);
		expect(tiddler.getFieldString("module-aliases")).toBe("foo [[hello world]]");
	});

	it("shares exports across aliases and resolves dependencies relative to the real title",() => {
		wiki.addTiddlers([
			{title: "example",text: "An ordinary note"},
			library("$:/lib/main.js","example [[another name]]","exports.dep = require('./dep');"),
			library("$:/lib/dep.js","dependency"),
			library("client","client-alias","exports.lib = require('example');")
		]);
		wiki.defineTiddlerModules();
		const lib = $tw.modules.execute("client").lib;
		expect(lib.dep.title).toBe("$:/lib/dep.js");
		expect(lib).toBe($tw.modules.execute("another name"));
		expect(lib).toBe($tw.modules.execute("$:/lib/main.js"));
	});

	it("does not mistake inherited properties for registered modules",() => {
		wiki.addTiddler(library("Library","constructor __proto__"));
		wiki.defineTiddlerModules();
		expect($tw.modules.execute("constructor").title).toBe("Library");
		expect($tw.modules.execute("__proto__").title).toBe("Library");
	});

	const matchingTitles = ["example","example.js","example/index.js"];
	for(const title of matchingTitles) {
		it("prefers the real module " + title + " to an alias",() => {
			wiki.addTiddlers([library("Library","example"),library(title,"other")]);
			wiki.defineTiddlerModules();
			expect($tw.modules.execute("example").title).toBe(title);
		});
	}

	it("registers JSON and dictionary modules",() => {
		wiki.addTiddlers([
			new $tw.Tiddler(library("Data","data"),{type: "application/json",text: "{\"value\":\"json\"}"}),
			new $tw.Tiddler(library("Dictionary","dict"),{type: "application/x-tiddler-dictionary",text: "value: dictionary"})
		]);
		wiki.defineTiddlerModules();
		expect($tw.modules.execute("data").value).toBe("json");
		expect($tw.modules.execute("dict").value).toBe("dictionary");
	});

	it("ignores drafts, nonmodules and unsupported ordinary tiddlers",() => {
		wiki.addTiddlers([
			new $tw.Tiddler(library("Draft","draft"),{"draft.of": "Original"}),
			{title: "Note","module-aliases": "note"},
			new $tw.Tiddler(library("Unsupported","unsupported"),{type: "text/plain"})
		]);
		wiki.defineTiddlerModules();
		expect(Object.keys($tw.modules.aliases)).toEqual([]);
	});

	function addPlugin(title,priority,modules) {
		const tiddlers = {Shared: {text: title}};
		for(const name of modules) {
			tiddlers[name] = library(name,"example");
		}
		wiki.addTiddler({
			title: title,type: "application/json","plugin-type": "plugin",
			"plugin-priority": priority,text: JSON.stringify({tiddlers: tiddlers})
		});
	}

	function definePlugins() {
		wiki.readPluginInfo();
		wiki.registerPluginTiddlers("plugin");
		wiki.unpackPluginTiddlers();
		wiki.defineShadowModules();
	}

	it("skips shadow modules overridden by ordinary tiddlers",() => {
		addPlugin("plugin","1",["Library"]);
		wiki.addTiddler({title: "Library",text: "Ordinary override"});
		definePlugins();
		wiki.defineTiddlerModules();
		expect($tw.modules.aliases.example).toBeUndefined();
	});

	it("uses plugin precedence without reordering module definitions",() => {
		addPlugin("high","30",["Alpha"]);
		addPlugin("low","10",["Zulu"]);
		definePlugins();
		expect(Object.keys($tw.modules.types.library)).toEqual(["Alpha","Zulu"]);
		expect(wiki.getShadowSource("Shared")).toBe("high");
		expect($tw.modules.execute("example").title).toBe("Alpha");
		// Unpacking does not replace code already registered in this boot.
		wiki.unregisterPluginTiddlers("plugin",["high"]);
		wiki.unpackPluginTiddlers();
		expect(wiki.getShadowSource("Shared")).toBe("low");
		expect($tw.modules.aliases.example).toBe("Alpha");
	});

	it("uses title order for ties and registers ordinary aliases last",() => {
		addPlugin("plugin-B","1",["Beta","Alpha"]);
		addPlugin("plugin-A","1",["Zulu"]);
		definePlugins();
		expect($tw.modules.aliases.example).toBe("Beta");
		wiki.addTiddlers([library("Local B","example"),library("Local A","example")]);
		wiki.defineTiddlerModules();
		expect($tw.modules.aliases.example).toBe("Local B");
	});
});
