/*\
title: $:/plugins/tiddlywiki/extended-wikitext/arrows/doublearrow.js
type: application/javascript
module-type: wikirule

Wiki text inline rule for double arrows. For example:

```
Implies: =>
Is implied by: <=
If and only if: <=>
```

\*/

"use strict";

exports.name = "doublearrow";
exports.types = {inline: true};

var entities = {
	"<=>": "&hArr;",
	"=>": "&rArr;",
	"<=": "&lArr;"
};

exports.init = function(parser) {
	this.parser = parser;
	// "<=>" comes first so it is not read as "<=" followed by ">"
	this.matchRegExp = /<=>|=>|<=/g;
};

exports.parse = function() {
	this.parser.pos = this.matchRegExp.lastIndex;
	return [{
		type: "entity",
		entity: entities[this.match[0]]
	}];
};
