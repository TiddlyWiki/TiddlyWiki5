/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/codeinline.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "codeinline";

exports.serialize = function(tree,serialize) {
	const text = serialize(tree.children);
	if(text.includes("``") || text.endsWith("`")) {
		return "<code>" + text.replace(/[^\w ]/gu,(c) => "&#" + c.codePointAt(0) + ";") + "</code>";
	}
	const delimiter = text.includes("`") ? "``" : "`";
	return delimiter + text + delimiter;
};
