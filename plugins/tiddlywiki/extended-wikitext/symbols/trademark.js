/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/trademark.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for the trademark sign. For example:

```
TiddlyWiki(tm)
```

\*/

"use strict";

exports.name = "trademark";
exports.types = {inline: true};

exports.init = function(parser) {
	this.parser = parser;
	this.matchRegExp = /\([tT][mM]\)/mg;
};

exports.parse = function() {
	this.parser.pos = this.matchRegExp.lastIndex;
	return [{
		type: "entity",
		entity: "&trade;",
		// The case written, so a serializer can reproduce "(tm)" or "(TM)"
		marker: this.match[0]
	}];
};
