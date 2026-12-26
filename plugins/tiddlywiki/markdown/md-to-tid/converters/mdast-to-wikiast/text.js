/*\
title: $:/plugins/tiddlywiki/markdown/md-to-tid/converters/rules/text.js
type: application/javascript
module-type: mdast-to-wikiast-rule

Handler for markdown text tokens
\*/

"use strict";

exports.special = {
	type: "text_special",
	handler(token) {
		// Preserve entities and keep escaped punctuation out of WikiText syntax.
		return {type: "text", text: token.markup.startsWith("\\") ?
			"&#" + token.content.charCodeAt(0) + ";" : token.markup};
	}
};
