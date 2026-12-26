/*\
title: $:/plugins/tiddlywiki/prosemirror/blocks/source-utils.js
type: application/javascript
module-type: library
\*/

"use strict";

const serializeWithPreservedSource = require("$:/plugins/tiddlywiki/prosemirror/ast/source-preservation.js").serializeWithPreservedSource;
const serializeProseMirrorNodes = require("$:/plugins/tiddlywiki/prosemirror/ast/serialize-wikitext.js").serializeProseMirrorNodes;
// Temporary source views must be cancellable without reparsing the source
// or persisting editor-only state in the document.
const originalNodes = new WeakMap();

function getNodeWikiText(node) {
	return serializeWithPreservedSource({ type: "doc", content: [node.toJSON()] },serializeProseMirrorNodes);
}

function replaceNodeWithOpaqueSource(view, getPos, node) {
	if(!view || !view.state || !view.state.schema || !view.state.schema.nodes.opaque_block) {
		return false;
	}
	const pos = getPos && getPos();
	if(typeof pos !== "number") {
		return false;
	}
	const rawText = getNodeWikiText(node);
	const firstLine = rawText.split("\n")[0] || rawText;
	const opaqueNode = view.state.schema.nodes.opaque_block.create({
		rawText: rawText,
		firstLine: firstLine.trim(),
		parseTreeJson: null,
		autoEdit: true
	});
	originalNodes.set(opaqueNode,node);
	view.dispatch(view.state.tr.replaceWith(pos, pos + node.nodeSize, opaqueNode).setMeta("addToHistory",false));
	view.focus();
	return true;
}

exports.getNodeWikiText = getNodeWikiText;
exports.getOriginalNode = (node) => originalNodes.get(node);
exports.replaceNodeWithOpaqueSource = replaceNodeWithOpaqueSource;
