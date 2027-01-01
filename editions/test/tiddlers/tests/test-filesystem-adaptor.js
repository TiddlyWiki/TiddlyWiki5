/*\
title: test-filesystem-adaptor.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests how the filesystem adaptor handles files that it can't write

To see it by hand on macOS or Linux, start a wiki made with the server edition, make its tiddlers folder read-only with chmod 555, and create a new tiddler in the browser. The server has to keep running

\*/

"use strict";

if($tw.node) {

	describe("Filesystem adaptor", function() {

		var path = require("path"),
			adaptorTitle = "$:/plugins/tiddlywiki/filesystem/filesystemadaptor.js",
			wikiTiddlersPath = path.resolve("/test-filesystem-adaptor/tiddlers"),
			AdaptorClass, originalSyncer, adaptor, attempts;

		// The test edition doesn't include the filesystem plugin, because it would save the test wiki
		beforeAll(function() {
			var filepath = path.resolve($tw.boot.corePath,"../plugins/tiddlywiki/filesystem/filesystemadaptor.js");
			$tw.wiki.addTiddler({title: adaptorTitle, type: "application/javascript", "module-type": "library"});
			$tw.modules.titles[adaptorTitle] = {
				moduleType: "library",
				definition: require("fs").readFileSync(filepath,"utf8")
			};
			AdaptorClass = $tw.modules.execute(adaptorTitle).adaptorClass;
		});

		afterAll(function() {
			delete $tw.modules.titles[adaptorTitle];
			$tw.wiki.deleteTiddler(adaptorTitle);
		});

		beforeEach(function() {
			spyOn($tw.utils,"createDirectory");
			adaptor = new AdaptorClass({wiki: new $tw.Wiki(), boot: {wikiTiddlersPath: wikiTiddlersPath, files: {}}});
			originalSyncer = $tw.syncer;
			$tw.syncer = {logger: {log: function() {}}};
			attempts = [];
			spyOn($tw.utils,"saveTiddlerToFile").and.callFake(function(tiddler,fileInfo,callback) {
				attempts.push(fileInfo.filepath);
				callback(Object.assign(new Error("permission denied"),{code: "EACCES", syscall: "open"}));
			});
		});

		afterEach(function() {
			$tw.syncer = originalSyncer;
		});

		// The tiddler never had a file. The second attempt uses an encoded name in the main folder, as it does for existing files
		it("should report an error and try another file name if a new tiddler can't be written", function() {
			var tiddler = new $tw.Tiddler({title: "New"}),
				errors = [];
			function save() {
				adaptor.saveTiddler(tiddler,function(err) {
					errors.push(err && err.code);
				},{});
			}
			save();
			save();
			expect(errors).toEqual(["EACCES","EACCES"]);
			expect(attempts).toEqual([
				path.resolve(wikiTiddlersPath,"New.tid"),
				path.resolve(wikiTiddlersPath,$tw.utils.encodeURIComponentExtended(path.resolve(wikiTiddlersPath,"New.tid")))
			]);
		});
	});

}
