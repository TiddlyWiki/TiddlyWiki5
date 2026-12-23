/*\
title: $:/plugins/tiddlywiki/markdown/md-to-tid/converters/rules/math.js
type: application/javascript
module-type: mdast-to-wikiast-rule
\*/

"use strict";

function handler(token) {
	// A soft line break in inline Markdown math would switch WikiText to display mode.
	const text = token.block ? token.content : token.content.replace(/\n/g," ");
	return {
		type: "latex",
		rule: "latex-parser",
		attributes: {
			text: {type: "text", value: text},
			displayMode: {type: "text", value: token.attrGet("displayMode")}
		}
	};
}

exports.inline = {type: "math_inline", handler};
exports.block = {type: "math_inline_block", handler};
