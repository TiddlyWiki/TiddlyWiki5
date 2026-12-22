/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/rules/codeinline.js
type: application/javascript
module-type: wikiruleserializer
\*/

"use strict";

exports.name = "codeinline";

exports.serialize = function(tree,serialize) {
	var text = serialize(tree.children);
	// No backtick delimiter can carry these; a line end may even start a code block
	if(text.includes("``") || text.slice(-1) === "`" || /[\r\n]/.test(text)) {
		return "<code>" + text.replace(/[^a-zA-Z0-9 ]/gu,function(character) {
			var code = character.codePointAt(0);
			// The entity rule needs two digits, eg: &#09;
			return "&#" + (code < 10 ? "0" : "") + code + ";";
		}) + "</code>";
	}
	// Backticks inside and empty text need double delimiters, eg: ``a`b``
	var delimiter = (text === "" || text.includes("`")) ? "``" : "`";
	return delimiter + text + delimiter;
};
