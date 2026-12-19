/*\
title: test-alias.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the module-alias field mechanism:
- $tw.modules.execute() resolves module-alias to the real module title
- alias field is a string array (space-separated, [[bracket]] for multi-word)
- real title takes priority over module-alias
- require() caches results correctly

\*/
"use strict";

describe("module-alias field tests", () => {

	// ─── module-alias field is a standard TW string array ───────────────────

	describe("module-alias field string array format", () => {
		it("should parse space-separated aliases", () => {
			const arr = $tw.utils.parseStringArray("foo bar baz");
			expect(arr).toEqual(["foo","bar","baz"]);
		});

		it("should parse [[bracket]] syntax for multi-word aliases", () => {
			const arr = $tw.utils.parseStringArray("foo [[hello world]] baz");
			expect(arr).toEqual(["foo","hello world","baz"]);
		});
	});

	// ─── require() via module-alias — the core use case from issue #8999 ────

	describe("$tw.modules.execute() with module-alias (require alias)", () => {
		// Use unique names to avoid polluting the shared global $tw.modules state
		const REAL_TITLE = "$:/test-module-alias/prosemirror-model-" + Date.now();
		const ALIAS_NAME = "test-module-alias-prosemirror-model-" + Date.now();
		let originalAliases;

		beforeEach(() => {
			// Save state
			originalAliases = $tw.utils.extend(Object.create(null),$tw.modules.aliases);
			// Register a library module with the full $:/ path
			$tw.modules.define(REAL_TITLE,"library",(module,exports) => {
				exports.name = "prosemirror-model";
				exports.version = "1.0.0";
			});
			// Register the alias mapping (normally done by defineTiddlerModules via the module-alias field)
			$tw.modules.aliases[ALIAS_NAME] = REAL_TITLE;
		});

		afterEach(() => {
			// Restore aliases, remove the test module
			$tw.modules.aliases = originalAliases;
			delete $tw.modules.titles[REAL_TITLE];
		});

		it("require(short-alias) should return the module exports of the real title", () => {
			// This is the core scenario from issue #8999:
			// require('prosemirror-model') resolves to $:/plugins/tiddlywiki/prosemirror/lib/prosemirror-model
			const result = $tw.modules.execute(ALIAS_NAME);
			expect(result).toBeDefined();
			expect(result.name).toBe("prosemirror-model");
			expect(result.version).toBe("1.0.0");
		});

		it("require(full-title) should still work as before", () => {
			const result = $tw.modules.execute(REAL_TITLE);
			expect(result).toBeDefined();
			expect(result.name).toBe("prosemirror-model");
		});

		it("require() result is cached — calling twice returns the same exports object", () => {
			const r1 = $tw.modules.execute(ALIAS_NAME);
			const r2 = $tw.modules.execute(ALIAS_NAME);
			expect(r1).toBe(r2);
		});

		it("module-alias should NOT shadow a real title — full title wins", () => {
			// If a module is registered both as a real title and also mapped via alias,
			// the real title takes priority over the alias resolution
			const DIRECT_TITLE = ALIAS_NAME;
			$tw.modules.define(DIRECT_TITLE,"library",(module,exports) => {
				exports.name = "direct";
			});
			const result = $tw.modules.execute(ALIAS_NAME);
			expect(result.name).toBe("direct");
			// cleanup
			delete $tw.modules.titles[DIRECT_TITLE];
		});

		it("multiple aliases can point to the same module", () => {
			const ALIAS2 = "test-module-alias-pm-model-" + Date.now();
			$tw.modules.aliases[ALIAS2] = REAL_TITLE;
			const r1 = $tw.modules.execute(ALIAS_NAME);
			const r2 = $tw.modules.execute(ALIAS2);
			expect(r1.name).toBe("prosemirror-model");
			expect(r2.name).toBe("prosemirror-model");
			delete $tw.modules.aliases[ALIAS2];
		});
	});

	// ─── module-alias field registration ────────────────────────────────────

	describe("module-alias registration", () => {
		const initialAliases = $tw.modules.aliases;
		let originalTitles, originalTypes, originalAliases, originalSources, sequence = 0;

		const getTitle = (name) => "$:/test-module-alias/registration/" + name + "-" + sequence++;

		beforeEach(() => {
			originalTitles = $tw.modules.titles;
			originalTypes = $tw.modules.types;
			originalAliases = $tw.modules.aliases;
			originalSources = $tw.modules.aliasSources;
			$tw.modules.aliasSources = Object.create(null);
			$tw.modules.titles = Object.create(null);
			$tw.modules.types = Object.create(null);
			$tw.modules.aliases = Object.create(null);
		});

		afterEach(() => {
			$tw.modules.titles = originalTitles;
			$tw.modules.types = originalTypes;
			$tw.modules.aliases = originalAliases;
			$tw.modules.aliasSources = originalSources;
		});

		it("should use a null-prototype aliases map", () => {
			expect(Object.getPrototypeOf(initialAliases)).toBeNull();
		});

		it("should register aliases for JavaScript, JSON and dictionary modules", () => {
			const jsTitle = getTitle("javascript"),
				jsonTitle = getTitle("json"),
				dictionaryTitle = getTitle("dictionary"),
				jsAlias = "test-alias-js-" + sequence,
				jsonAlias = "test-alias-json-" + sequence,
				dictionaryAlias = "test-alias-dictionary-" + sequence;
			const wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{
					title: jsTitle,
					type: "application/javascript",
					"module-type": "library",
					"module-alias": jsAlias,
					text: "exports.value = 'javascript';"
				},
				{
					title: jsonTitle,
					type: "application/json",
					"module-type": "library",
					"module-alias": jsonAlias,
					text: "{\"value\":\"json\"}"
				},
				{
					title: dictionaryTitle,
					type: "application/x-tiddler-dictionary",
					"module-type": "library",
					"module-alias": dictionaryAlias,
					text: "value: dictionary"
				}
			]);
			wiki.defineTiddlerModules();
			expect($tw.modules.aliases[jsAlias]).toBe(jsTitle);
			expect($tw.modules.aliases[jsonAlias]).toBe(jsonTitle);
			expect($tw.modules.aliases[dictionaryAlias]).toBe(dictionaryTitle);
		});

		it("should ignore module-alias fields on nonmodules", () => {
			const tiddlerTitle = getTitle("nonmodule"),
				unsupportedTitle = getTitle("unsupported"),
				tiddlerAlias = "test-alias-nonmodule-" + sequence,
				unsupportedAlias = "test-alias-unsupported-" + sequence;
			const wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{
					title: tiddlerTitle,
					type: "text/vnd.tiddlywiki",
					"module-alias": tiddlerAlias,
					text: "Not a module"
				},
				{
					title: unsupportedTitle,
					type: "text/vnd.tiddlywiki",
					"module-type": "library",
					"module-alias": unsupportedAlias,
					text: "Not a supported module type"
				}
			]);
			wiki.defineTiddlerModules();
			expect($tw.utils.hop($tw.modules.aliases,tiddlerAlias)).toBe(false);
			expect($tw.utils.hop($tw.modules.aliases,unsupportedAlias)).toBe(false);
		});

		it("should ignore aliases from overridden shadow modules", () => {
			const pluginTitle = getTitle("plugin"),
				visibleTitle = getTitle("visible-shadow"),
				overriddenTitle = getTitle("overridden-shadow"),
				visibleAlias = "test-alias-visible-shadow-" + sequence,
				overriddenAlias = "test-alias-overridden-shadow-" + sequence;
			const wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{
					title: pluginTitle,
					type: "application/json",
					"plugin-type": "plugin",
					text: JSON.stringify({tiddlers: {
						[visibleTitle]: {
							title: visibleTitle,
							type: "application/javascript",
							"module-type": "library",
							"module-alias": visibleAlias,
							text: "exports.value = 'visible';"
						},
						[overriddenTitle]: {
							title: overriddenTitle,
							type: "application/javascript",
							"module-type": "library",
							"module-alias": overriddenAlias,
							text: "exports.value = 'shadow';"
						}
					}})
				},
				{title: overriddenTitle, text: "Ordinary override"}
			]);
			wiki.readPluginInfo();
			wiki.registerPluginTiddlers("plugin");
			wiki.unpackPluginTiddlers();
			wiki.defineShadowModules();
			wiki.defineTiddlerModules();
			expect($tw.modules.aliases[visibleAlias]).toBe(visibleTitle);
			expect($tw.modules.aliasSources[visibleAlias]).toEqual([{title: visibleTitle,source: pluginTitle}]);
			expect($tw.modules.aliasSources[overriddenAlias]).toBeUndefined();
			expect($tw.utils.hop($tw.modules.aliases,overriddenAlias)).toBe(false);
		});

		function addPlugin(wiki,title,priority,modules) {
			const tiddlers = {Shared: {text: title}};
			modules.forEach((name) => {
				tiddlers[name] = {
					type: "application/javascript",
					"module-type": "library",
					"module-alias": "example",
					text: "exports.title = " + JSON.stringify(name) + ";"
				};
			});
			wiki.addTiddler({
				title: title,type: "application/json","plugin-type": "plugin",
				"plugin-priority": priority,text: JSON.stringify({tiddlers: tiddlers})
			});
		}

		function unpack(wiki) {
			wiki.readPluginInfo();
			wiki.registerPluginTiddlers("plugin");
			wiki.unpackPluginTiddlers();
		}

		it("resolves aliases by plugin precedence without reordering module definitions",() => {
			const wiki = new $tw.Wiki(), previousWiki = $tw.wiki;
			spyOn(console,"warn");
			addPlugin(wiki,"high","30",["Alpha"]);
			addPlugin(wiki,"low","10",["Zulu"]);
			unpack(wiki);
			wiki.defineShadowModules();
			expect(Object.keys($tw.modules.types.library)).toEqual(["Alpha","Zulu"]);
			expect($tw.modules.aliasSources.example).toEqual([
				{title: "Zulu",source: "low"},
				{title: "Alpha",source: wiki.getShadowSource("Shared")}
			]);
			expect(wiki.getShadowSource("Shared")).toBe("high");
			try {
				$tw.wiki = wiki;
				expect($tw.modules.execute("example").title).toBe("Alpha");
			} finally{
				$tw.wiki = previousWiki;
			}
			// Unpacking does not replace code already registered in this boot.
			wiki.unregisterPluginTiddlers("plugin",["high"]);
			wiki.unpackPluginTiddlers();
			expect(wiki.getShadowSource("Shared")).toBe("low");
			expect($tw.modules.aliases.example).toBe("Alpha");
		});

		it("uses plugin order for ties and registers ordinary aliases last",() => {
			const wiki = new $tw.Wiki();
			spyOn(console,"warn");
			addPlugin(wiki,"plugin-B","1",["Beta","Alpha"]);
			addPlugin(wiki,"plugin-A","1",["Zulu"]);
			unpack(wiki);
			wiki.defineShadowModules();
			expect($tw.modules.aliasSources.example.map((provider) => provider.title)).toEqual(["Zulu","Alpha","Beta"]);
			wiki.addTiddler({title: "Local",type: "application/javascript","module-type": "library","module-alias": "example",text: ""});
			wiki.defineTiddlerModules();
			expect($tw.modules.aliases.example).toBe("Local");
		});

		it("should warn and use the latest module title for duplicate aliases", () => {
			spyOn(console,"warn");
			const firstTitle = getTitle("duplicate-first"),
				secondTitle = getTitle("duplicate-second"),
				alias = "test-alias-duplicate-" + sequence;
			const firstWiki = new $tw.Wiki(),
				secondWiki = new $tw.Wiki();
			firstWiki.addTiddler({
				title: firstTitle,
				type: "application/javascript",
				"module-type": "library",
				"module-alias": alias,
				text: "exports.value = 'first';"
			});
			firstWiki.defineTiddlerModules();
			secondWiki.addTiddler({
				title: secondTitle,
				type: "application/javascript",
				"module-type": "library",
				"module-alias": alias,
				text: "exports.value = 'second';"
			});
			secondWiki.defineTiddlerModules();
			expect($tw.modules.aliases[alias]).toBe(secondTitle);
			expect($tw.modules.aliasSources[alias]).toEqual([{title: firstTitle,source: null},{title: secondTitle,source: null}]);
			expect(console.warn).toHaveBeenCalledWith(`Module alias '${alias}' redefined from '${firstTitle}' to '${secondTitle}'`,$tw.modules.aliasSources[alias]);
		});
	});

});
