/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/quoteblock.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "quoteblock";

function isQuoteCite(node) {
	return !!(node && (node.isQuoteCite || (node.tag === "cite" && !node.rule)));
}

function isQuote(node) {
	return !!(node && (node.rule === "quoteblock" || (node.type === "element" && node.tag === "blockquote")));
}

function serializeFromTree(tree,serialize) {
	// The first class in the class attribute is always the synthesized tc-quote; converted Markdown has no attributes
	var marker = tree.marker || "<<<",
		classes = tree.userClasses || (tree.attributes && tree.attributes.class ? tree.attributes.class.value.split(" ").slice(1) : []),
		classText = classes.map(function(c) { return "." + c; }).join(""),
		children = (tree.children || []).map(function(child) {
			// A nested quote needs a longer marker, or its "<<<" would close this one; copy it to leave the caller's tree alone
			return isQuote(child) && !child.marker ? $tw.utils.extend({},child,{marker: marker + "<"}) : child;
		}),
		openingCite = "",
		closingCite = "";
	if(isQuoteCite(children[0])) {
		openingCite = " " + serialize(children.shift().children);
	}
	if(children.length && isQuoteCite(children[children.length - 1])) {
		closingCite = " " + serialize(children.pop().children);
	}
	// Serialize the body as one array so the walker separates the blocks
	var body = serialize(children);
	// A blank line after a nested quote keeps its closing marker apart from this one, as the Markdown converter writes it
	if(isQuote(children[children.length - 1]) && body.slice(-1) !== "\n") {
		body += "\n";
	}
	return marker + classText + openingCite + "\n" + body + "\n" + marker + closingCite;
}

exports.serialize = function(tree,serialize,options) {
	options = options || {};
	// Marker depth (<<< vs <<<<) and the class list only exist in the source
	var result = $tw.utils.serializeStitched(tree,serialize,{
		source: options.source,
		isBoundary: function(text) {
			return /^\s*$/.test(text) || text.indexOf("<<<") !== -1;
		}
	});
	if(result === null) {
		result = serializeFromTree(tree,serialize);
	}
	return result;
};
