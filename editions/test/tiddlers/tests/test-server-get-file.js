/*\
title: test-server-get-file.js
type: application/javascript
tags: [[$:/tags/test-spec]]

RUN THESE SPECS ON WINDOWS AND ON LINUX, never on only one. Several guards do
nothing observable on Windows, because the finished path lands outside the
folder there and the last check refuses it anyway.

On POSIX those same inputs land inside the folder, so only the guards refuse
them, and only a Linux run can tell whether a guard still works. Initially we
tested Windows only and a guard was broken on Linux once while every Windows
run passed.

Security tests for the GET /files/:filepath route. Two reported advisories share
one root cause: the route handed the decoded, user-controlled path straight to the
fs module, so both the containment check and the crash were decided by Node path
semantics the route never validated. The guard now lives in
$tw.utils.isInsideDirectory (core-server/filesystem.js) and the route calls it
before any fs call, so these specs exercise that function through the route.

GHSA-734v-6v4f-8p5j (denial of service). An encoded NUL byte survives
decodeURIComponentSafe and reaches fs.stat, which validates its path argument
synchronously and throws ERR_INVALID_ARG_VALUE. GET handlers are dispatched
without an exception boundary, so the throw escapes the request and terminates
the server process. Expected: a 404 and no throw.

GHSA-7xfh-jqjg-2pvv (arbitrary local file read on Windows). Several Windows path
forms resolve outside <wiki>/files, and for all of them path.relative returns an
absolute path rather than a ..-prefixed one, so the indexOf("..") === 0 check
passes and the file is streamed. \\?\C:\Windows\win.ini, C:\Windows\win.ini and
both slash spellings of \\localhost\C$\Windows\win.ini are absolute; the drive
relative C:Windows\win.ini is not, and reaches the same file through the working
directory of drive C:. Expected: rejected before any filesystem call.

The specs drive the real route handler with a fake request, response and state, so
that all but one of them run on every platform. The exception is the last spec,
which needs real Windows path handling.

To reproduce the advisories by hand instead, serve a wiki and talk to it:

	node ./tiddlywiki.js /tmp/files-test --init server
	node ./tiddlywiki.js /tmp/files-test --listen host=127.0.0.1 port=8098
	curl -i --path-as-is "http://127.0.0.1:8098/files/a%00b"
	curl -i "http://127.0.0.1:8098/files/%5C%5C%3F%5CC:%5CWindows%5Cwin.ini"

The first request kills the server, the second answers 200 with the content of
win.ini. Only the second is Windows specific.

\*/
"use strict";

