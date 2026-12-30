/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/serialize-registered.js
type: application/javascript
module-type: wikiruleserializer

Serializes a registered sign for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "registered";

exports.serialize = function(tree) {
	return tree.marker || "(r)";
};
