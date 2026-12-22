/*\
title: $:/plugins/tiddlywiki/tour/startup-events.js
type: application/javascript
module-type: startup

Adapt widget messages and JavaScript hooks to the tour action tiddler.
\*/
"use strict";

exports.name = "tour-events";
exports.platforms = ["browser"];
exports.after = ["rootwidget"];
exports.synchronous = true;

exports.startup = function() {
	const root = $tw.rootWidget,
		operations = {
			"tm-tour-progress-step": "add",
			"tm-tour-deprogress-step": "remove",
			"tm-tour-toggle-step-completed": "toggle",
			"tm-tour-step-completed": "step",
			"tm-tour-completed": "complete"
		};
	$tw.utils.each(operations,(operation,message) => {
		root.addEventListener(message,(event) => {
			const params = event.paramObject || {};
			root.invokeActionString(root.wiki.getTiddlerText("$:/plugins/tiddlywiki/tour/actions/progress"),root,event,{
				operation: operation,tour: params.tour || "",step: params.step || ""
			});
		});
	});
	root.addEventListener("tm-tour-notify",(event) => {
		const params = event.paramObject;
		$tw.hooks.invokeHook(event.param === "step" ? "th-tour-step-completed" : "th-tour-completed",{
			tourTitle: params.tourTitle,stepTitle: params.stepTitle,
			completion: Number(params.completion),totalSteps: Number(params.totalSteps),
			event: event.event
		});
	});
};
