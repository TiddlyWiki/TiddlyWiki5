/*\
title: test-wikitext-serialize.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the wikitext inverse-rendering from Wiki AST.

\*/

describe("WikiAST serialization unit tests", function () {
	["", " ^id"].forEach(function(suffix) {
		it("round-trips quoted paragraphs and nested quotes with suffix " + JSON.stringify(suffix), function() {
			const source = ["<<<", "First" + suffix, "", "Second", "", "<<<<" + (suffix ? " ^nested" : ""),
				"Inner" + (suffix ? " ^inner" : ""), "<<<<", "", "<<<"].join("\n");
			const tree = $tw.wiki.parseText("text/vnd.tiddlywiki",source).tree;
			expect($tw.utils.serializeWikitextParseTree(tree)).toBe(source + "\n\n");
		});
		it("preserves literal typed block types with suffix " + JSON.stringify(suffix), function() {
			const source = "$$$text/x--foo > text/x--bar" + suffix + "\nBody\n$$$";
			const tree = $tw.wiki.parseText("text/vnd.tiddlywiki",source.replace(/\n/g,"\r\n")).tree;
			const block = suffix ? tree[0].children[0] : tree[0];
			expect(block.parseType).toBe("text/x--foo");
			expect(block.renderType).toBe("text/x--bar");
			expect(block.text).toBe("Body");
			expect($tw.utils.serializeWikitextParseTree(tree)).toBe(source + "\n\n");
		});
	});
	var cases = $tw.wiki.filterTiddlers("[all[shadows+tiddlers]tag[$:/tags/wikitext-serialize-test-spec]]");
	$tw.utils.each(cases, function (title) {
		it("should serialize correctly for " + title, function () {
			var serialized = $tw.utils.serializeWikitextParseTree($tw.wiki.parseTiddler(title).tree).trimEnd();
			expect(serialized).toBe($tw.wiki.getTiddlerText(title).trimEnd());
		});
	});
});
