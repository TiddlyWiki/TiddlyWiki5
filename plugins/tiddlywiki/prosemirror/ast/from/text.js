/*\
title: $:/plugins/tiddlywiki/prosemirror/ast/from/text.js
type: application/javascript
module-type: library
\*/

"use strict";

const factory = $tw.utils.wikitextParseTree;
const wikiWords = require("$:/plugins/tiddlywiki/prosemirror/core/wikiwords.js").wikiWords;

// ProseMirror mark type to the factory's emphasis kind
const markKinds = {
	strong: "bold",
	em: "italic",
	code: "code",
	underline: "underscore",
	strike: "strikethrough",
	superscript: "superscript",
	subscript: "subscript"
};

const markPriority = ["code", "strong", "bold", "em", "italic", "underline", "strike", "strikethrough", "superscript", "subscript", "link"];

// A mark can survive splitting a word or replacing its letters with ordinary
// text. Only give the parser's prefix rule to words that still support it.
function suppressedText(text) {
	const nodes = [];
	let offset = 0;
	for(const word of wikiWords(text)) {
		if(word.from > offset) nodes.push(factory.text(text.slice(offset,word.from)));
		nodes.push({ type: "text", rule: "wikilinkprefix", text: word.text });
		offset = word.to;
	}
	if(offset < text.length) nodes.push(factory.text(text.slice(offset)));
	return nodes;
}

module.exports = function text(builders, node) {
	if(!node.text) {
		return factory.text("");
	}
	if(node.marks && node.marks.length > 0) {
		const sortedMarks = node.marks.slice().sort((a, b) => {
			const indexA = markPriority.indexOf(a.type);
			const indexB = markPriority.indexOf(b.type);
			if(indexA === -1) return 1;
			if(indexB === -1) return -1;
			return indexA - indexB;
		});
		const suppress = node.marks.some((mark) => mark.type === "suppress_wikilink") &&
			!node.marks.some((mark) => mark.type === "code");
		let children = suppress ? suppressedText(node.text) : [factory.text(node.text)];
		for(const mark of sortedMarks) {
			if(mark.type === "link") {
				// Bare WikiWords derive their target from their current spelling.
				if(mark.attrs && mark.attrs.twAuto) continue;
				const href = mark.attrs && mark.attrs.href || "";
				children = [/^(?:https?|ftp|mailto):/i.test(href) ?
					factory.externalLink(href,children) : factory.link(href,children)];
			} else if(markKinds[mark.type]) {
				children = [factory.emphasis(markKinds[mark.type],children)];
			}
		}
		return children;
	}
	return factory.text(node.text);
};
