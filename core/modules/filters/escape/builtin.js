/*\
title: $:/core/modules/filters/escape/builtin.js
type: application/javascript
module-type: escapetype

Built-in escape types for the `escape` filter operator. Each export is a function (source,operand,options) returning an array of titles.

\*/

"use strict";

function makeEscapeType(type) {
	return function(source,operand,options) {
		var results = [],
			escapeOptions = {rawUnicode: operand === "rawunicode"};
		source(function(tiddler,title) {
			results.push($tw.utils.escapeString(title,type,escapeOptions));
		});
		return results;
	};
}

["html","css","regexp","json","javascript","uri","uricomponent"].forEach(function(type) {
	exports[type] = makeEscapeType(type);
});
