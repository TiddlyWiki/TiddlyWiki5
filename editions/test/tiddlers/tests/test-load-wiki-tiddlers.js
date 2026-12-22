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

	describe("$tw.loadWikiTiddlers configuration",function() {
		let wikiPath, oldWiki, oldBoot;

		beforeEach(function() {
			wikiPath = fs.mkdtempSync(path.join(os.tmpdir(),"tw-load-wiki-"));
			oldWiki = $tw.wiki;
			oldBoot = {
				wikiPath: $tw.boot.wikiPath,
				wikiTiddlersPath: $tw.boot.wikiTiddlersPath,
				files: $tw.boot.files
			};
			$tw.wiki = new $tw.Wiki();
			$tw.boot.wikiPath = wikiPath;
			$tw.boot.files = Object.create(null);
		});

		afterEach(function() {
			$tw.wiki = oldWiki;
			Object.assign($tw.boot,oldBoot);
			fs.rmSync(wikiPath,{recursive:true,force:true});
		});

		it("loads local server overrides from disk but uses the configured directory for in-memory options",function() {
			const parent = path.join(wikiPath,"parent"),
				savePath = path.join(parent,"tiddlers"),
				localFile = path.join(wikiPath,"tiddlers","note.tid"),
				config = {"default-tiddler-location":"parent/tiddlers"};
			fs.mkdirSync(savePath,{recursive:true});
			fs.mkdirSync(path.dirname(localFile));
			fs.writeFileSync(path.join(parent,"tiddlywiki.info"),JSON.stringify({config:{"default-tiddler-location":"elsewhere"}}));
			fs.writeFileSync(path.join(wikiPath,"tiddlywiki.info"),JSON.stringify({includeWikis:["parent"],config:config}));
			fs.writeFileSync(path.join(savePath,"note.tid"),"title: Note\n\nparent");
			fs.writeFileSync(path.join(savePath,"shared.tid"),"title: Shared\n\nincluded");
			fs.writeFileSync(localFile,"title: Note\n\nserver");
			$tw.loadWikiTiddlers(wikiPath);
			expect($tw.wiki.getTiddlerText("Shared")).toBe("included");
			expect($tw.wiki.getTiddlerText("Note")).toBe("server");
			expect($tw.boot.files.Note.filepath).toBe(localFile);
			expect($tw.boot.wikiTiddlersPath).toBe(savePath);

			$tw.loadWikiTiddlers(wikiPath,{wikiInfo:{config:config}});
			expect($tw.wiki.getTiddlerText("Note")).toBe("parent");
			$tw.loadWikiTiddlers(wikiPath,{filesInfo:{tiddlers:[{file:"note.tid",isTiddlerFile:true,fields:{title:"Selected"}}]}});
			expect($tw.wiki.getTiddlerText("Selected")).toBe("parent");
		});

		it("merges included builds without changing a reusable wikiInfo object",function() {
			const parent = path.join(wikiPath,"parent"),
				config = Object.freeze({includeWikis:["parent"],build:{local:["--version"]}});
			fs.mkdirSync(parent);
			fs.writeFileSync(path.join(parent,"tiddlywiki.info"),JSON.stringify({build:{shared:["--help"]}}));
			for(let i=0; i<2; i++) {
				const loaded = $tw.loadWikiTiddlers(wikiPath,{wikiInfo:config});
				expect(loaded.build.shared).toEqual(["--help"]);
				expect(loaded.build.local).toEqual(["--version"]);
				expect(config.build.shared).toBeUndefined();
			}
		});

		it("loads a flat wiki using in-memory wikiInfo and filesInfo",function() {
			const title = "InjectedFlatWikiNote",
				filepath = path.join(wikiPath,title + ".md");
			fs.writeFileSync(filepath,"# In-memory configuration\n","utf8");
			const wikiInfo = $tw.loadWikiTiddlers(wikiPath,{
				wikiInfo: {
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
		});
	});
}
