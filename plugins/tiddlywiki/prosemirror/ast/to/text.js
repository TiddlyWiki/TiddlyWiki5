/*\
title: $:/plugins/tiddlywiki/prosemirror/ast/to/text.js
type: application/javascript
module-type: library
\*/

"use strict";

module.exports = function text(context, node) {
	if(node.tag || typeof node.text !== "string") {
		return require("$:/plugins/tiddlywiki/prosemirror/ast/to/shared.js").buildOpaqueFromNode(node, context);
	}
	if(!node.text) {
		return [];
	}
	// wikilinkprefix starts after the "~". Keep it with the word so edits
	// to neighbouring text cannot turn the word back into a link.
	if(node.rule === "wikilinkprefix" && context.sourceText && node.start > 0) {
		const rawText = context.sourceText.slice(node.start - 1, node.end);
		if(rawText === $tw.config.textPrimitives.unWikiLink + node.text) {
			return { type: "opaque_inline", attrs: { rawText: rawText, firstLine: rawText } };
		}
	}
	return {
		type: "text",
		text: node.text
	};
};
