/*\
title: test-filesystem.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for the $:/core-server filesystem utilities: generateTiddlerFilepath,
generateTiddlerFileInfo and generateTiddlerExtension. These are node-only
(module-type utils-node), so they run under `npm test` and are absent in the
browser: reproduce them from the CLI, not the F12 console.

Reproduce a case by hand. Save as probe.js in the repo root, run `node probe.js`,
and swap in the input and expected value from any spec below:

	var path = require("path");
	var $tw = require("./boot/boot.js").TiddlyWiki();
	$tw.boot.argv = ["./editions/test"];
	$tw.boot.boot(function() {
		var dir = path.resolve("/tmp/tw5-probe");
		var r = $tw.utils.generateTiddlerFilepath("a>b",{extension: ".tid", directory: dir, fileInfo: {}});
		console.log(path.basename(r));    // expected: a_b.tid
		process.exit(0);
	});

Reproduce the real client/server save (the retain-original-tiddler-path case).
From the repo root run:

	node ./tiddlywiki.js ./editions/tw5.com-server --listen

then in the browser edit a tiddler whose file lives in a subfolder, for example
examples/ButtonWidget/Popup.tid, save, and confirm on disk that the file stays in
examples/ButtonWidget/ rather than being flattened to the tiddlers root.

\*/
"use strict";

