/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/copyright.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for the copyright sign. For example:

```
(c) 2026 Jane Doe
```

\*/

"use strict";

exports.name = "copyright";
exports.types = {inline: true};

exports.init = function(parser) {
	this.parser = parser;
	this.matchRegExp = /\([cC]\)/mg;
};

exports.parse = function() {
	this.parser.pos = this.matchRegExp.lastIndex;
	return [{
		type: "entity",
		entity: "&copy;",
		// The case written, so a serializer can reproduce "(c)" or "(C)"
		marker: this.match[0]
	}];
};
