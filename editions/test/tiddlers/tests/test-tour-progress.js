/*\
title: test-tour-progress.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/
"use strict";

if($tw.node) {
	describe("Tour progress snapshots",function() {
		var wiki, handlers;
		beforeEach(function() {
			wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title:"Tour","tour-tag":"Steps",completedSteps:"Record",actualCompletion:"Count"},
				{title:"First",tags:["Steps"]}
			]);
			handlers = {};
			var context = {exports:{},$tw:{
				wiki:wiki,utils:$tw.utils,Tiddler:$tw.Tiddler,
				rootWidget:{addEventListener:function(name,fn) {handlers[name] = fn;}},
				hooks:{invokeHook:function() {}}
			}};
			var filename = require("path").resolve($tw.boot.bootPath,"../plugins/tiddlywiki/tour/startup-events.js");
			require("vm").runInNewContext(require("fs").readFileSync(filename,"utf8"),context);
			context.exports.startup();
		});

		it("does not treat steps added later as completed",function() {
			handlers["tm-tour-completed"]({paramObject:{tour:"Tour"}});
			wiki.addTiddler({title:"Second",tags:["Steps"]});
			handlers["tm-tour-toggle-step-completed"]({paramObject:{tour:"Tour",step:"Second"}});
			expect(wiki.getTiddlerList("Record")).toEqual(["First","Second"]);
			expect(wiki.getTiddlerText("Count")).toBe("2");
		});

		it("converts a legacy completed flag once",function() {
			wiki.addTiddler({title:"Record",completed:"yes",list:[]});
			handlers["tm-tour-progress-step"]({paramObject:{tour:"Tour",step:"First"}});
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			wiki.addTiddler({title:"Second",tags:["Steps"]});
			handlers["tm-tour-progress-step"]({paramObject:{tour:"Tour",step:"First"}});
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
		});
	});
}
