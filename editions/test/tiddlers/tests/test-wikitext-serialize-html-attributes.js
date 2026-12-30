/*\
title: test-wikitext-serialize-html-attributes.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

describe("WikiText HTML attribute serialization", function() {
	var serialize = $tw.utils.serializeWikitextParseTree;

	it("sorts map keys without adding names or an ordered list to the caller's tree", function() {
		var shared = Object.freeze({type: "string", value: "x"}),
			attributes = Object.freeze({title: shared, id: shared, hidden: Object.freeze({type: "string", value: "true"})}),
			node = Object.freeze({type: "element", rule: "html", tag: "span", attributes: attributes});
		expect(serialize([node])).toBe('<span hidden id="x" title="x"></span>');
	});

	it("preserves a digit-prefixed attribute name", function() {
		var node = {type: "element", rule: "html", tag: "span", attributes: {"1st": {type: "string", value: "first"}}};
		expect(serialize([node])).toBe('<span 1st="first"></span>');
	});

	it("keeps a literal attribute containing every quote delimiter in a single element", function() {
		var value = "Bob's [[link]] says \"你好\"",
			node = {type: "element", rule: "html", tag: "span", attributes: {title: {type: "string", value: value}}},
			source = serialize([node]),
			tree = $tw.wiki.parseText("text/vnd.tiddlywiki",source,{parseAsInline: true}).tree;
		expect(tree.length).toBe(1);
		expect(tree[0].tag).toBe("span");
		var attribute = tree[0].attributes.title;
		expect(attribute.type).toBe("filtered");
		expect($tw.wiki.filterTiddlers(attribute.filter)).toEqual([value]);
	});

	it("prefers the ordered list, even when empty", function() {
		var node = {type: "element", rule: "html", tag: "input",
			attributes: {hidden: {type: "string", value: "true"}},
			orderedAttributes: [{name: "title", type: "string", value: "T"}, {name: "id", type: "string", value: "I"}]};
		expect(serialize([node])).toBe('<input title="T" id="I">');
		node.orderedAttributes = [];
		expect(serialize([node])).toBe("<input>");
	});

	it("checks map attributes before reusing an opening tag", function() {
		var html = require("$:/plugins/tiddlywiki/wikitext-serialize/rules/html.js"),
			source = '<input id="old">',
			node = {tag: "input", openTagStart: 0, openTagEnd: source.length, attributes: {id: {type: "string", value: "new"}}};
		expect(html.serialize(node,serialize,{source: source})).toBe('<input id="new">');
	});

	it("accepts a node without either attribute collection", function() {
		expect(serialize([{type: "element", rule: "html", tag: "br"}])).toBe("<br>");
	});
});
