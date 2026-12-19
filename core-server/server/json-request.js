/*\
title: $:/core/modules/server/json-request.js
type: application/javascript
module-type: library

Shared JSON request handling for the action and filter routes.
\*/
"use strict";

function sendError(state,status,message) {
	state.sendResponse(status,{"Content-Type":"application/json"},JSON.stringify({error: message}),"utf8");
}

function isObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

exports.sendError = sendError;
exports.read = function(state) {
	var data;
	try {
		data = JSON.parse(state.data.toString("utf8"));
	} catch(e) {
		return sendError(state,400,"Invalid JSON in request body");
	}
	if(!isObject(data)) {
		return sendError(state,400,"Request body must be a JSON object");
	}
	if(data.variables !== undefined && !isObject(data.variables)) {
		return sendError(state,400,"Invalid 'variables' field: must be an object");
	}
	// URL parameters take precedence over body variables.
	data.variables = Object.assign(Object.create(null),data.variables,state.queryParameters);
	return data;
};
