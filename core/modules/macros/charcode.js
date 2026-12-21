/*\
title: $:/core/modules/macros/charcode.js
type: application/javascript
module-type: macro

Macro to return characters using the character-names as input.
If the name isn't found the character-code is used to return a character.
Only integer based codes are allowed

\*/

"use strict";

exports.name = "charcode";

exports.params = [
	{name: "codes"}
];

exports.run = function(codes) {
	var tokens = codes.trim().split(/\s+/), // Character tokens are a whitespace separated list
		results = [];
	$tw.utils.each(tokens,function(token) {
		var name = token.toLowerCase(),
			code = $tw.utils.hop($tw.config.charNameLookup,name) ? $tw.config.charNameLookup[name] :
				($tw.utils.hop($tw.config.escapeStringLookup,name) ? $tw.config.escapeStringLookup[name] : parseInt(token,10));
		if(!isNaN(code)) {
			results.push(String.fromCharCode(code));
		}
	});
	return results.join("");
};
