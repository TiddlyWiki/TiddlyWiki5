/*\
title: $:/plugins/tiddlywiki/prosemirror/features/drag-handle/transfer.js
type: application/javascript
module-type: library

Public drag formats describe WikiText, not the editor's internal document.
\*/

"use strict";

const BLOCK_TYPE = "application/vnd.tiddlywiki.block+json";
const WIKITEXT = "text/vnd.tiddlywiki";

function blockData(doc, pos, node, options) {
	const { serializeDocJSON } = require("$:/plugins/tiddlywiki/prosemirror/core/editor-shared.js");
	const widget = options.widget || {};
	const tiddler = widget.editTitle && options.wiki.getTiddler(widget.editTitle);
	const original = tiddler && tiddler.fields["draft.of"];
	const source = {
		title: original || widget.editTitle,
		field: widget.editField || "text",
		index: widget.editIndex || undefined,
		type: options.contentType || WIKITEXT,
		isDraft: !!original
	};
	const text = serializeDocJSON({ type: "doc", content: [node.toJSON()] }).replace(/(?:\r?\n)+$/, "");
	const data = { version: 1, source, content: { text, plainText: node.textContent || text } };
	// Positions in a ProseMirror tree are not WikiText offsets. Verify the
	// boundary against the current serialized draft, including repeated blocks.
	if(text && doc.resolve(pos).depth === 0) {
		const full = serializeDocJSON(doc.toJSON());
		const prefix = pos ? serializeDocJSON(doc.cut(0, pos).toJSON()) : "";
		const start = full.indexOf(text, prefix.length);
		if(start >= 0 && full.startsWith(prefix) && /^[\r\n]*$/.test(full.slice(prefix.length, start))) {
			data.locator = { start, end: start + text.length };
		}
	}
	return data;
}

exports.blockData = blockData;
exports.BLOCK_TYPE = BLOCK_TYPE;
exports.WIKITEXT = WIKITEXT;
