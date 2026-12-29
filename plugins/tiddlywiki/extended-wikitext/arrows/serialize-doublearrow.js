/*\
title: $:/plugins/tiddlywiki/extended-wikitext/arrows/serialize-doublearrow.js
type: application/javascript
module-type: wikiruleserializer

Serializes a double arrow for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "doublearrow";

var markers = {
	"&hArr;": "<=>",
	"&rArr;": "=>",
	"&lArr;": "<="
};

exports.serialize = function(tree) {
	return markers[tree.entity];
};
