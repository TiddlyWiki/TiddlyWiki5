/*\
title: $:/core/modules/filterrunprefixes/intersection.js
type: application/javascript
module-type: filterrunprefix

\*/

"use strict";

// Up to this many first-run titles, indexOf beats building a Set of the second run (#10128).
// Measured break-even when no title matches: about 20 titles against 1000, about 28 against 10000.
const SET_THRESHOLD = 20;

/*
Export our filter prefix function
*/
exports.intersection = function(operationSubFunction) {
	return function(results,source,widget) {
		if(results.length !== 0) {
			const secondRunResults = operationSubFunction(source,widget),
				firstRunResults = results.toArray(),
				secondRunSet = firstRunResults.length > SET_THRESHOLD ? new Set(secondRunResults) : null;
			results.clear();
			firstRunResults.forEach((title) => {
				if(secondRunSet ? secondRunSet.has(title) : secondRunResults.includes(title)) {
					results.push(title);
				}
			});
		}
	};
};