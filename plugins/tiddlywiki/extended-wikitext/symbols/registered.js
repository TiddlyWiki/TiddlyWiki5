/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/registered.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for the registered sign. For example:

```
Example(r)
```

\*/

"use strict";

exports.name = "registered";
exports.types = {inline: true};

exports.init = function(parser) {
	this.parser = parser;
	this.matchRegExp = /\([rR]\)/mg;
};

exports.parse = function() {
	this.parser.pos = this.matchRegExp.lastIndex;
	return [{
		type: "entity",
		entity: "&reg;",
		// The case written, so a serializer can reproduce "(r)" or "(R)"
		marker: this.match[0]
	}];
};
