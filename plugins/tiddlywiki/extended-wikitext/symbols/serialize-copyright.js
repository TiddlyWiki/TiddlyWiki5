/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/serialize-copyright.js
type: application/javascript
module-type: wikiruleserializer

Serializes a copyright sign for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "copyright";

exports.serialize = function(tree) {
	return tree.marker || "(c)";
};
