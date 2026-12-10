/*\
title: $:/core/modules/filterrunprefixes/cascade.js
type: application/javascript
module-type: filterrunprefix
\*/

"use strict";

/*
Export our filter prefix function
*/
exports.cascade = function(operationSubFunction,options) {
	return function(results,source,widget) {
		if(results.length !== 0) {
			var filterList = operationSubFunction(source,widget),
				inputResults = results.toArray();
			results.clear();
			$tw.utils.each(inputResults,function(title) {
				var result = options.wiki.filterCascade(title,filterList,widget);
				// If no filter matches, we return an empty string
				results.push(result === undefined ? "" : result);
			});
		}
	};
};
