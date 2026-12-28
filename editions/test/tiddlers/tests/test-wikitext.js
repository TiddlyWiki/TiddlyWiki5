/*\
title: test-wikitext.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the wikitext rendering pipeline end-to-end. We also need tests that individually test parsers, rendertreenodes etc., but this gets us started.

\*/

"use strict";

describe("WikiText tests", function() {

	// Create a wiki
	var wiki = $tw.test.wiki();
	// Add a couple of tiddlers
	wiki.addTiddler({title: "TiddlerOne", text: "The quick brown fox"});
	wiki.addTiddler({title: "TiddlerTwo", text: "The rain in Spain\nfalls mainly on the plain"});
	wiki.addTiddler({title: "TiddlerThree", text: "The speed of sound\n\nThe light of speed"});
	wiki.addTiddler({title: "TiddlerFour", text: "\\define my-macro(adjective:'groovy')\nThis is my ''amazingly'' $adjective$ macro!\n\\end\n\n<$link to=<<my-macro>>>This is a link</$link>"});

	it("should render tiddlers with no special markup as-is", function() {
		expect(wiki.renderTiddler("text/plain","TiddlerOne")).toBe("The quick brown fox");
	});
	it("should preserve single new lines", function() {
		expect(wiki.renderTiddler("text/plain","TiddlerTwo")).toBe("The rain in Spain\nfalls mainly on the plain");
	});
	it("should use double new lines to create paragraphs", function() {
		// The paragraphs are lost in the conversion to plain text
		expect(wiki.renderTiddler("text/plain","TiddlerThree")).toBe("The speed of soundThe light of speed");
	});

	it("should render plain text tiddlers as a paragraph", function() {
		expect(wiki.renderTiddler("text/html","TiddlerOne")).toBe("<p>The quick brown fox</p>");
	});
	it("should preserve single new lines", function() {
		expect(wiki.renderTiddler("text/html","TiddlerTwo")).toBe("<p>The rain in Spain\nfalls mainly on the plain</p>");
	});
	it("should use double new lines to create paragraphs", function() {
		expect(wiki.renderTiddler("text/html","TiddlerThree")).toBe("<p>The speed of sound</p><p>The light of speed</p>");
	});
	it("should support attributes specified as macro invocations", function() {
		expect(wiki.renderTiddler("text/html","TiddlerFour")).toBe("<p><a class=\"tc-tiddlylink tc-tiddlylink-missing\" href=\"#This%20is%20my%20%27%27amazingly%27%27%20groovy%20macro%21\">This is a link</a></p>");
	});
	it("should treat a pretty link to a URL with surrounding spaces as an external link", function() {
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","[[my link| https://example.com]]")).toBe("<p><a class=\"tc-tiddlylink-external\" href=\"https://example.com\" rel=\"noopener noreferrer\" target=\"_blank\">my link</a></p>");
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","[[my link|https://example.com ]]")).toBe("<p><a class=\"tc-tiddlylink-external\" href=\"https://example.com\" rel=\"noopener noreferrer\" target=\"_blank\">my link</a></p>");
		// Spaces around a tiddler title are still part of the title
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","[[my link| TiddlerOne]]")).toBe("<p><a class=\"tc-tiddlylink tc-tiddlylink-missing\" href=\"#%20TiddlerOne\">my link</a></p>");
		// The href attribute keeps its source position, without the spaces
		var link = wiki.parseText("text/vnd.tiddlywiki","[[my link| https://example.com ]]").tree[0].children[0];
		expect(link.attributes.href).toEqual({type: "string", value: "https://example.com", start: 11, end: 30});
	});
	it("handles style wikitext notation", function() {
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","@@.myclass\n!header\n@@")).toBe("<h1 class=\"myclass\">header</h1>");
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","@@.myclass\n<div>\n\nContent</div>\n@@")).toBe("<div class=\"myclass\"><p>Content</p></div>");
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","@@.myclass\n---\n@@")).toBe("<hr class=\"myclass\">");
		// Test styles can be added too
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","@@color:red;\n<div>\n\nContent</div>\n@@")).toBe("<div style=\"color:red;\"><p>Content</p></div>");
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki","@@color:red;\n---\n@@")).toBe("<hr style=\"color:red;\">");
	});
	it("handles inline style wikitext notation", function() {
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@highlighted@@ text")).toBe('<p>some <span class="tc-inline-style">highlighted</span> text</p>');
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@color:green;.tc-inline-style 1 style and 1 class@@ text")).toBe('<p>some <span class=" tc-inline-style " style="color:green;">1 style and 1 class</span> text</p>');
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@background-color:red;red@@ text")).toBe('<p>some <span style="background-color:red;">red</span> text</p>');
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@.myClass class@@ text")).toBe('<p>some <span class=" myClass ">class</span> text</p>');
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@.myClass.secondClass 2 classes@@ text")).toBe('<p>some <span class=" myClass secondClass ">2 classes</span> text</p>');
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@background:red;.myClass style and class@@ text")).toBe('<p>some <span class=" myClass " style="background:red;">style and class</span> text</p>');
		expect(wiki.renderText("text/html","text/vnd-tiddlywiki",
			"some @@background:red;color:white;.myClass 2 style and 1 class@@ text")).toBe('<p>some <span class=" myClass " style="background:red;color:white;">2 style and 1 class</span> text</p>');
	});
	it("handles table cells with unclosed formatting or HTML", function() {
		function render(text) {
			return wiki.renderText("text/html","text/vnd.tiddlywiki",text);
		}
		// The formatting extends to the end of the text, which isn't parsed a second time after the table
		expect(render("\\procedure hello() Hello\n|''a|b|\n<div>\n\n<<hello>>\n\n</div>")).toBe('<table><tbody><tr class="evenRow"><td><strong>a|b|\n<div><p>Hello</p></div></strong></td></tr></tbody></table>');
		expect(render("|<span>a|b|\n\n//italic//")).toBe('<table><tbody><tr class="evenRow"><td><span>a|b|\n\n<em>italic</em></span></td></tr></tbody></table>');
		// The space in "x y" doesn't align the cell, because it isn't followed by a closing bar
		expect(render("|''a|b|\n\nx y")).toBe('<table><tbody><tr class="evenRow"><td><strong>a|b|\n\nx y</strong></td></tr></tbody></table>');
		// The formatting is closed in the next row, so both lines are one row, and the table continues after it
		expect(render("|''a|b|\n|c''|d|\n|e|f|\n\ntext")).toBe('<table><tbody><tr class="evenRow"><td><strong>a|b|\n|c</strong></td><td>d</td></tr><tr class="oddRow"><td>e</td><td>f</td></tr></tbody></table><p>text</p>');
		expect(render("|''a|b|\n|c''|d|")).toBe('<table><tbody><tr class="evenRow"><td><strong>a|b|\n|c</strong></td><td>d</td></tr></tbody></table>');
		expect(render("|''a|c\n|b''|c\n|d|e|")).toBe('<table><caption><strong>a|c\n|b</strong></caption><tbody><tr class="evenRow"><td>d</td><td>e</td></tr></tbody></table>');
	});
});