if($tw.node) {

	var fs = require("fs");
	var path = require("path");
	var stream = require("stream");

	describe("GET /files/:filepath route", function() {

		var route = $tw.modules.execute("$:/core/modules/server/routes/get-file.js"),
			wikiPath = path.resolve("/tmp/tw5-test-server-get-file"),
			filesPath = path.resolve(wikiPath,"files");

		beforeEach(function() {
			fs.rmSync(wikiPath,{recursive: true, force: true});
			fs.mkdirSync(filesPath,{recursive: true});
			fs.writeFileSync(path.resolve(filesPath,"public.txt"),"PUBLIC");
			fs.writeFileSync(path.resolve(wikiPath,"secret.txt"),"SECRET");
			// A sibling whose name extends the files folder's own name. The file has to
			// exist or the escape test below would pass on ENOENT rather than on the guard
			fs.mkdirSync(path.resolve(wikiPath,"files-backup"),{recursive: true});
			fs.writeFileSync(path.resolve(wikiPath,"files-backup","secret.txt"),"BACKUP-SECRET");
		});
		afterAll(function() {
			fs.rmSync(wikiPath,{recursive: true, force: true});
		});

		// Supplies the parts of the server's request, response and state contract
		// that the handler actually touches: state.params[0], state.boot.wikiPath,
		// state.sendResponse, and a response that is a writable stream so that
		// stream.pipe(response) works.
		function fetchFile(suppliedFilename,callback) {
			var result = {status: null, headers: null, body: ""},
				response = new stream.Writable({
					write: function(chunk,encoding,done) {
						result.body += chunk.toString();
						done();
					}
				});
			response.headersSent = false;
			response.writeHead = function(statusCode,headers) {
				result.status = statusCode;
				result.headers = headers || {};
				response.headersSent = true;
				return response;
			};
			response.on("finish",function() {
				callback(result);
			});
			route.handler({method: "GET", url: "/files/x", headers: {}},response,{
				params: [encodeURIComponent(suppliedFilename)],
				boot: {wikiPath: wikiPath},
				sendResponse: function(statusCode,headers,data) {
					result.status = statusCode;
					result.headers = headers;
					result.body += data === undefined ? "" : String(data);
					response.end();
				},
				server: {}
			});
		}

		it("serves a file from the wiki files folder", function(done) {
			fetchFile("public.txt",function(result) {
				expect(result.status).toBe(200);
				expect(result.body).toBe("PUBLIC");
				done();
			});
		});

		it("rejects a parent directory traversal", function(done) {
			fetchFile("../secret.txt",function(result) {
				expect(result.status).toBe(404);
				expect(result.body).not.toContain("SECRET");
				done();
			});
		});

		// This is the only spec whose path reaches the last check in the guard. It has
		// no leading "..", it is not absolute and it has no drive prefix, so every
		// earlier guard lets it through. Only the final step can refuse it, where the
		// finished path is compared against the files folder itself.
		// Two mistakes therefore show up here and nowhere else. Removing that
		// comparison, and comparing without the trailing path separator, which would
		// let the neighbouring folder "files-backup" count as being inside "files".
		// Both were confirmed by breaking the guard on purpose: before this spec
		// existed, every other spec still passed.
		it("rejects a path that escapes to a sibling directory", function(done) {
			fetchFile("sub/../../files-backup/secret.txt",function(result) {
				expect(result.status).toBe(404);
				expect(result.body).not.toContain("BACKUP");
				done();
			});
		});

		// "..dotfile.txt" is an ordinary filename that resolves inside the folder, and
		// the advisory's recommended check would serve it. Refusing it is a deliberate
		// choice, so that this route serves a subset of what it served before rather
		// than trading one behaviour change for another. Pinned here so that a later
		// tidy-up of the ".." test does not quietly widen what the route serves
		it("refuses a file whose name begins with two dots", function(done) {
			fs.writeFileSync(path.resolve(filesPath,"..dotfile.txt"),"DOTFILE");
			fetchFile("..dotfile.txt",function(result) {
				expect(result.status).toBe(404);
				expect(result.body).not.toContain("DOTFILE");
				done();
			});
		});

		// GHSA-734v-6v4f-8p5j. Written as an escape so this source stays pure ASCII.
		it("rejects an embedded NUL byte instead of throwing", function(done) {
			fetchFile("a\u0000b",function(result) {
				expect(result.status).toBe(404);
				done();
			});
		});

		// GHSA-7xfh-jqjg-2pvv. Each form escapes <wiki>/files under Windows path rules
		// but is an ordinary filename elsewhere, so on a non-Windows host the resolved
		// path stays inside the folder and a bare 404 would pass for the wrong reason.
		// Asserting that no filesystem call happens is what makes these meaningful on
		// every platform, and it is the fix the advisory asks for: reject the path
		// before calling any filesystem API.
		// Two different guards refuse these five. The four absolute forms are caught by
		// the isAbsolute() tests. The drive relative C:Windows/win.ini is caught by the
		// separate drive prefix test, because path.win32.isAbsolute("C:Windows") is
		// false: it names the working directory of drive C:, which is not the drive the
		// wiki is on. It reached win.ini all the same.
		// That drive prefix test is refused on every platform on purpose. On POSIX the
		// same string is an ordinary relative filename that lands inside the folder, so
		// without the test a Linux server would serve it while a Windows one refused,
		// and this spec failed on Linux until the test was added.
		var windowsEscapeForms = {
			"an NT namespace path": "\\\\?\\C:\\Windows\\win.ini",
			"a UNC path": "\\\\localhost\\C$\\Windows\\win.ini",
			"a UNC path written with forward slashes": "//localhost/C$/Windows/win.ini",
			"a drive absolute path": "C:\\Windows\\win.ini",
			"a drive relative path": "C:Windows/win.ini"
		};
		$tw.utils.each(windowsEscapeForms,function(suppliedFilename,description) {
			it("rejects " + description + " without touching the filesystem", function(done) {
				var statPaths = [],
					realStat = fs.stat;
				fs.stat = function(filename) {
					statPaths.push(String(filename));
					return realStat.apply(fs,arguments);
				};
				try {
					fetchFile(suppliedFilename,function(result) {
						expect(result.status).toBe(404);
						done();
					});
				} finally{
					// The handler calls fs.stat synchronously, so the spy is done here
					fs.stat = realStat;
				}
				expect(statPaths).toEqual([]);
			});
		});

		// The advisory's own proof of concept, reaching a real file outside
		// <wiki>/files. Reproducible on Windows only.
		if(process.platform === "win32") {
			it("does not serve a file outside the wiki files folder via an NT namespace path", function(done) {
				fetchFile("\\\\?\\" + path.resolve(wikiPath,"secret.txt"),function(result) {
					expect(result.status).toBe(404);
					expect(result.body).not.toContain("SECRET");
					done();
				});
			});
		}

	});

}
