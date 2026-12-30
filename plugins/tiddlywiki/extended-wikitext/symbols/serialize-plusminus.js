/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/serialize-plusminus.js
type: application/javascript
module-type: wikiruleserializer

Serializes a plus-minus sign for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "plusminus";

exports.serialize = function() {
	return "+-";
};
