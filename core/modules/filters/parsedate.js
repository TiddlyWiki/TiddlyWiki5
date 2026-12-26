/*\
title: $:/core/modules/filters/parsedate.js
type: application/javascript
module-type: filteroperator

Filter operator converting different date formats into TiddlyWiki's date format

\*/

"use strict";

const INPUT_FORMATS = new Set(["js","tw","unixtime","milliseconds","number"]);

/*
Export our filter function
*/
exports.parsedate = (source, operator) => {
	const inputFormat = operator.operand || "js";
	if(!INPUT_FORMATS.has(inputFormat)) {
		return [$tw.language.getString("Error/ParseDateFilterOperator")];
	}
	const results = [];
	source((tiddler,title) => {
		const date = $tw.utils.parseDate(title,inputFormat);
		if($tw.utils.isDate(date) && !isNaN(date.valueOf())) {
			results.push($tw.utils.stringifyDate(date));
		}
	});
	return results;
};
