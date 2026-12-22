/*\
title: test-tour-progress.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Exercise the Tour plugin's action strings and its optional browser message bridge.
\*/
"use strict";

if($tw.node) {
	describe("Tour progress",function() {
		const plugin = "$:/plugins/tiddlywiki/tour",
			fields = $tw.loadPluginFolder(require("path").resolve($tw.boot.bootPath,"../plugins/tiddlywiki/tour")),
			currentStep = "$:/state/tour/step";
		let wiki, root;

		beforeEach(function() {
			wiki = new $tw.Wiki();
			wiki.addTiddlers([fields,
				{title:"Tour",tags:["$:/tags/Tour"],"tour-tag":"Steps",completedSteps:"Record",actualCompletion:"Count"},
				{title:"First",tags:["Steps"]},
				{title:"Second step",tags:["Steps"]}
			]);
			wiki.readPluginInfo();
			wiki.registerPluginTiddlers("plugin");
			wiki.unpackPluginTiddlers();
			root = wiki.makeWidget(null);
		});

		function update(operation,step,tour) {
			root.invokeActionString(wiki.getTiddlerText(plugin + "/actions/progress"),root,null,{
				operation:operation,tour:tour || "Tour",step:step || ""
			});
		}

		function navigate(procedure) {
			root.invokeActionString("\\import [[$:/plugins/tiddlywiki/tour/variables]]\n<<" + procedure + ">>",root,null);
		}

		it("resumes on start, not on Back or when a step is explicitly requested",function() {
			navigate("tour-start Tour");
			expect(wiki.getTiddlerText(currentStep)).toBe("First");
			navigate("tour-next-step");
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			expect(wiki.getTiddlerText(currentStep)).toBe("Second step");
			navigate("tour-previous-step");
			expect(wiki.getTiddlerText(currentStep)).toBe("First");
			navigate("tour-start Tour");
			expect(wiki.getTiddlerText(currentStep)).toBe("Second step");
			navigate("tour-start Tour First");
			expect(wiki.getTiddlerText(currentStep)).toBe("First");
		});

		it("finishes the last step and closes the panel",function() {
			navigate("tour-start Tour");
			navigate("tour-next-step");
			navigate("tour-finish");
			expect(wiki.getTiddlerList("Record")).toEqual(["First","Second step"]);
			expect(wiki.getTiddlerText("$:/config/ShowTour")).toBe("hide");
		});

		it("resumes at a new eligible step and runs its enter actions",function() {
			update("complete");
			wiki.addTiddlers([
				{title:"Hidden",tags:["Steps"],condition:"[[]!is[blank]]"},
				{title:"New",tags:["Steps"],"enter-actions":'<$action-setfield $tiddler="Entered" text="yes"/>'}
			]);
			navigate("tour-start Tour");
			expect(wiki.getTiddlerText(currentStep)).toBe("New");
			expect(wiki.getTiddlerText("Entered")).toBe("yes");
			expect(wiki.getTiddlerList("Record")).toEqual(["First","Second step"]);
			expect(wiki.getTiddlerText("Count")).toBe("2");
		});

		it("uses the list in tour order and discards removed steps",function() {
			wiki.addTiddler({title:"Record",list:["Gone","Second step"]});
			update("toggle","First");
			expect(wiki.getTiddlerList("Record")).toEqual(["First","Second step"]);
			update("toggle","Second step");
			update("add","First");
			update("add","Unrelated");
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			update("remove","First");
			expect(wiki.getTiddlerList("Record")).toEqual([]);
			expect(wiki.getTiddlerText("Count")).toBe("0");
		});

		it("ignores unknown operations, unrelated steps and missing tours",function() {
			update("step","Unrelated");
			update("unknown","First");
			update("complete","","Missing");
			expect(wiki.tiddlerExists("Record")).toBe(false);
			expect(wiki.tiddlerExists("Count")).toBe(false);
			expect(wiki.tiddlerExists("$:/state/tour/progress/Missing/completedSteps")).toBe(false);
		});

		it("supports a third-party tour with no custom progress titles and reset all",function() {
			const title = "Another / Tour",
				record = "$:/state/tour/progress/" + $tw.utils.encodeURIComponentExtended(title) + "/completedSteps";
			wiki.addTiddler({title:title,tags:["$:/tags/Tour"],"tour-tag":"Steps"});
			update("add","Second step",title);
			expect(wiki.getTiddlerList(record)).toEqual(["Second step"]);
			update("complete");
			root.invokeActionString(wiki.getTiddlerText(plugin + "/actions/reset-all-progress"),root,null);
			expect(wiki.getTiddlerList(record)).toEqual([]);
			expect(wiki.getTiddlerText("Count")).toBe("0");
		});

		it("runs third-party completion actions without a JavaScript listener",function() {
			wiki.addTiddlers([
				{title:"Track",tags:["$:/tags/Tour/StepCompleted"],text:'<$action-setfield $tiddler="Tracked" text=<<stepTitle>> count=<<completion>>/>'},
				{title:"Finish",tags:["$:/tags/Tour/Completed"],text:'<$action-setfield $tiddler="Finished" text=<<tourTitle>> total=<<totalSteps>>/>'}
			]);
			update("add","First");
			expect(wiki.tiddlerExists("Tracked")).toBe(false);
			update("step","Second step");
			expect(wiki.getTiddlerText("Tracked")).toBe("Second step");
			expect(wiki.getTiddler("Tracked").fields.count).toBe("2");
			update("complete");
			expect(wiki.getTiddlerText("Finished")).toBe("Tour");
			expect(wiki.getTiddler("Finished").fields.total).toBe("2");
		});

		it("accepts the five widget messages and preserves hook payloads",function() {
			const hooks = {invokeHook:jasmine.createSpy("invokeHook")},
				context = {exports:{},$tw:{rootWidget:root,utils:$tw.utils,hooks:hooks}};
			require("vm").runInNewContext(wiki.getTiddlerText(plugin + "/startup-events.js"),context);
			context.exports.startup();
			function send(type) {
				const event = {type:type,paramObject:{tour:"Tour",step:"First"}};
				root.dispatchEvent(event);
				return event;
			}
			send("tm-tour-progress-step");
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			send("tm-tour-deprogress-step");
			expect(wiki.getTiddlerList("Record")).toEqual([]);
			send("tm-tour-toggle-step-completed");
			expect(wiki.getTiddlerList("Record")).toEqual(["First"]);
			expect(hooks.invokeHook).not.toHaveBeenCalled();
			const step = send("tm-tour-step-completed"),
				tour = send("tm-tour-completed");
			expect(hooks.invokeHook.calls.count()).toBe(2);
			expect(hooks.invokeHook).toHaveBeenCalledWith("th-tour-step-completed",{
				tourTitle:"Tour",stepTitle:"First",completion:1,totalSteps:2,event:step
			});
			expect(hooks.invokeHook).toHaveBeenCalledWith("th-tour-completed",{
				tourTitle:"Tour",stepTitle:"First",completion:2,totalSteps:2,event:tour
			});
		});
	});
}
