/*\
title: $:/core/modules/filters/escape.js
type: application/javascript
module-type: filteroperator

Filter operator for escaping strings. The suffix is the type of escaping, and the optional operand is passed to the escape type.

\*/

"use strict";

var escapeTypes;

function getEscapeTypes() {
	if(!escapeTypes) {
		escapeTypes = {};
		$tw.modules.applyMethods("escapetype",escapeTypes);
	}
	return escapeTypes;
}

/*
Export our filter function
*/
exports.escape = function(source,operator,options) {
	// Dispatch to the correct escapetype
	var escapeTypes = getEscapeTypes();
	if(operator.suffix) {
		var escapeType = escapeTypes[operator.suffix];
		if(escapeType) {
			return escapeType(source,operator.operand,options);
		} else {
			return [$tw.language.getString("Error/EscapeFilterOperator")];
		}
	} else {
		// Return all unchanged if the suffix is missing
		var results = [];
		source(function(tiddler,title) {
			results.push(title);
		});
		return results;
	}
};
