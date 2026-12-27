/*\
title: test-configdemo.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Load the example edition with and without its optional providers.
\*/
"use strict";

if($tw.node) {
	describe("Config demo",function() {
		const path = require("path"),
			bibtex = "$:/plugins/tiddlywiki/bibtex",
			codemirror = "$:/plugins/tiddlywiki/codemirror";

		function setup(plugins) {
			const wiki = new $tw.Wiki();
			wiki.addTiddler($tw.wiki.getTiddler("$:/core"));
			for(const plugin of plugins) {
				wiki.addTiddler($tw.loadPluginFolder(path.resolve($tw.boot.corePath,"..",plugin.slice(3))));
			}
			wiki.readPluginInfo();
			wiki.registerPluginTiddlers("plugin");
			wiki.unpackPluginTiddlers();
			for(const file of $tw.loadTiddlersFromPath(path.resolve($tw.boot.corePath,"../editions/configdemo/tiddlers"))) {
				wiki.addTiddlers(file.tiddlers);
			}
			return wiki;
		}

		function find(wiki,term) {
			wiki.addTiddler({title: "$:/temp/configdemo/search",text: term});
			return wiki.renderTiddler("text/html","Find a setting");
		}

		it("does not need either plugin to edit core settings",function() {
			const wiki = setup([]);
			expect(find(wiki,"RecentLimit")).toContain('type="number"');
			expect(find(wiki,"BibTeX")).toContain("No matching setting");
			expect(find(wiki,"CodeMirror")).toContain("No matching setting");
		});

		it("discovers both plugin descriptions without writing their settings",function() {
			const wiki = setup([bibtex,codemirror]);
			expect(wiki.getShadowSource(bibtex + "/settings/Standard")).toBe(bibtex);
			expect(wiki.getShadowSource(codemirror + "/settings/tabSize")).toBe(codemirror);
			expect(find(wiki,"import rules")).toContain('type="checkbox"');
			expect(find(wiki,"tab width")).toContain('type="number"');
			expect(wiki.tiddlerExists("$:/config/BibTeX/Standard")).toBe(false);
			expect(wiki.tiddlerExists("$:/config/codemirror/tabSize")).toBe(false);
		});

		it("counts a conflicting descriptor even outside the search results",function() {
			const wiki = setup([bibtex]);
			wiki.addTiddler({title: "Other",tags: ["ConfigDemoItem"],"value-title": "$:/config/BibTeX/Standard"});
			const html = find(wiki,"import rules");
			expect(html).toContain("Read only: multiple descriptors");
			expect(html).not.toContain('type="checkbox"');
		});
	});
}
