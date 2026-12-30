/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/codeinline.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "codeinline";

exports.serialize = function(tree,serialize,options) {
	const source = options && options.source;
	const slice = $tw.utils.serializeFromSource(tree,{source: source});
	if(slice !== null) return slice;
	const text = serialize(tree.children);
	// No backtick delimiter can carry these; a line end may even start a code block
	if(text.includes("``") || text.endsWith("`") || /[\r\n]/.test(text)) {
		// The entity rule needs two digits, eg: &#09;
		return "<code>" + text.replace(/[^a-zA-Z0-9 ]/gu,(c) => "&#" + String(c.codePointAt(0)).padStart(2,"0") + ";") + "</code>";
	}
	// Backticks inside and empty text need double delimiters, eg: ``a`b``
	const wasDouble = source && typeof tree.start === "number" && source.startsWith("``",tree.start);
	const delimiter = (wasDouble || text === "" || text.includes("`")) ? "``" : "`";
	return delimiter + text + delimiter;
};
