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

		var server;

		afterEach(function() {
			if(server) {
				server.closeAllConnections();
				server.close();
				server = null;
			}
		});

		function fetchFromServer(handler,callback) {
			var wiki = new $tw.Wiki(),
				hits = 0,
				FetchCommand = $tw.modules.execute("$:/core/modules/commands/fetch.js").Command,
				command = new FetchCommand([],{wiki: wiki, log: function() {}, write: function() {}});
			server = require("http").createServer(function(request,response) {
				handler(request,response,++hits);
			});
			server.listen(0,"127.0.0.1",function() {
				var host = "http://127.0.0.1:" + server.address().port;
				command.fetchFile(host + "/start",{importFilter: "[all[]]"},function(err) {
					callback(err,{wiki: wiki, hits: hits, host: host});
				});
			});
		}

		it("gives up on a redirect loop after 10 redirects",function(done) {
			fetchFromServer(function(request,response,hits) {
				// The 404 stops an unbounded client from looping forever
				response.writeHead(hits > 30 ? 404 : 302,{Location: "http://" + request.headers.host + "/start"});
				response.end();
			},function(err,result) {
				expect(err).toMatch(/too many redirects/);
				expect(result.hits).toBe(11);
				done();
			});
		});

		it("follows a relative redirect",function(done) {
			fetchFromServer(function(request,response) {
				if(request.url === "/start") {
					response.writeHead(302,{Location: "/target"});
					response.end();
				} else {
					response.writeHead(200,{"Content-Type": "application/json"});
					response.end(JSON.stringify([{title: "Alpha"}]));
				}
			},function(err,result) {
				expect(err).toBe(null);
				expect(result.wiki.tiddlerExists("Alpha")).toBe(true);
				done();
			});
		});

		it("reports a redirect without a Location header",function(done) {
			fetchFromServer(function(request,response) {
				response.writeHead(302);
				response.end();
			},function(err,result) {
				expect(err).toBe("Error 302 retrieving " + result.host + "/start");
				done();
			});
		});

	});
}
