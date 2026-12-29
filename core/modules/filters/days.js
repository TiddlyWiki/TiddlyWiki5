/*\
title: $:/core/modules/filters/days.js
type: application/javascript
module-type: filteroperator

Filter operator that selects tiddlers with a specified date field within a specified date interval.

\*/

"use strict";

/*
Export our filter function
*/
exports.days = function(source,operator,options) {
	var results = [],
		fieldName = operator.suffix || "modified",
		dayInterval = (parseInt(operator.operand,10)||0),
		dayIntervalSign = $tw.utils.sign(dayInterval),
		targetDate = new Date(),
		isWithinDays = function(dateField) {
			var sign = $tw.utils.sign(targetDate.getTime() - (new Date(dateField)).setHours(0,0,0,0));
			return sign === 0 || sign === dayIntervalSign;
		};
	// setDate() counts calendar days, which are not all 24 hours long. Midnight comes last
	// because some days start at 01:00, for example in America/Santiago
	targetDate.setDate(targetDate.getDate() + dayInterval - (operator.prefix === "!" ? dayIntervalSign : 0));
	targetDate.setHours(0,0,0,0);

	if(operator.prefix === "!") {
		source(function(tiddler,title) {
			if(tiddler && tiddler.fields[fieldName]) {
				if(!isWithinDays($tw.utils.parseDate(tiddler.fields[fieldName]))) {
					results.push(title);
				}
			}
		});
	} else {
		source(function(tiddler,title) {
			if(tiddler && tiddler.fields[fieldName]) {
				if(isWithinDays($tw.utils.parseDate(tiddler.fields[fieldName]))) {
					results.push(title);
				}
			}
		});
	}
	return results;
};
