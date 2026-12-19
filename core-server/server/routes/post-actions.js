/*\
title: $:/core/modules/server/routes/post-actions.js
type: application/javascript
module-type: route

POST /recipes/default/actions

\*/
"use strict";

exports.methods = ["POST"];

exports.path = /^\/recipes\/default\/actions$/;

exports.info = {
	priority: 100
};

const {read,sendError} = require("$:/core/modules/server/json-request.js");

exports.handler = function(request,response,state) {
	var data = read(state);
	if(!data) {
		return;
	}
	
	// Validate required fields - at least one non-empty string
	var hasTitle = data.title && typeof data.title === "string" && data.title.trim() !== "";
	var hasTag = data.tag && typeof data.tag === "string" && data.tag.trim() !== "";
	
	if(!hasTitle && !hasTag) {
		sendError(state,400,"Missing required field: must provide either 'tag' or 'title' as a non-empty string");
		return;
	}
	
	var variables = data.variables;
	
	// Create a root widget to execute actions
	var widgetNode = state.wiki.makeWidget(null, {
		document: $tw.fakeDocument,
		variables: variables
	});
	
	// Title takes precedence if provided
	if(hasTitle) {
		var tiddlerText = state.wiki.getTiddlerText(data.title);
		if(!tiddlerText) {
			sendError(state,404,"Tiddler not found: " + data.title);
			return;
		}
		widgetNode.invokeActionString(tiddlerText, widgetNode, null, variables);
	}
	// Otherwise use tag
	else if(hasTag) {
		widgetNode.invokeActionsByTag(data.tag, null, variables);
	}
	
	// Return success response
	state.sendResponse(200,{"Content-Type": "application/json"},JSON.stringify({
		success: true
	}),"utf8");
};
