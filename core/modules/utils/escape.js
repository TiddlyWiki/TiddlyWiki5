/*\
title: $:/core/modules/utils/escape.js
type: application/javascript
module-type: utils

Utility function that applies a named type of escaping to a string.

\*/

"use strict";

/*
Apply the named type of escaping to a string. Options:
	rawUnicode: for the "javascript" and "json" types, leave characters above 0x7f unchanged
Returns undefined if the type is not one of: html, css, regexp, json, javascript, uri, uricomponent
*/
exports.escapeString = function(string,type,options) {
	options = options || {};
	switch(type) {
		case "html":
			return $tw.utils.htmlEncode(string);
		case "css":
			// Escape any character with a special meaning in CSS using CSS.escape()
			return $tw.utils.escapeCSS(string);
		case "regexp":
			return $tw.utils.escapeRegExp(string);
		case "json":
			return $tw.utils.jsonStringify(string,!!options.rawUnicode);
		case "javascript":
			return $tw.utils.stringify(string,!!options.rawUnicode);
		case "uri":
			return encodeURI(string);
		case "uricomponent":
			return $tw.utils.encodeURIComponentExtended(string);
	}
	return undefined;
};
