/*\
title: test-tour-progress.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/
"use strict";

if($tw.node) {
	describe("Tour progress",function() {
		let wiki, handlers;
		beforeEach(function() {
			wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title:"Tour","tour-tag":"Steps",completedSteps:"Record",actualCompletion:"Count"},
				{title:"First",tags:["Steps"]}
			]);
			handlers = {};
			const context = {exports:{},$tw:{
				wiki:wiki,utils:$tw.utils,Tiddler:$tw.Tiddler,
				rootWidget:{addEventListener:function(name,fn) {handlers[name] = fn;}},
				hooks:{invokeHook:function() {}}
			}};
			const filename = require("path").resolve($tw.boot.bootPath,"../plugins/tiddlywiki/tour/startup-events.js");
			require("vm").runInNewContext(require("fs").readFileSync(filename,"utf8"),context);
			context.exports.startup();
		});

		it("does not treat steps added later as completed",function() {
			handlers["tm-tour-completed"]({paramObject:{tour:"Tour"}});
			wiki.addTiddler({title:"Second",tags:["Steps"]});
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			expect(wiki.getTiddlerText("Count")).toBe("1");
			handlers["tm-tour-toggle-step-completed"]({paramObject:{tour:"Tour",step:"Second"}});
			expect(wiki.getTiddlerList("Record")).toEqual(["First","Second"]);
			expect(wiki.getTiddlerText("Count")).toBe("2");
		});

		it("uses the list as the sole source of completed steps when empty",function() {
			wiki.addTiddler({title:"Record",completed:"yes",list:[]});
			handlers["tm-tour-toggle-step-completed"]({paramObject:{tour:"Tour",step:"First"}});
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			expect(wiki.getTiddlerText("Count")).toBe("1");
		});

		it("resumes at the first unfinished step",function() {
			wiki.addTiddler({title:"Record",list:["First"]});
			wiki.addTiddler({title:"Second",tags:["Steps"]});
			wiki.addTiddler({title:"$:/config/CurrentTour",text:"Tour"});
			wiki.addTiddler({title:"$:/state/tour/step",text:"First"});
			wiki.addTiddler({title:"$:/config/ShowTour",text:"show"});
			wiki.dispatchEvent("change",{"$:/config/ShowTour":{modified:true}});
			expect(wiki.getTiddlerText("$:/state/tour/step")).toBe("Second");
		});

		it("allows navigating back to the first step without resuming again",function() {
			wiki.addTiddler({title:"Second",tags:["Steps"]});
			wiki.addTiddler({title:"$:/config/CurrentTour",text:"Tour"});
			wiki.addTiddler({title:"$:/config/ShowTour",text:"show"});
			wiki.addTiddler({title:"$:/state/tour/step",text:"Second"});
			wiki.dispatchEvent("change",{"$:/state/tour/step":{modified:true}});
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			wiki.addTiddler({title:"$:/state/tour/step",text:"First"});
			wiki.dispatchEvent("change",{"$:/state/tour/step":{modified:true}});
			expect(wiki.getTiddlerText("$:/state/tour/step")).toBe("First");
		});
	});
}
