/*\
title: test-server-put-tiddler.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the answer of the PUT route for tiddlers. See issue #4742

To see it by hand, follow the steps of issue #10254. The server has to answer 500 for A and 204 for B

\*/

"use strict";

if($tw.node) {

	describe("PUT tiddler route", function() {

		var route = require("$:/core/modules/server/routes/put-tiddler.js"),
			wiki, originalSyncer;

		beforeEach(function() {
			wiki = new $tw.Wiki();
			originalSyncer = $tw.syncer;
		});

		afterEach(function() {
			$tw.syncer = originalSyncer;
		});

		function put(title) {
			var answer = {};
			route.handler({},{
				writeHead: function(status,reason,headers) {
					answer.status = status;
					answer.headers = headers;
				},
				end: function(text) {
					answer.text = text;
				}
			},{params: [encodeURIComponent(title)], data: JSON.stringify({title: title, text: "new"}), wiki: wiki});
			return answer;
		}

		// The save is still running after the PUT, then it succeeds
		it("should answer 204 after the tiddler was saved", function() {
			var finishSave;
			$tw.syncer = {wiki: wiki, waitForSave: function(title,callback) { finishSave = callback; }};
			var answer = put("A");
			expect(answer.status).toBeUndefined();
			finishSave(null);
			expect(answer.status).toBe(204);
			expect(answer.headers.Etag).toBe("\"default/A/1:\"");
		});

		// The path of the file must not get to the browser
		it("should answer 500 with the error code, but without the path, if the save fails", function() {
			$tw.syncer = {wiki: wiki, waitForSave: function(title,callback) {
				callback(Object.assign(new Error("EACCES: permission denied, open '/secret/A.tid'"),{code: "EACCES"}));
			}};
			var answer = put("A");
			expect(answer.status).toBe(500);
			expect(answer.text).toContain("EACCES");
			expect(answer.text).not.toContain("secret");
		});

		// For example a server without the filesystem plugin
		it("should answer 204 at once without a syncer", function() {
			$tw.syncer = undefined;
			expect(put("A").status).toBe(204);
		});
	});

}
