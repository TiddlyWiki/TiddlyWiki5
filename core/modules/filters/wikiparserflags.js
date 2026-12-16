/*\
title: $:/core/modules/filters/wikiparserflags.js
type: application/javascript
module-type: filteroperator

Return the names of the parts that can be switched off individually of each rule named in the input

\*/

"use strict";

exports.wikiparserflags = function(source,operator,options) {
	const results = [];
	source((tiddler,title) => {
		$tw.utils.each($tw.modules.types.wikirule,(mod) => {
			if(mod.exports.name === title) {
				$tw.utils.pushTop(results,mod.exports.flags || []);
			}
		});
	});
	return results;
};
