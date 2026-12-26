/*\
title: test-fetch-command.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the import step of the --fetch command, which is node-only.

Reproduce from the CLI in two terminals:

	Terminal 1:
		node ./tiddlywiki.js editions/tw5.com-server --listen port=8098
	Terminal 2:
		node ./tiddlywiki.js editions/empty --verbose --fetch file http://127.0.0.1:8098/recipes/default/tiddlers.json "[[HelloThere]] [[Community]]" "[prefix[Hello]]"

Expected: "Imported 1 tiddlers"; Community is skipped because the transform filter drops it.

\*/

"use strict";

if($tw.node) {
	describe("fetch command", function() {

		// https://github.com/TiddlyWiki/TiddlyWiki5/issues/10183
		it("skips titles that the transform filter drops", function() {
			var wiki = new $tw.Wiki(),
				log = jasmine.createSpy("log"),
				FetchCommand = $tw.modules.execute("$:/core/modules/commands/fetch.js").Command,
				command = new FetchCommand([],{wiki: wiki, log: log}),
				body = require("buffer").Buffer.from(JSON.stringify([{title: "Alpha"},{title: "Beta"}]),"utf8");
			command.processBody(body,"application/json",{transformFilter: "[prefix[Alpha]addprefix[imported/]]"},"http://127.0.0.1/");
			expect(wiki.tiddlerExists("imported/Alpha")).toBe(true);
			expect(wiki.tiddlerExists("Beta")).toBe(false);
			expect(log).toHaveBeenCalledWith("Imported 1 tiddlers");
		});

	});
}
