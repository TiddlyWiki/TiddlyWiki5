/*\
title: $:/core/modules/parsers/wikiparser/rules/checkbox.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for checkboxes. For example:

[ ] Unchecked
* [x] Checked
# [X] Checked (alternative)

The flag checkbox/linestart covers checkboxes at the start of a line or list item, checkbox/inline all others

\*/

"use strict";

// Only whitespace and list markers with optional classes may come before a line start checkbox, so prose like "a[x]" stays text
const LINE_PREFIX_REGEXP = /^[ \t]*(?:[*#]+(?:\.[^\s.]+)*[ \t]*)?$/;

exports.name = "checkbox";
exports.types = {inline: true};
exports.flags = ["checkbox/linestart","checkbox/inline"];

exports.init = function(parser) {
	this.parser = parser;
	this.matchRegExp = /\[([ xX])\]/mg;
};

exports.findNextMatch = function(startPos) {
	const source = this.parser.source,
		disabledFlags = this.disabledFlags || [],
		allowLineStart = !disabledFlags.includes("checkbox/linestart"),
		allowInline = !disabledFlags.includes("checkbox/inline");
	this.matchRegExp.lastIndex = startPos;
	let match;
	while((match = this.matchRegExp.exec(source)) !== null) {
		const lineStart = source.lastIndexOf("\n",match.index - 1) + 1,
			isLineStart = LINE_PREFIX_REGEXP.test(source.substring(lineStart,match.index));
		if(isLineStart ? allowLineStart : allowInline) {
			this.match = match;
			return match.index;
		}
	}
	this.match = null;
	return undefined;
};

exports.parse = function() {
	const start = this.match.index;
	const end = start + this.match[0].length;
	this.parser.pos = end;
	const node = {
		type: "checkbox",
		// start/end cover the full token; markerStart/markerEnd isolate the mutable X/space within it
		start: start,
		end: end,
		markerStart: start + 1,
		markerEnd: start + 2,
		checked: this.match[1] !== " "
	};
	// The offsets belong to this parser's text, so only a parse of a whole tiddler may write them back
	if(this.parser.sourceTitle) {
		node.sourceTitle = this.parser.sourceTitle;
	}
	return [node];
};
