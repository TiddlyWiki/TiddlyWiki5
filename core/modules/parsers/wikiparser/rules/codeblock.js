/*\
title: $:/core/modules/parsers/wikiparser/rules/codeblock.js
type: application/javascript
module-type: wikirule

Wiki text rule for code blocks. For example:

```
	```
	This text will not be //wikified//
	```
```

\*/

"use strict";

exports.name = "codeblock";
exports.types = {block: true};

exports.init = function(parser) {
	this.parser = parser;
	// Keep the language literal: inline rules can turn "--" into an entity.
	this.matchRegExp = /```([\w./+-]*)(?=(?:[ \t]+\^[^\r\n]+)?\r?\n)/mg;
};

exports.parse = function() {
	var reEnd = /(^|\r?\n)```$/mg;
	var languageStart = this.parser.pos + 3,
		language = this.match[1],
		languageEnd = languageStart + language.length;
	// Only the optional anchor is wikitext.
	this.parser.pos = this.matchRegExp.lastIndex;
	const openingLineNodes = this.parser.parseInlineRun(/(\r?\n)/mg);
	// Skip past the terminating newline so it doesn't become part of the code content
	if(this.parser.pos < this.parser.sourceLength && this.parser.source[this.parser.pos] === "\n") {
		this.parser.pos++;
	} else if(this.parser.pos + 1 < this.parser.sourceLength && this.parser.source.substr(this.parser.pos, 2) === "\r\n") {
		this.parser.pos += 2;
	}

	// Look for the end of the block
	reEnd.lastIndex = this.parser.pos;
	var match = reEnd.exec(this.parser.source),
		text,
		codeStart = this.parser.pos;
	// Process the block
	if(match) {
		text = this.parser.source.substring(this.parser.pos,match.index);
		this.parser.pos = match.index + match[0].length;
	} else {
		text = this.parser.source.substr(this.parser.pos);
		this.parser.pos = this.parser.sourceLength;
	}
	// Return the $codeblock widget
	const node = {
		type: "codeblock",
		attributes: {
			code: {type: "string", value: text, start: codeStart, end: this.parser.pos},
			language: {type: "string", value: language, start: languageStart, end: languageEnd}
		}
	};
	// Store opening line nodes (may contain name anchor) for wrapAnchorsInTree
	if(openingLineNodes.length > 0) {
		node.openingLineNodes = openingLineNodes;
	}
	return [node];
};
