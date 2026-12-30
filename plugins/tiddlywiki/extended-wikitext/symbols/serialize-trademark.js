/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/serialize-trademark.js
type: application/javascript
module-type: wikiruleserializer

Serializes a trademark sign for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "trademark";

exports.serialize = function(tree) {
	return tree.marker || "(tm)";
};
