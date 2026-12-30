/*\
title: $:/plugins/tiddlywiki/extended-wikitext/arrows/serialize-arrow.js
type: application/javascript
module-type: wikiruleserializer

Serializes a single arrow for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "arrow";

var markers = {
	"&harr;": "<->",
	"&rarr;": "->",
	"&larr;": "<-"
};

exports.serialize = function(tree) {
	return markers[tree.entity];
};
