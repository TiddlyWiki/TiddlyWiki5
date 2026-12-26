/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/latex-parser.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "latex-parser";

exports.serialize = function(tree) {
	const text = tree.attributes.text.value;
	// The WikiText parser uses a newline inside the delimiters to select display mode.
	if(tree.attributes.displayMode.value === "true" && !text.includes("\n")) {
		return "$$\n" + text + "\n$$";
	}
	return "$$" + text + "$$";
};
