/*\
title: $:/plugins/tiddlywiki/prosemirror/core/wikiwords.js
type: application/javascript
module-type: library

WikiWord boundaries are defined by the core WikiText parser.

\*/

"use strict";

const primitives = $tw.config.textPrimitives;
const blocked = new RegExp(primitives.blockPrefixLetters);
const { Plugin } = require("prosemirror-state");

function automaticLinksEnabled(wiki) {
	return (wiki || $tw.wiki).getTiddlerText("$:/config/WikiParserRules/Inline/wikilink","enable") === "enable";
}

function wikiWords(text) {
	const pattern = new RegExp(primitives.wikiLink,"g");
	const words = [];
	let match;
	while((match = pattern.exec(text))) {
		if(!match.index || !blocked.test(text[match.index - 1])) {
			words.push({ from: match.index, to: pattern.lastIndex, text: match[0] });
		}
	}
	return words;
}

function toggleSuppression(state, dispatch) {
	const { from, to, empty } = state.selection;
	const { link, code, suppress_wikilink: suppression } = state.schema.marks;
	const ranges = [];
	// Include both sides of a collapsed cursor at a mark boundary.
	state.doc.nodesBetween(Math.max(0,from - 1),Math.min(state.doc.content.size,to + 1),(node, pos, parent) => {
		if(!node.isText || !parent.type.allowsMarkType(suppression) || code.isInSet(node.marks)) return;
		const existing = link.isInSet(node.marks);
		if(existing && !existing.attrs.twAuto) return;
		for(const word of wikiWords(node.text)) {
			const start = pos + word.from, end = pos + word.to;
			if(empty ? from >= start && from <= end : from < end && to > start) {
				ranges.push({ start, end, text: word.text, suppressed: suppression.isInSet(node.marks) });
			}
		}
	});
	if(!ranges.length) return false;
	if(dispatch) {
		const tr = state.tr;
		const restore = ranges.every((range) => range.suppressed);
		for(const { start, end, text } of ranges) {
			tr.removeMark(start,end,restore ? suppression : link);
			tr.addMark(start,end,restore ? link.create({ href: text, twAuto: true }) : suppression.create());
		}
		dispatch(tr);
	}
	return true;
}

// Renaming an automatic link also changes its destination. Keep the DOM,
// tooltip and Ctrl+click target in step with the WikiText saved by the editor.
function refreshAutoLinks(transactions, oldState, state) {
	if(!transactions.some((tr) => tr.docChanged)) return null;
	const before = oldState.doc.content, after = state.doc.content;
	const start = before.findDiffStart(after);
	if(start == null) return null;
	const end = before.findDiffEnd(after).b;
	const link = state.schema.marks.link;
	const tr = state.tr;
	state.doc.nodesBetween(Math.max(0,start - 1),Math.min(after.size,Math.max(start,end) + 1),(node,pos) => {
		if(!node.isText) return;
		const mark = link.isInSet(node.marks);
		if(!mark || !mark.attrs.twAuto || mark.attrs.href === node.text) return;
		tr.removeMark(pos,pos + node.nodeSize,mark);
		for(const word of wikiWords(node.text)) {
			tr.addMark(pos + word.from,pos + word.to,link.create({ href: word.text, twAuto: true }));
		}
	});
	return tr.docChanged ? tr : null;
}

exports.wikiWords = wikiWords;
exports.automaticLinksEnabled = automaticLinksEnabled;
exports.toggleSuppression = toggleSuppression;
exports.createWikiWordPlugin = () => new Plugin({ appendTransaction: refreshAutoLinks });
