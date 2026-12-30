/*\
title: test-tour-progress.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Exercise the Tour plugin's action strings.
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

		it("points to a new draft's title, then to Save on the matching draft",function() {
			const step = plugin + "/introduction-to-tiddlywiki/steps/create-tiddler",
				hint = () => wiki.renderText("text/plain","text/vnd.tiddlywiki","\\procedure tour-hint(selector) <$text text=<<selector>>/>\n{{" + step + "}}");
			wiki.addTiddlers([
				{title:"Existing"},
				{title:"Editing","draft.of":"Existing","draft.title":"Existing"},
				{title:"$:/StoryList",list:["Editing","FirstDraft","SecondDraft"]}
			]);
			expect(hint()).toContain("new-tiddler");
			wiki.addTiddlers([
				{title:"FirstDraft","draft.of":"New 1","draft.title":"congratulations"},
				{title:"SecondDraft","draft.of":"New 2","draft.title":"New 2"}
			]);
			expect(hint()).toContain("[data-tiddler-title=FirstDraft] .tc-titlebar");
			wiki.setText("SecondDraft","draft.title",null,"Congratulations");
			expect(hint()).toContain("[data-tiddler-title=SecondDraft] .tc-btn-");
			const success = wiki.getTiddler(step).fields["step-success-filter"];
			expect(wiki.filterTiddlers(success)).toEqual([]);
			wiki.addTiddler({title:"Congratulations"});
			expect(wiki.filterTiddlers(success)).toEqual(["Congratulations"]);
		});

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

		it("runs third-party actions only for completion events",function() {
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
	});
}
