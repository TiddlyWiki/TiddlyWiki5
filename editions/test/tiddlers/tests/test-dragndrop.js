/*\
title: test-dragndrop.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the data that is exchanged when tiddlers are dragged between browsers and other applications

\*/

"use strict";

describe("Drag and drop data transfer", function() {

	var TIDDLERS = [
		{title: "Zoë & <b>\"x\"</b> 'q' (p) 100%", text: "Quotes \" ' and <a href=\"#\">markup</a> &amp;\n\u2028 漢字 🎉", custom: "ü"},
		{title: "Second", text: "two"}
	];

	var originalBrowser = $tw.browser;

	beforeEach(function() {
		// The drag and drop utilities expect the browser flags, which don't exist under Node.js
		$tw.browser = $tw.browser || {};
	});

	afterEach(function() {
		$tw.browser = originalBrowser;
	});

	// Returns the data published when the given tiddlers are dragged, by type
	function drag(titles) {
		var wiki = new $tw.Wiki(),
			document = Object.create($tw.fakeDocument),
			handlers = {},
			data = {},
			domNode = {tagName: "A", addEventListener: function(name,handler) {handlers[name] = handler;}};
		wiki.addTiddlers(TIDDLERS);
		document.body = document.createElement("body");
		$tw.utils.makeDraggable({
			domNode: domNode,
			dragImageType: "pill",
			dragFilterFn: function() {return $tw.utils.stringifyList(titles);},
			widget: {wiki: wiki, document: document}
		});
		handlers.dragstart({
			target: domNode,
			dataTransfer: {setData: function(type,value) {data[type] = value;}},
			stopPropagation: function() {}
		});
		$tw.dragInProgress = null;
		return data;
	}

	// Returns the tiddlers imported from a drop with the given data
	function drop(data) {
		var result;
		$tw.utils.importDataTransfer({
			types: Object.keys(data),
			getData: function(type) {return data[type] || "";}
		},"Untitled",function(tiddlerFieldsArray) {
			result = tiddlerFieldsArray;
		});
		return result;
	}

	function link(uri,attributes) {
		return "<a " + (attributes || "") + "href=\"" + uri + "\">link</a>";
	}

	function encode(tiddlers) {
		return "data:text/vnd.tiddler," + encodeURIComponent(JSON.stringify(tiddlers));
	}

	// Simulates a browser reading UTF-16LE as UTF-8, where bytes that aren't valid become U+FFFD
	function misread(html) {
		return html.split("").map(function(c) {
			var code = c.charCodeAt(0);
			return [code & 0xff,code >> 8].map(function(byte) {
				return byte < 0x80 ? String.fromCharCode(byte) : "\uFFFD";
			}).join("");
		}).join("");
	}

	it("preserves all the fields with each of the types that carry tiddlers",function() {
		[[TIDDLERS[0]],TIDDLERS].forEach(function(tiddlers) {
			var data = drag(tiddlers.map(function(fields) {return fields.title;}));
			["text/vnd.tiddler","URL","text/x-moz-url","text/html"].forEach(function(type) {
				expect(drop({[type]: data[type], "text/plain": data["text/plain"]})).withContext(type).toEqual(tiddlers);
			});
		});
	});

	it("publishes a link with the title as text for other applications",function() {
		expect(drag([TIDDLERS[0].title])["text/html"]).toMatch(/^<a href="data:text\/vnd\.tiddler,[^"<>&]+">[^"<>]*Zoë &amp; &lt;b&gt;&quot;x&quot;&lt;\/b&gt; 'q' \(p\) 100%[^"<>]*<\/a>$/);
	});

	it("finds the link in HTML that has been rewritten by a browser",function() {
		var fields = {title: "Test", text: "a \"b\" & c"};
		// Firefox adds a meta element, and WebKit adds attributes
		expect(drop({"text/html": "<meta http-equiv=\"content-type\" content=\"text/html; charset=utf-8\">" + link(encode(fields))})).toEqual([fields]);
		expect(drop({"text/html": link(encode(fields),"style=\"color: red;\" ")})).toEqual([fields]);
		// Links that were written by hand might not be URI encoded, in which case they'll be HTML encoded
		expect(drop({"text/html": link("data:text/vnd.tiddler," + $tw.utils.htmlEncode(JSON.stringify(fields)))})).toEqual([fields]);
	});

	it("decodes HTML that has been misread by a browser",function() {
		var html = drag([TIDDLERS[0].title])["text/html"];
		expect(drop({"text/html": misread(html)})).toEqual([TIDDLERS[0]]);
		expect(drop({"text/html": misread("\uFEFF" + html)})).toEqual([TIDDLERS[0]]);
		expect(drop({"text/html": misread("\uFEFF<b>Bold</b>")})).toEqual([{title: "Untitled", text: "<b>Bold</b>"}]);
	});

	it("imports the plain text if characters were lost when the HTML was misread",function() {
		["","\uFEFF"].forEach(function(byteOrderMark) {
			var damaged = misread(byteOrderMark + "<b>Grüße</b>"),
				intact = misread(byteOrderMark + "<b>Bold</b> 漢");
			expect(drop({"text/html": damaged, "text/plain": "Grüße"})).toEqual([{title: "Untitled", text: "Grüße"}]);
			expect(drop({"text/html": intact, "text/plain": "Bold 漢"})).toEqual([{title: "Untitled", text: "<b>Bold</b> 漢"}]);
			// There might not be any plain text
			expect(drop({"text/html": damaged})).toEqual([{title: "Untitled", text: "<b>Gr\uFFFD\uFFFDe</b>"}]);
		});
		// HTML that was read correctly is always used
		expect(drop({"text/html": "<b>Grüße \uFFFD</b>", "text/plain": "Grüße"})).toEqual([{title: "Untitled", text: "<b>Grüße \uFFFD</b>"}]);
	});

	it("imports other HTML as text",function() {
		[
			"<b>Bold</b>",
			"",
			// Mentions of a tiddler data URI that aren't links
			"<p>" + encode({title: "Wrong"}) + "</p>",
			"<p>&lt;a href=\"" + encode({title: "Wrong"}) + "\"&gt;</p>",
			"<a data-href=\"" + encode({title: "Wrong"}) + "\">link</a>",
			// Links without valid tiddlers
			link("data:text/vnd.tiddler,%7B%22title"),
			link("data:text/vnd.tiddler,%"),
			link("data:text/vnd.tiddler,42"),
			link("https://tiddlywiki.com/")
		].forEach(function(html) {
			expect(drop({"text/html": html, "text/plain": "plain"})).toEqual([{title: "Untitled", text: html || "plain"}]);
		});
	});

	it("imports URLs as text unless they contain valid tiddlers",function() {
		["URL","text/x-moz-url","text/uri-list"].forEach(function(type) {
			["https://tiddlywiki.com/#A%20B","data:text/vnd.tiddler,%7B%22title"].forEach(function(url) {
				expect(drop({[type]: url})).withContext(type).toEqual([{title: "Untitled", text: url}]);
			});
			// The title on the second line isn't URI encoded
			expect(drop({[type]: encode(TIDDLERS) + "\n100% title"})).withContext(type).toEqual(TIDDLERS);
			expect(drop({[type]: encode({text: "No title"})})).withContext(type).toEqual([{title: "Untitled", text: "No title"}]);
		});
	});

});
