/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/rules.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "rules";

exports.serialize = function(tree,serialize) {
	var pragma = "\\rules " + tree.attributes.action.value + " " + tree.attributes.rules.value;
	// The parser puts everything after the pragma into its children
	return tree.children.length ? pragma + "\n" + serialize(tree.children) : pragma;
};
