/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/rules.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "rules";

exports.serialize = function(tree,serialize,options) {
	if(!tree.attributes.action || !tree.attributes.rules) {
		return "";
	}
	var pragma = $tw.utils.serializeFromSource(tree,options),
		firstChild = tree.children && tree.children[0];
	// The parsed span includes the line ending but not any following blank lines.
	if(pragma === null) {
		pragma = "\\rules " + tree.attributes.action.value + " " + tree.attributes.rules.value;
		if(firstChild) {
			pragma += "\n";
		}
	} else if(firstChild) {
		pragma += $tw.utils.recoverSourceGap(tree.end,firstChild.start,options) || "";
	}
	return pragma + $tw.utils.serializeChildren(tree,serialize,options);
};
