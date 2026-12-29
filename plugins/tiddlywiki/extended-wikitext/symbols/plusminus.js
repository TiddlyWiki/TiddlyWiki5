/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/plusminus.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for the plus-minus sign. For example:

```
20 +- 2 degrees
```

\*/

"use strict";

exports.name = "plusminus";
exports.types = {inline: true};

exports.init = function(parser) {
	this.parser = parser;
	this.matchRegExp = /\+-/mg;
};

exports.parse = function() {
	this.parser.pos = this.matchRegExp.lastIndex;
	return [{
		type: "entity",
		entity: "&plusmn;"
	}];
};
