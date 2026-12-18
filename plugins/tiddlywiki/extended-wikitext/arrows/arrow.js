/*\
title: $:/plugins/tiddlywiki/extended-wikitext/arrows/arrow.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for single arrows. For example:

```
Left to right: ->
Right to left: <-
Both ways: <->
```

\*/

"use strict";

exports.name = "arrow";
exports.types = {inline: true};

var entities = {
	"<->": "&harr;",
	"->": "&rarr;",
	"<-": "&larr;"
};

exports.init = function(parser) {
	this.parser = parser;
	// "<->" comes first so it is not read as "<-" followed by ">"
	this.matchRegExp = /<->|->|<-/g;
};

exports.parse = function() {
	this.parser.pos = this.matchRegExp.lastIndex;
	return [{
		type: "entity",
		entity: entities[this.match[0]]
	}];
};
