/*\
title: test-load-wiki-tiddlers.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for loading wiki configuration supplied by an embedding application.

\*/
"use strict";

if($tw.node) {
	const fs = require("fs"),
		os = require("os"),
		path = require("path");

	describe("$tw.loadWikiTiddlers in-memory configuration",function() {
		it("merges included builds without changing a reusable wikiInfo object",function() {
			const wikiPath = fs.mkdtempSync(path.join(os.tmpdir(),"tw-include-")),
				parent = path.join(wikiPath,"parent"),
				config = Object.freeze({includeWikis:["parent"],build:{local:["--version"]}});
			try {
				fs.mkdirSync(parent);
				fs.writeFileSync(path.join(parent,"tiddlywiki.info"),JSON.stringify({build:{shared:["--help"]}}));
				for(let i=0; i<2; i++) {
					const loaded = $tw.loadWikiTiddlers(wikiPath,{wikiInfo:config});
					expect(loaded.build.shared).toEqual(["--help"]);
					expect(loaded.build.local).toEqual(["--version"]);
					expect(config.build.shared).toBeUndefined();
				}
			} finally{
				fs.rmSync(wikiPath,{recursive:true,force:true});
			}
		});

		it("loads a flat wiki using in-memory wikiInfo and filesInfo",function() {
			const wikiPath = fs.mkdtempSync(path.join(os.tmpdir(),"tw-memory-wiki-")),
				title = "InjectedFlatWikiNote",
				filepath = path.join(wikiPath,title + ".md"),
				oldTiddler = $tw.wiki.getTiddler(title),
				oldWikiPath = $tw.boot.wikiPath,
				oldWikiTiddlersPath = $tw.boot.wikiTiddlersPath,
				oldFiles = $tw.boot.files,
				oldOriginalPaths = $tw.wiki.getTiddler("$:/config/OriginalTiddlerPaths");
			fs.writeFileSync(filepath,"# In-memory configuration\n","utf8");
			try {
				$tw.boot.wikiPath = wikiPath;
				$tw.boot.files = Object.create(null);
				const wikiInfo = $tw.loadWikiTiddlers(wikiPath,{
					wikiInfo: {
						plugins: [],
						themes: [],
						languages: [],
						config: {
							"default-tiddler-location": "."
						}
					},
					filesInfo: {
						directories: [{
							path: ".",
							filesRegExp: "^.*\\.md$",
							isTiddlerFile: false,
							isEditableFile: true,
							fields: {
								title: {source: "basename"},
								type: "text/markdown"
							}
						}]
					}
				});
				expect(wikiInfo).toBeTruthy();
				expect($tw.boot.wikiTiddlersPath).toBe(wikiPath);
				expect($tw.wiki.getTiddlerText(title)).toBe("# In-memory configuration\n");
				expect($tw.wiki.getTiddler(title).fields.type).toBe("text/markdown");
				expect($tw.boot.files[title].filepath).toBe(filepath);
				expect(fs.existsSync(path.join(wikiPath,"tiddlywiki.info"))).toBe(false);
				expect(fs.existsSync(path.join(wikiPath,"tiddlywiki.files"))).toBe(false);
			} finally{
				if(oldTiddler) {
					$tw.wiki.addTiddler(oldTiddler);
				} else {
					$tw.wiki.deleteTiddler(title);
				}
				if(oldOriginalPaths) {
					$tw.wiki.addTiddler(oldOriginalPaths);
				} else {
					$tw.wiki.deleteTiddler("$:/config/OriginalTiddlerPaths");
				}
				$tw.boot.files = oldFiles;
				$tw.boot.wikiPath = oldWikiPath;
				$tw.boot.wikiTiddlersPath = oldWikiTiddlersPath;
				fs.rmSync(wikiPath,{recursive: true,force: true});
			}
		});
	});
}
