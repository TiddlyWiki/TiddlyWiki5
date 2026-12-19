/*\
title: $:/core/modules/server/routes/post-filter.js
type: application/javascript
module-type: route

POST /recipes/default/filter

\*/
"use strict";
exports.methods = ["POST"];
exports.path = /^\/recipes\/default\/filter$/;
exports.info = {
	priority: 100
};

const {read,sendError} = require("$:/core/modules/server/json-request.js");

exports.handler = function(request,response,state) {
	var data = read(state);
	if(!data) {
		return;
	}
	if(data.source !== undefined && (!Array.isArray(data.source) || data.source.some((title) => typeof title !== "string"))) {
		sendError(state,400,"Invalid 'source' field: must be an array of strings");
		return;
	}
	// Require filter field
	if(!data.filter || typeof data.filter !== "string") {
		sendError(state,400,"Missing or invalid 'filter' field");
		return;
	}
	// Check filter permissions (similar to get-tiddlers-json.js)
	var filter = data.filter;
	if(state.wiki.getTiddlerText("$:/config/Server/AllowAllExternalFilters") !== "yes") {
		if(state.wiki.getTiddlerText("$:/config/Server/ExternalFilters/" + filter) !== "yes") {
			sendError(state,403,"Forbidden: filter not allowed.");
			return;
		}
	}
	try {
		// Create a fake widget with the provided variables
		var fakeWidget = $tw.rootWidget.makeFakeWidgetWithVariables(data.variables);
		
		// Create source iterator if source titles are provided
		var source = undefined;
		var sourceTitles = data.source;
		if(sourceTitles && Array.isArray(sourceTitles)) {
			source = state.wiki.makeTiddlerIterator(sourceTitles);
		}

		var results = state.wiki.filterTiddlers(data.filter, fakeWidget, source);
		state.sendResponse(200,{"Content-Type": "application/json"},JSON.stringify({
			results: results
		}),"utf8");
	} catch(error) {
		sendError(state,500,"Error executing filter");
		// Only log error on server console for security
		console.error("Error executing filter:", error);
	}
};
