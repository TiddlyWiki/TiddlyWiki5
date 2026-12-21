/*\
title: $:/core/modules/macros/jsstring.js
type: application/javascript
module-type: macro

Macro to return a string with JavaScript escape sequences such as \n replaced by the characters they stand for

\*/

"use strict";

exports.name = "jsstring";

exports.params = [
	{name: "text"}
];

exports.run = function(text) {
	// One left to right pass, so the escaped backslash in "\\n" is consumed before its "n"
	return text.replace(/\\[\s\S]/g,function(sequence) {
		return $tw.utils.hop($tw.config.escapeStringLookup,sequence) ? String.fromCharCode($tw.config.escapeStringLookup[sequence]) : sequence;
	});
};