if($tw.node) {

	var fs = require("fs");
	var path = require("path");

	describe("generateTiddlerFilepath", function() {

		var directory = path.resolve("/tmp/tw5-test-filesystem");

		// Real saves use overwrite:false, which runs the uniquifier and probes the
		// filesystem. Start every test from an empty directory so the computed
		// filenames are deterministic. Only the dedicated overwrite test below
		// passes overwrite:true.
		beforeEach(function() {
			fs.rmSync(directory,{recursive: true, force: true});
			fs.mkdirSync(directory,{recursive: true});
		});
		afterAll(function() {
			fs.rmSync(directory,{recursive: true, force: true});
		});

		// Characters illegal in a filename on at least one supported OS (Windows
		// forbids < > : " / \ | ? *). generateTiddlerFilepath replaces each with
		// "_" so a tiddler file committed on one OS still checks out on every
		// other: an unsanitised "a>b.tid" would break `git checkout` on Windows.
		// Only the filename is sanitised; the tiddler title keeps the character.
		var forbiddenChars = [
			["<","less-than"],
			[">","greater-than"],
			["~","tilde"],
			[":","colon"],
			["\"","double-quote"],
			["|","pipe"],
			["?","question-mark"],
			["*","asterisk"],
			["^","caret"],
			["\\","backslash"]
		];

		// Title channel: a title is plain text, so its slashes and backslashes are
		// not directory separators and every forbidden character is replaced.
		function filepathFromTitle(title) {
			return $tw.utils.generateTiddlerFilepath(title,{
				extension: ".tid",
				directory: directory,
				fileInfo: {}
			});
		}

		// OTP channel: originalpath ($:/config/OriginalTiddlerPaths) is a real
		// recorded relative location. Its separators are preserved; a forbidden
		// character inside a segment is still replaced. A distinct title proves the
		// filename derives from originalpath, not the title.
		function filepathFromOriginalpath(originalpath) {
			return $tw.utils.generateTiddlerFilepath("WrongIfUsed",{
				extension: ".tid",
				directory: directory,
				fileInfo: {originalpath: originalpath}
			});
		}

		// FileSystemPaths channel: a $:/config/FileSystemPaths filter builds the
		// path from the title, so a backslash leaking in from the title must be
		// sanitised. "[[...]]" echoes the literal.
		function filepathFromPathFilter(title,filter) {
			return $tw.utils.generateTiddlerFilepath(title,{
				extension: ".tid",
				directory: directory,
				wiki: $tw.wiki,
				pathFilters: [filter],
				fileInfo: {}
			});
		}

		forbiddenChars.forEach(function(entry) {
			var char = entry[0], name = entry[1];
			it("replaces " + name + " (" + char + ") in a title with underscore", function() {
				var result = filepathFromTitle("a" + char + "b");
				expect(path.dirname(result)).toBe(directory);
				expect(path.basename(result)).toBe("a_b.tid");
			});
		});

		it("replaces every forbidden char in a dense title", function() {
			// Prefix "x" so the result is not all underscores, which would trigger
			// the charcode-fallback branch in generateTiddlerFilepath.
			var title = "x" + forbiddenChars.map(function(e) { return e[0]; }).join("");
			var expected = "x" + forbiddenChars.map(function() { return "_"; }).join("");
			var result = filepathFromTitle(title);
			expect(path.dirname(result)).toBe(directory);
			expect(path.basename(result)).toBe(expected + ".tid");
		});

		it("does not overwrite a different tiddler that sanitises to the same filename", function() {
			// "a>b" and "a/b" are distinct titles that both sanitise to "a_b.tid".
			// With overwrite off (the real-save default) the second file gets a
			// uniquifier ("_1") rather than clobbering the first.
			fs.writeFileSync(path.resolve(directory,"a_b.tid"),"");
			var result = filepathFromTitle("a/b");
			expect(path.basename(result)).toBe("a_b_1.tid");
		});

		it("reuses the target filename when overwrite is set (the --save path)", function() {
			// overwrite:true (used by the --save command) writes a specific file
			// even if it already exists, so no uniquifier is added. This is the
			// only test allowed to pass overwrite:true.
			fs.writeFileSync(path.resolve(directory,"a_b.tid"),"");
			var result = $tw.utils.generateTiddlerFilepath("a/b",{
				extension: ".tid",
				directory: directory,
				fileInfo: {overwrite: true}
			});
			expect(path.basename(result)).toBe("a_b.tid");
		});

		it("sanitises a backslash from a FileSystemPaths filter without making a subdir (#9814)", function() {
			// A title such as "Pragma: \define" reaching the filename via a
			// FileSystemPaths filter must not act as a Windows path separator.
			var result = filepathFromPathFilter("Pragma: \\define","[[Pragma: \\define]]");
			expect(path.dirname(result)).toBe(directory);
			expect(path.basename(result)).toBe("Pragma_ _define.tid");
		});

		it("keeps the subdirectory of a retained originalpath (native separators)", function() {
			// Regression: on Windows path.relative yields backslash separators, so
			// originalpath is e.g. "examples\ButtonWidget\Popup.tid". They must be
			// preserved so the tiddler saves back to its folder rather than being
			// flattened to "examples_ButtonWidget_Popup.tid" at the tiddlers root.
			var original = ["examples","ButtonWidget","Popup"].join(path.sep) + ".tid";
			var result = filepathFromOriginalpath(original);
			expect(path.dirname(result)).toBe(path.resolve(directory,"examples","ButtonWidget"));
			expect(path.basename(result)).toBe("Popup.tid");
		});

		it("keeps the subdirectory of a retained originalpath (forward slashes)", function() {
			var result = filepathFromOriginalpath("examples/ButtonWidget/Popup.tid");
			expect(path.dirname(result)).toBe(path.resolve(directory,"examples","ButtonWidget"));
			expect(path.basename(result)).toBe("Popup.tid");
		});

		it("still sanitises a forbidden char inside an originalpath segment", function() {
			// ">" is a legal filename char on Linux and macOS but forbidden on
			// Windows. The sanitiser always targets the strictest OS, so a file
			// committed on Linux still checks out on Windows: an unsanitised
			// "a>b.tid" would break `git checkout` there and brick the clone.
			// The ">" is replaced while the "sub/" directory is kept.
			var result = filepathFromOriginalpath("sub/a>b.tid");
			expect(path.dirname(result)).toBe(path.resolve(directory,"sub"));
			expect(path.basename(result)).toBe("a_b.tid");
		});

		it("replaces trailing dots and spaces in a filename", function() {
			// Windows silently strips a trailing dot or space from a filename, so
			// they are replaced to keep the name stable across platforms, in a
			// title and inside an originalpath segment alike.
			expect(path.basename(filepathFromTitle("foo."))).toBe("foo_.tid");
			expect(path.basename(filepathFromTitle("foo "))).toBe("foo_.tid");
			expect(path.basename(filepathFromOriginalpath("sub/foo..tid"))).toBe("foo_.tid");
		});

		it("uses a tiddlywiki.files pinned path verbatim, skipping sanitisation", function() {
			// A pinFilepath (tiddlywiki.files) path is author-controlled and
			// trusted: separators are kept and the forbidden-char sanitiser is
			// skipped, so a tilde (which it would otherwise replace) survives.
			var result = $tw.utils.generateTiddlerFilepath("WrongIfUsed",{
				extension: ".tid",
				directory: directory,
				fileInfo: {pinFilepath: true, originalpath: "pinned/a~b.tid"}
			});
			expect(path.dirname(result)).toBe(path.resolve(directory,"pinned"));
			expect(path.basename(result)).toBe("a~b.tid");
		});

		it("falls back to originalpath when no FileSystemPaths filter matches", function() {
			// A filter that selects nothing for this tiddler leaves the recorded
			// originalpath in charge of the location.
			var result = $tw.utils.generateTiddlerFilepath("WrongIfUsed",{
				extension: ".tid",
				directory: directory,
				wiki: $tw.wiki,
				pathFilters: ["[tag[__no_such_tag__]]"],
				fileInfo: {originalpath: "examples/ButtonWidget/Popup.tid"}
			});
			expect(path.dirname(result)).toBe(path.resolve(directory,"examples","ButtonWidget"));
			expect(path.basename(result)).toBe("Popup.tid");
		});

		it("makes currentTiddler available to FileSystemPaths filters", function() {
			var result = filepathFromPathFilter("MyTitle","[<currentTiddler>addprefix[cur-]]");
			expect(path.basename(result)).toBe("cur-MyTitle.tid");
		});

		it("makes global macros available to FileSystemPaths filters", function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "$:/core/config/GlobalImportFilter", text: "[all[tiddlers]tag[$:/tags/Macro]]"},
				{title: "TestGlobals", tags: "$:/tags/Macro", text: "\\function test-path-prefix() [[globals-]]\n"}
			]);
			var result = $tw.utils.generateTiddlerFilepath("Foo",{
				extension: ".tid",
				directory: directory,
				wiki: wiki,
				pathFilters: ["[<test-path-prefix>addsuffix<currentTiddler>]"],
				fileInfo: {}
			});
			expect(path.basename(result)).toBe("globals-Foo.tid");
		});

		it("replaces leading spaces in a title with underscores", function() {
			expect(path.basename(filepathFromTitle("  foo"))).toBe("__foo.tid");
		});

		it("replaces leading dots so the file is not hidden on unix", function() {
			expect(path.basename(filepathFromTitle(".hidden"))).toBe("_hidden.tid");
			expect(path.basename(filepathFromTitle("..twodots"))).toBe("__twodots.tid");
		});

		it("replaces trailing dots or spaces in the extension", function() {
			var result = $tw.utils.generateTiddlerFilepath("foo",{
				extension: ".tid.",
				directory: directory,
				fileInfo: {}
			});
			expect(path.basename(result)).toBe("foo.tid_");
		});

		it("truncates an over-long extension to 32 characters", function() {
			var longExt = "." + new Array(50).join("x");
			var result = $tw.utils.generateTiddlerFilepath("foo",{
				extension: longExt,
				directory: directory,
				fileInfo: {}
			});
			expect(path.basename(result)).toBe("foo" + longExt.substr(0,32));
		});

		it("does not double the extension when the title already ends in it", function() {
			// "notes.tid" with extension ".tid" must yield "notes.tid", not
			// "notes.tid.tid".
			expect(path.basename(filepathFromTitle("notes.tid"))).toBe("notes.tid");
		});

		it("keeps its own filename when an existing tiddler is re-saved", function() {
			// The tiddler already owns "a_b.tid" (fileInfo.filepath). Re-saving
			// reuses it instead of appending a "_1" uniquifier, which would
			// otherwise orphan a copy on every save.
			var owned = path.resolve(directory,"a_b.tid");
			fs.writeFileSync(owned,"");
			var result = $tw.utils.generateTiddlerFilepath("a/b",{
				extension: ".tid",
				directory: directory,
				fileInfo: {filepath: owned}
			});
			expect(path.basename(result)).toBe("a_b.tid");
		});

		it("URI-encodes the filename after a write error", function() {
			// fileInfo.writeError forces the encoded fallback so a retry can write
			// a name the filesystem will accept.
			var result = $tw.utils.generateTiddlerFilepath("plain",{
				extension: ".tid",
				directory: directory,
				fileInfo: {writeError: true}
			});
			expect(path.dirname(result)).toBe(directory);
			expect(path.basename(result)).not.toBe("plain.tid");
			expect(path.basename(result)).toContain("plain.tid");
		});

		it("folds a path that escapes all allowed roots back into the directory", function() {
			// An originalpath resolving outside directory / wikiTiddlersPath is
			// encoded into a single filename inside directory rather than escaping.
			var result = $tw.utils.generateTiddlerFilepath("plain",{
				extension: ".tid",
				directory: directory,
				fileInfo: {originalpath: "../../../outside/evil.tid"}
			});
			expect(path.dirname(result)).toBe(directory);
		});

	});

	describe("generateTiddlerFileInfo", function() {

		var directory = path.resolve("/tmp/tw5-test-filesystem");

		function fileInfoFor(fields,existing) {
			return $tw.utils.generateTiddlerFileInfo(new $tw.Tiddler(fields),{
				directory: directory,
				wiki: $tw.wiki,
				fileInfo: existing || {}
			});
		}

		it("saves a wikitext tiddler as a single .tid file", function() {
			var fi = fileInfoFor({title: "Foo", text: "body", type: "text/vnd.tiddlywiki"});
			expect(fi.type).toBe("application/x-tiddler");
			expect(fi.hasMetaFile).toBe(false);
		});

		it("saves a non-wikitext tiddler as a body file plus a .meta file", function() {
			var fi = fileInfoFor({title: "Foo", text: "body", type: "text/plain"});
			expect(fi.type).toBe("text/plain");
			expect(fi.hasMetaFile).toBe(true);
		});

		it("saves a tiddler with an unsafe field value as JSON", function() {
			// A field value with leading whitespace cannot round-trip through a
			// .tid header, so the whole tiddler is written as JSON.
			var fi = fileInfoFor({title: "Foo", text: "body", type: "text/vnd.tiddlywiki", custom: " leading"});
			expect(fi.type).toBe("application/json");
			expect(fi.hasMetaFile).toBe(false);
		});

		it("keeps a tiddler with a _canonical_uri as a .tid file", function() {
			var fi = fileInfoFor({title: "Img", type: "image/png", _canonical_uri: "images/x.png"});
			expect(fi.type).toBe("application/x-tiddler");
		});

		it("propagates isEditableFile and originalpath from the existing fileInfo", function() {
			var fi = fileInfoFor({title: "Foo", text: "b", type: "text/vnd.tiddlywiki"},{isEditableFile: true, originalpath: "sub/Foo.tid"});
			expect(fi.isEditableFile).toBe(true);
			expect(fi.originalpath).toBe("sub/Foo.tid");
		});

	});

	describe("generateTiddlerExtension", function() {

		it("returns the extension from the first matching extFilter", function() {
			var ext = $tw.utils.generateTiddlerExtension("Foo",{
				extFilters: ["[[Foo]then[.md]]"],
				wiki: $tw.wiki
			});
			expect(ext).toBe(".md");
		});

		it("returns undefined when no extFilter matches", function() {
			var ext = $tw.utils.generateTiddlerExtension("Foo",{
				extFilters: ["[tag[__no_such_tag__]then[.md]]"],
				wiki: $tw.wiki
			});
			expect(ext).toBeUndefined();
		});

	});

	// Backwards-compatibility tests for $:/config/FileSystemExtensions
	describe("generateTiddlerExtension backwards compatibility", function() {

		var wiki;

		beforeEach(function() {
			wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "Tagged", tags: "special"},
				{title: "Plain"}
			]);
		});

		function extFor(title,extFilters,extra) {
			return $tw.utils.generateTiddlerExtension(title,$tw.utils.extend({
				extFilters: extFilters,
				wiki: wiki
			},extra));
		}

		it("uses the first filter that produces a result and ignores later ones", function() {
			expect(extFor("Plain",["[[.a]]","[[.b]]"])).toBe(".a");
		});

		it("skips filters that produce no result", function() {
			expect(extFor("Plain",["[tag[__no_such_tag__]]","[[.b]]"])).toBe(".b");
		});

		it("skips empty filter strings", function() {
			expect(extFor("Plain",["","","[[.c]]",""])).toBe(".c");
		});

		it("takes only the first item when a filter returns several", function() {
			expect(extFor("Plain",["[[.one]] [[.two]]"])).toBe(".one");
		});

		it("evaluates each filter with the tiddler title as its input", function() {
			var filters = ["[tag[special]then[.special]]","[[.other]]"];
			expect(extFor("Tagged",filters)).toBe(".special");
			expect(extFor("Plain",filters)).toBe(".other");
		});

		it("continues to the next filter when a filter's result is an empty string", function() {
			expect(extFor("Plain",["[[]]","[[.second]]"])).toBe(".second");
		});

		it("continues to the next filter when a filter's first result is an empty string", function() {
			expect(extFor("Plain",["[[]] [[.ignored]]","[[.second]]"])).toBe(".second");
		});

		it("returns an empty string when the only filter result is an empty string", function() {
			expect(extFor("Plain",["[[]]"])).toBe("");
		});

		it("keeps an empty string result when later filters produce no result", function() {
			expect(extFor("Plain",["[[]]","[tag[__no_such_tag__]]"])).toBe("");
		});

		it("returns undefined when there are no filters or they all produce nothing", function() {
			expect(extFor("Plain",[])).toBeUndefined();
			expect(extFor("Plain",["","[tag[__no_such_tag__]]"])).toBeUndefined();
		});

		it("returns undefined when no wiki or no extFilters are supplied", function() {
			expect(extFor("Plain",["[[.a]]"],{wiki: undefined})).toBeUndefined();
			expect(extFor("Plain",undefined)).toBeUndefined();
		});

	});

	// New behaviour: extension filters are evaluated as a cascade, so they see the title
	// being saved as currentTiddler and the global macros
	describe("generateTiddlerExtension evaluation context", function() {

		it("makes currentTiddler available to FileSystemExtensions filters", function() {
			var ext = $tw.utils.generateTiddlerExtension("MyTitle",{
				extFilters: ["[<currentTiddler>addprefix[.]]"],
				wiki: new $tw.Wiki()
			});
			expect(ext).toBe(".MyTitle");
		});

		it("makes global macros available to FileSystemExtensions filters", function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "$:/core/config/GlobalImportFilter", text: "[all[tiddlers]tag[$:/tags/Macro]]"},
				{title: "TestGlobals", tags: "$:/tags/Macro", text: "\\function test-ext() [[.globals]]\n"}
			]);
			var ext = $tw.utils.generateTiddlerExtension("Foo",{
				extFilters: ["[<test-ext>]"],
				wiki: wiki
			});
			expect(ext).toBe(".globals");
		});

	});

	// Backwards-compatibility tests for $:/config/FileSystemPaths
	//  These pin down the behaviour that existing wikis expect
	describe("generateTiddlerFilepath pathFilters backwards compatibility", function() {

		var directory = path.resolve("/tmp/tw5-test-filesystem-compat"),
			wiki;

		beforeEach(function() {
			fs.rmSync(directory,{recursive: true, force: true});
			fs.mkdirSync(directory,{recursive: true});
			wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "Tagged", tags: "special"},
				{title: "Categorised", category: "docs"},
				{title: "Plain"}
			]);
		});
		afterAll(function() {
			fs.rmSync(directory,{recursive: true, force: true});
		});

		function filepathFor(title,pathFilters,extra) {
			return $tw.utils.generateTiddlerFilepath(title,$tw.utils.extend({
				extension: ".tid",
				directory: directory,
				wiki: wiki,
				pathFilters: pathFilters,
				fileInfo: {}
			},extra));
		}

		it("uses the first filter that produces a result and ignores later ones", function() {
			var result = filepathFor("Plain",["[[first]]","[[second]]"]);
			expect(path.basename(result)).toBe("first.tid");
		});

		it("skips filters that produce no result", function() {
			var result = filepathFor("Plain",["[tag[__no_such_tag__]]","[[second]]"]);
			expect(path.basename(result)).toBe("second.tid");
		});

		it("continues to the next filter when a filter's result is an empty string", function() {
			var result = filepathFor("Plain",["[[]]","[[second]]"]);
			expect(path.basename(result)).toBe("second.tid");
		});

		it("continues to the next filter when a filter's first result is an empty string", function() {
			var result = filepathFor("Plain",["[[]] [[ignored]]","[[second]]"]);
			expect(path.basename(result)).toBe("second.tid");
		});

		it("falls back to the title when the only filter result is an empty string", function() {
			expect(path.basename(filepathFor("Plain",["[[]]"]))).toBe("Plain.tid");
		});

		it("skips empty filter strings, as produced by splitting FileSystemPaths on newlines", function() {
			var result = filepathFor("Plain",["","","[[third]]",""]);
			expect(path.basename(result)).toBe("third.tid");
		});

		it("takes only the first item when a filter returns several", function() {
			var result = filepathFor("Plain",["[[one]] [[two]]"]);
			expect(path.basename(result)).toBe("one.tid");
		});

		it("evaluates each filter with the tiddler title as its input (tag test)", function() {
			var filters = ["[tag[special]addprefix[special-]]","[[other]addsuffix[-plain]]"];
			expect(path.basename(filepathFor("Tagged",filters))).toBe("special-Tagged.tid");
			expect(path.basename(filepathFor("Plain",filters))).toBe("other-plain.tid");
		});

		it("evaluates each filter with the tiddler title as its input (field lookup)", function() {
			var filters = ["[get[category]addsuffix[/]addsuffix[x]]"];
			var result = filepathFor("Categorised",filters);
			expect(path.dirname(result)).toBe(path.resolve(directory,"docs"));
			expect(path.basename(result)).toBe("x.tid");
		});

		it("allows a filter to put the tiddler in a subdirectory", function() {
			var result = filepathFor("Tagged",["[tag[special]addprefix[folder/]]"]);
			expect(path.dirname(result)).toBe(path.resolve(directory,"folder"));
			expect(path.basename(result)).toBe("Tagged.tid");
		});

		it("falls back to the sanitised title when no filter matches", function() {
			var result = filepathFor("a/b",["[tag[__no_such_tag__]]"]);
			expect(path.dirname(result)).toBe(directory);
			expect(path.basename(result)).toBe("a_b.tid");
		});

		it("falls back to the title when pathFilters is an empty array", function() {
			expect(path.basename(filepathFor("Plain",[]))).toBe("Plain.tid");
		});

		it("ignores pathFilters when no wiki is supplied", function() {
			var result = filepathFor("Plain",["[[filtered]]"],{wiki: undefined});
			expect(path.basename(result)).toBe("Plain.tid");
		});

		it("sanitises forbidden characters in a filter result", function() {
			var result = filepathFor("Plain",["[[a:b?c]]"]);
			expect(path.basename(result)).toBe("a_b_c.tid");
		});

		it("applies the filename clash uniquifier to a filter result", function() {
			var first = filepathFor("Plain",["[[same]]"]);
			fs.writeFileSync(first,"");
			var second = filepathFor("Plain",["[[same]]"]);
			expect(path.basename(second)).toBe("same_1.tid");
		});

		it("lets a pinned tiddlywiki.files path win over the filters", function() {
			var result = filepathFor("Plain",["[[filtered]]"],{
				fileInfo: {originalpath: "pinned/orig.tid", pinFilepath: true}
			});
			expect(path.dirname(result)).toBe(path.resolve(directory,"pinned"));
			expect(path.basename(result)).toBe("orig.tid");
		});

		it("lets a filter win over a non-pinned originalpath", function() {
			var result = filepathFor("Plain",["[[filtered]]"],{
				fileInfo: {originalpath: "orig/orig.tid"}
			});
			expect(path.dirname(result)).toBe(directory);
			expect(path.basename(result)).toBe("filtered.tid");
		});

		it("is applied by generateTiddlerFileInfo when pathFilters is passed", function() {
			var fi = $tw.utils.generateTiddlerFileInfo(new $tw.Tiddler({title: "Tagged", tags: "special", text: "x"}),{
				directory: directory,
				wiki: wiki,
				pathFilters: ["[tag[special]addprefix[special-]]"],
				fileInfo: {}
			});
			expect(path.basename(fi.filepath)).toBe("special-Tagged.tid");
		});

	});

	describe("getGlobalsImportWidget caching", function() {

		it("caches the widget across unrelated tiddler changes and rebuilds synchronously on macro/config changes", function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "$:/core/config/GlobalImportFilter", text: "[all[tiddlers]tag[$:/tags/Macro]]"},
				{title: "Macro1", tags: "$:/tags/Macro", text: "\\function fn1() [[.v1]]\n"}
			]);
			var w1 = $tw.utils.getGlobalsImportWidget(wiki);
			expect($tw.utils.getGlobalsImportWidget(wiki)).toBe(w1);
			expect($tw.utils.generateTiddlerExtension("T",{extFilters: ["[<fn1>]"], wiki: wiki})).toBe(".v1");

			// Unrelated tiddler change should keep the exact same widget instance
			wiki.addTiddler({title: "Unrelated", text: "hello"});
			expect($tw.utils.getGlobalsImportWidget(wiki)).toBe(w1);

			// Modifying a macro tiddler rebuilds synchronously without waiting for async change events
			wiki.addTiddler({title: "Macro1", tags: "$:/tags/Macro", text: "\\function fn1() [[.v2]]\n"});
			var w2 = $tw.utils.getGlobalsImportWidget(wiki);
			expect(w2).not.toBe(w1);
			expect($tw.utils.generateTiddlerExtension("T",{extFilters: ["[<fn1>]"], wiki: wiki})).toBe(".v2");

			// Deleting a macro tiddler removes its globals synchronously
			wiki.deleteTiddler("Macro1");
			expect($tw.utils.generateTiddlerExtension("T",{extFilters: ["[<fn1>]"], wiki: wiki})).toBe("");
			expect($tw.utils.generateTiddlerExtension("T",{extFilters: ["[<fn1>]","[[.fallback]]"], wiki: wiki})).toBe(".fallback");

			// Changing $:/core/config/GlobalImportFilter changes what is imported
			wiki.addTiddler({title: "CustomMacro", tags: "$:/tags/Custom", text: "\\function fn2() [[.custom]]\n"});
			wiki.addTiddler({title: "$:/core/config/GlobalImportFilter", text: "[all[tiddlers]tag[$:/tags/Custom]]"});
			expect($tw.utils.generateTiddlerExtension("T",{extFilters: ["[<fn2>]"], wiki: wiki})).toBe(".custom");
		});

		it("picks up changes made before or after the tiddler event queue is cleared", function() {
			var wiki = new $tw.Wiki(),
				define = function(value) {
					wiki.addTiddler({title: "Macro1", tags: "$:/tags/Macro", text: "\\function fn1() [[" + value + "]]\n"});
				},
				ext = function() {
					return $tw.utils.generateTiddlerExtension("T",{extFilters: ["[<fn1>]"], wiki: wiki});
				};
			wiki.addTiddler({title: "$:/core/config/GlobalImportFilter", text: "[all[tiddlers]tag[$:/tags/Macro]]"});
			define(".v1");
			expect(ext()).toBe(".v1");
			// The new change count matches the one recorded before clearing
			wiki.clearTiddlerEventQueue();
			define(".v2");
			expect(ext()).toBe(".v2");
			// The change is followed by clearing, which leaves no change count to compare
			define(".v3");
			wiki.clearTiddlerEventQueue();
			expect(ext()).toBe(".v3");
		});

		it("makes all globals available when multiple macro tiddlers and definitions exist", function() {
			var wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "$:/core/config/GlobalImportFilter", text: "[all[tiddlers]tag[$:/tags/Macro]]"},
				{title: "MacroA", tags: "$:/tags/Macro", text: "\\function fn-a() [[a-]]\n\\function fn-b() [[b-]]\n"},
				{title: "MacroB", tags: "$:/tags/Macro", text: "\\function fn-c() [[c]]\n"}
			]);
			var ext = $tw.utils.generateTiddlerExtension("T",{
				extFilters: ["[<fn-a>addsuffix<fn-b>addsuffix<fn-c>]"],
				wiki: wiki
			});
			expect(ext).toBe("a-b-c");
		});

		it("supports custom options.widget and ..currentTiddler", function() {
			var wiki = new $tw.Wiki(),
				parent = $tw.rootWidget.makeFakeWidgetWithVariables({currentTiddler: "Outer"});
			expect($tw.utils.generateTiddlerExtension("Inner",{
				extFilters: ["[<..currentTiddler>addprefix[.]]"],
				wiki: wiki,
				widget: parent
			})).toBe(".Outer");
		});

		it("skips building the globals widget when filters are empty or whitespace-only", function() {
			var wiki = new $tw.Wiki(),
				spy = spyOn($tw.utils,"getGlobalsImportWidget").and.callThrough();
			$tw.utils.generateTiddlerExtension("Plain",{extFilters: [], wiki: wiki});
			$tw.utils.generateTiddlerExtension("Plain",{extFilters: ["","   "], wiki: wiki});
			$tw.utils.generateTiddlerFilepath("Plain",{directory: "/tmp", extFilters: [], pathFilters: ["","  "], wiki: wiki, fileInfo: {}});
			$tw.utils.generateTiddlerFileInfo(new $tw.Tiddler({title: "Plain"}),{directory: "/tmp", pathFilters: ["","  "], extFilters: ["  "], wiki: wiki, fileInfo: {}});
			expect(spy).not.toHaveBeenCalled();
		});

	});


}
