/*\
title: $:/plugins/tiddlywiki/extended-wikitext/symbols/serialize-ellipsis.js
type: application/javascript
module-type: wikiruleserializer

Serializes an ellipsis for the wikitext-serialize plugin

\*/

"use strict";

exports.name = "ellipsis";

exports.serialize = function() {
	return "...";
};
