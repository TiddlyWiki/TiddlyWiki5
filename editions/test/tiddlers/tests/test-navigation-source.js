/*\
title: test-navigation-source.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Exercise the literal action produced by the documentation example.
\*/
"use strict";

describe("Navigation source example",function() {
	const compiler = require("$:/plugins/tiddlywiki/core-api-docs/examples/navigation-source.js"),
		state = "$:/temp/test-navigation-source",
		picker = "$:/plugins/tiddlywiki/core-api-docs/examples/ActionPicker",
		markdown = "$:/plugins/tiddlywiki/markdown/api/ActionConvertMarkdown";

	function compile(fields,action) {
		$tw.wiki.addTiddler(new $tw.Tiddler({title: state},fields));
		return compiler.run.call({wiki: $tw.wiki},state,action);
	}

	function invoke(source) {
		const root = $tw.wiki.makeWidget(null,{document: $tw.fakeDocument});
		let message;
		root.addEventListener("tm-navigate",function(event) {
			message = event;
		});
		root.invokeActionString(source,root,{ctrlKey: true},{currentTiddler: "Here"});
		return message;
	}

	afterEach(function() {
		$tw.wiki.deleteTiddler(state);
	});

	it("renders an input choice per attribute without supplying defaults",function() {
		const html = $tw.wiki.renderTiddler("text/html","$:/plugins/tiddlywiki/core-api-docs/examples/Navigation");
		expect(html).toContain("Include <code>$to</code>");
		expect(html).toContain("Include <code>$scroll</code>");
		expect(html).toContain("&lt;$action-navigate/&gt;");
	});

	it("keeps omitted, explicitly empty and supplied attributes distinct",function() {
		const omitted = invoke(compile({list: [],$to: "Saved but not included",$scroll: "yes"})),
			empty = invoke(compile({list: ["$to","$scroll"],$scroll: "no"})),
			explicit = invoke(compile({list: ["$to","$scroll"],$to: "There",$scroll: "yes"}));
		expect(omitted.navigateTo).toBe("Here");
		expect(omitted.navigateSuppressNavigation).toBe(true);
		expect(empty.navigateTo).toBe("");
		expect(empty.navigateSuppressNavigation).toBe(true);
		expect(explicit.navigateTo).toBe("There");
		expect(explicit.navigateSuppressNavigation).toBe(false);
	});

	it("round-trips literal titles as exactly one attribute on one action",function() {
		for(const title of["{{!!title}}","<<currentTiddler>>","A & B","A \"quote\"","Both ' and \" here","Both ' and \"","\"/><$action-navigate $to=\"Two"]) {
			const source = compile({list: ["$to"],$to: title}),
				tree = $tw.wiki.parseText("text/vnd.tiddlywiki",source,{parseAsInline: true}).tree;
			expect(tree.length).toBe(1);
			expect(tree[0].type).toBe("action-navigate");
			expect(tree[0].orderedAttributes.length).toBe(1);
			expect(tree[0].attributes.$to.type).toBe("string");
			expect(invoke(source).navigateTo).toBe(title);
		}
	});

	it("reports unsupported values instead of emitting partial actions",function() {
		expect(compile({list: ["$scroll"],$scroll: "YES"})).toContain("Expected yes or no");
		expect(compile({list: ["$to"],$to: "Both ' and \"\"\" plus ]]"})).toContain("Cannot quote");
		expect(compile({list: ["$to","$unknown"]})).toContain("Expected a unique attribute");
	});

	it("discovers the core and plugin together without offering ordinary overrides",function() {
		const options = () => $tw.wiki.renderTiddler("text/html",picker);
		expect(options()).toContain('value="$:/docs/widgets/ActionNavigateWidget"');
		expect(options()).toContain('value="' + markdown + '"');
		expect(options()).not.toContain("$action-createtiddler");
		for(const title of[markdown,markdown + "/attributes/$tiddler"]) {
			expect($tw.wiki.getShadowSource(title)).toBe("$:/plugins/tiddlywiki/markdown");
		}
		try {
			$tw.wiki.addTiddler($tw.wiki.getTiddler(markdown));
			expect(options()).not.toContain(markdown);
			expect(options()).toContain("$action-navigate");
		} finally{
			$tw.wiki.deleteTiddler(markdown);
		}
	});

	it("builds the plugin action and converts just the supplied Markdown tiddler",function() {
		const html = $tw.wiki.renderText("text/html","text/vnd.tiddlywiki",
				'<$transclude $tiddler="$:/plugins/tiddlywiki/core-api-docs/examples/Navigation" action="' + markdown + '"/>'),
			title = "$:/temp/test-markdown example",
			source = compile({list: ["$tiddler"],$tiddler: title},markdown);
		expect(html).toContain("Include <code>$tiddler</code>");
		expect(html).toContain("&lt;$action-convert-markdown/&gt;");
		expect(source).toBe('<$action-convert-markdown $tiddler="' + title + '"/>');
		expect(compile({list: ["$scroll"]},markdown)).toContain("Expected a unique attribute");
		try {
			$tw.wiki.addTiddler({title: title,type: "text/markdown",text: "**Hello**"});
			invoke(source);
			expect($tw.wiki.getTiddler(title).fields.type).toBe("text/vnd.tiddlywiki");
			expect($tw.wiki.getTiddlerText(title).trim()).toBe("''Hello''");
		} finally{
			$tw.wiki.deleteTiddler(title);
		}
	});

	it("keeps valid source when the editor cannot choose a template",function() {
		const title = "$:/temp/test-duplicate-title-input";
		try {
			$tw.wiki.addTiddler({title: title,tags: ["SchemaDemoInput"],"field-type": "tiddler-title",text: "Duplicate"});
			expect(compile({list: ["$to"],$to: "There"})).toBe('<$action-navigate $to="There"/>');
		} finally{
			$tw.wiki.deleteTiddler(title);
		}
	});

	it("does not silently omit required attributes on another action",function() {
		const title = markdown + "/attributes/$tiddler";
		try {
			$tw.wiki.addTiddler(new $tw.Tiddler($tw.wiki.getTiddler(title),{required: "yes"}));
			expect(compile({},markdown)).toContain("only supports optional attributes");
			expect(compile({})).toBe("<$action-navigate/>");
		} finally{
			$tw.wiki.deleteTiddler(title);
		}
	});

	it("rejects the wrong implementation, owner, tag or draft",function() {
		const title = "$:/temp/test-action-description",
			original = $tw.wiki.getTiddler("$:/docs/widgets/ActionNavigateWidget");
		try {
			for(const change of[{"module-title": "$:/core/modules/widgets/link.js"},{"owner-plugin": "$:/plugins/example/wrong"},
				{"widget-tag-name": "$action-navigate/><$other"},{"draft.of": "Other"}]) {
				$tw.wiki.addTiddler(new $tw.Tiddler(original,{title: title},change));
				expect(compile({},title)).toContain("Expected a descriptor");
			}
		} finally{
			$tw.wiki.deleteTiddler(title);
		}
	});

	it("never offers a draft editor for a tiddler housekeeping field",function() {
		const title = "$:/docs/widgets/ActionNavigateWidget/attributes/test-invalid";
		try {
			for(const name of["title","list"]) {
				$tw.wiki.addTiddler({title: title,schema: "$:/schemas/WidgetAttributeDocs","attribute-name": name,"field-type": "tiddler-title"});
				const html = $tw.wiki.renderTiddler("text/html","$:/plugins/tiddlywiki/core-api-docs/examples/Navigation");
				expect(html).not.toContain("Include <code>" + name + "</code>");
			}
		} finally{
			$tw.wiki.deleteTiddler(title);
		}
	});
});
