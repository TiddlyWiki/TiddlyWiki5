/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/ellipsis.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for the ellipsis. Exactly three dots become one character, so paths like "../tiddlers" and longer runs stay as typed. For example:

```
Wait for it...
```

\*/

"use strict";

exports.name = "ellipsis";
exports.types = {inline: true};

exports.init = function(parser) {
	this.parser = parser;
	this.matchRegExp = /\.{3,}/mg;
};

exports.findNextMatch = function(startPos) {
	const source = this.parser.source;
	this.matchRegExp.lastIndex = startPos;
	let match;
	while((match = this.matchRegExp.exec(source)) !== null) {
		if(match[0].length === 3 && source.charAt(match.index - 1) !== ".") {
			this.match = match;
			return match.index;
		}
	}
	this.match = null;
	return undefined;
};

exports.parse = function() {
	this.parser.pos = this.match.index + 3;
	return [{
		type: "entity",
		entity: "&hellip;"
	}];
};
