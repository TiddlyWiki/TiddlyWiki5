/*\
title: test-widget-timestamp.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the $timestamp attribute and the tv-timestamp variable

\*/

"use strict";

describe("Widget timestamp support", function() {

	const OLD = "20000101000000000";
	const ACTION = "<$action-setfield $tiddler='Target' text='new'/>";

	function setup(text) {
		const wiki = new $tw.Wiki();
		wiki.addTiddlers([
			{title: "Target", text: "old", list: "a b", tags: "x", modified: OLD},
			{title: "Data", type: "application/json", text: "{\"key\":\"old\"}", modified: OLD}
		]);
		const root = wiki.makeWidget(wiki.parseText("text/vnd.tiddlywiki",text),{document: $tw.fakeDocument});
		root.render($tw.fakeDocument.createElement("div"),null);
		return {wiki: wiki, root: root};
	}

	// Find the first widget of the given type, depth first
	function find(widget,type) {
		if(widget.parseTreeNode && widget.parseTreeNode.type === type) {
			return widget;
		}
		for(const child of widget.children) {
			const found = find(child,type);
			if(found) {
				return found;
			}
		}
	}

	// Whether the modified field of a tiddler has been updated
	function isStamped(wiki,title) {
		const modified = wiki.getTiddler(title || "Target").fields.modified;
		return !!modified && $tw.utils.stringifyDate(new Date(modified)) !== $tw.utils.stringifyDate($tw.utils.parseDate(OLD));
	}

	function runActions(text) {
		const s = setup(text);
		// $action-confirm needs an event with a view, as there is no window under Node
		s.root.invokeActions(s.root,{event: {view: {}}});
		return s.wiki;
	}

	describe("precedence", function() {
		const cases = [
			["stamps by default, without a root widget", ACTION, true],
			["respects the variable", "<$let tv-timestamp='no'>" + ACTION + "</$let>", false],
			["stamps for any variable value other than no", "<$let tv-timestamp=''>" + ACTION + "</$let>", true],
			["lets the attribute override a no variable", "<$let tv-timestamp='no'><$action-setfield $tiddler='Target' $timestamp='yes' text='new'/></$let>", true],
			["lets the attribute override a yes variable", "<$let tv-timestamp='yes'><$action-setfield $tiddler='Target' $timestamp='no' text='new'/></$let>", false],
			["suppresses for an empty attribute", "<$action-setfield $tiddler='Target' $timestamp='' text='new'/>", false],
			["suppresses for an unrecognised attribute", "<$action-setfield $tiddler='Target' $timestamp='Yes' text='new'/>", false]
		];
		cases.forEach(function([name,text,expected]) {
			it(name,function() {
				expect(isStamped(runActions(text))).toBe(expected);
			});
		});

		it("lets the global setting override the attribute and the variable",function() {
			const s = setup("<$button $timestamp='yes'><$action-setfield $tiddler='Target' $timestamp='yes' text='new'/></$button>");
			s.wiki.addTiddler({title: "$:/config/TimestampDisable", text: "yes"});
			find(s.root,"button").invokeActions(s.root,{});
			expect(s.wiki.getTiddlerText("Target")).toBe("new");
			expect(isStamped(s.wiki)).toBe(false);
		});
	});

	describe("wrapping widgets", function() {
		const wrappers = {
			"button": "",
			"keyboard": "key='enter'",
			"action-confirm": "$prompt='no'",
			"action-createtiddler": "",
			"checkbox": "tiddler='State'"
		};
		Object.keys(wrappers).forEach(function(type) {
			function wrap(timestamp,content) {
				return "<$" + type + " " + wrappers[type] + " $timestamp=" + timestamp + ">" + content + "</$" + type + ">";
			}
			function invokeInner(text) {
				const s = setup(text);
				const inner = find(s.root,"action-setfield");
				inner.invokeAction(inner,{});
				return s.wiki;
			}

			it("$" + type + " passes $timestamp on to its children",function() {
				expect(isStamped(invokeInner(wrap("'no'",ACTION)))).toBe(false);
				expect(isStamped(invokeInner("<$let tv-timestamp='no'>" + wrap("'yes'",ACTION) + "</$let>"))).toBe(true);
			});

			it("$" + type + " updates its children when $timestamp changes",function() {
				const s = setup(wrap("{{Config}}",ACTION));
				["no","yes","no"].forEach(function(value) {
					s.wiki.addTiddler({title: "Config", text: value});
					s.wiki.addTiddler({title: "Target", text: "old", modified: OLD});
					s.root.refresh({Config: true});
					const inner = find(s.root,"action-setfield");
					inner.invokeAction(inner,{});
					expect(isStamped(s.wiki)).toBe(value === "yes");
				});
			});
		});

		["radio","select","eventcatcher","messagecatcher","linkcatcher","droppable","draggable","dropzone"].forEach(function(type) {
			it("$" + type + " does not set the variable for its children",function() {
				const s = setup("<$" + type + " tiddler='State' $timestamp='no'>" + ACTION + "</$" + type + ">"),
					inner = find(s.root,"action-setfield");
				inner.invokeAction(inner,{});
				expect(isStamped(s.wiki)).toBe(true);
			});
		});

		it("leaves the variable alone without an explicit attribute",function() {
			expect(isStamped(runActions("<$let tv-timestamp='no'><$action-confirm $prompt='no'>" + ACTION + "</$action-confirm></$let>"))).toBe(false);
		});
	});

	describe("action strings", function() {
		function invoke(text,type,variables) {
			const s = setup(text);
			find(s.root,type).invokeActionString(ACTION,s.root,{},variables);
			return s.wiki;
		}

		it("inherit the variable",function() {
			expect(isStamped(invoke("<$let tv-timestamp='no'><$button/></$let>","button"))).toBe(false);
		});

		it("respect the attribute of the invoking widget",function() {
			expect(isStamped(invoke("<$select tiddler='State' $timestamp='no'/>","select"))).toBe(false);
			expect(isStamped(invoke("<$let tv-timestamp='no'><$select tiddler='State' $timestamp='yes'/></$let>","select"))).toBe(true);
		});

		it("do not modify the variables passed in",function() {
			const variables = {actionValue: "1"};
			invoke("<$button $timestamp='no'/>","button",variables);
			expect(Object.keys(variables)).toEqual(["actionValue"]);
		});
	});

	describe("writes", function() {
		// Each entry: widget markup with a TS placeholder, the tiddler written, and how to trigger the write
		function invokeAction(widget) {
			widget.invokeAction(widget,{});
		}
		function setTiddler(widget) {
			widget.setTiddler();
		}
		function setValue(widget) {
			widget.setValue();
		}
		function check(widget) {
			widget.inputDomNode.checked = true;
			widget.handleChangeEvent({});
		}
		function change(widget) {
			widget.handleChangeEvent({});
		}
		function slide(widget) {
			widget.inputDomNode.value = "42";
			widget.handleEvent({});
		}
		function type(widget) {
			widget.saveChanges("typed");
		}
		// Each entry: name, widget markup with a TS placeholder, the tiddler written, and how to trigger the write
		const writes = [
			["action-setfield $value", "<$action-setfield TS $tiddler='Target' $value='new'/>", "Target", invokeAction],
			["action-setfield named field", "<$action-setfield TS $tiddler='Target' color='red'/>", "Target", invokeAction],
			["action-setfield index", "<$action-setfield TS $tiddler='Data' $index='key' $value='new'/>", "Data", invokeAction],
			["action-setmultiplefields fields", "<$action-setmultiplefields TS $tiddler='Target' $fields='f' $values='1'/>", "Target", invokeAction],
			["action-setmultiplefields indexes", "<$action-setmultiplefields TS $tiddler='Data' $indexes='key' $values='1'/>", "Data", invokeAction],
			["action-deletefield", "<$action-deletefield TS $tiddler='Target' $field='list'/>", "Target", invokeAction],
			["action-listops filter", "<$action-listops TS $tiddler='Target' $filter='c'/>", "Target", invokeAction],
			["action-listops subfilter", "<$action-listops TS $tiddler='Target' $subfilter='c'/>", "Target", invokeAction],
			["action-listops tags", "<$action-listops TS $tiddler='Target' $tags='y'/>", "Target", invokeAction],
			["action-createtiddler", "<$action-createtiddler TS $basetitle='New'/>", "New", invokeAction],
			["action-createtiddler $savetitle", "<$action-createtiddler TS $basetitle='New' $savetitle='Saved'/>", "Saved", invokeAction],
			["action-createtiddler $savedrafttitle", "<$action-createtiddler TS $basetitle='New' $savedrafttitle='SavedDraft'/>", "SavedDraft", invokeAction],
			["button set", "<$button TS set='Target' setTo='new'/>", "Target", setTiddler],
			["button setTitle", "<$button TS setTitle='Target' setTo='new'/>", "Target", setTiddler],
			["button setField", "<$button TS setTitle='Target' setField='f' setTo='new'/>", "Target", setTiddler],
			["button setIndex", "<$button TS setTitle='Data' setIndex='key' setTo='new'/>", "Data", setTiddler],
			["checkbox field", "<$checkbox TS tiddler='Target' field='f' checked='1'/>", "Target", check],
			["checkbox tag", "<$checkbox TS tiddler='Target' tag='y'/>", "Target", check],
			["checkbox listField", "<$checkbox TS tiddler='Target' listField='list' checked='z'/>", "Target", check],
			["checkbox index", "<$checkbox TS tiddler='Data' index='key' checked='1'/>", "Data", check],
			["checkbox listIndex", "<$checkbox TS tiddler='Data' listIndex='key' checked='1'/>", "Data", check],
			["radio field", "<$radio TS tiddler='Target' field='f' value='1'/>", "Target", setValue],
			["radio index", "<$radio TS tiddler='Data' index='key' value='1'/>", "Data", setValue],
			["select", "<$select TS tiddler='Target' field='f'><option value='1'>1</option></$select>", "Target", change],
			["range field", "<$range TS tiddler='Target' field='f'/>", "Target", slide],
			["range index", "<$range TS tiddler='Data' index='key'/>", "Data", slide],
			["edit-text field", "<$edit-text TS tiddler='Target'/>", "Target", type],
			["edit-text index", "<$edit-text TS tiddler='Data' index='key'/>", "Data", type]
		];
		// Each entry: description, whether timestamps are expected, and the settings in force
		const settings = [
			["by default", true, {}],
			["with $timestamp='yes'", true, {attribute: "yes"}],
			["with $timestamp='no'", false, {attribute: "no"}],
			["with tv-timestamp='no'", false, {variable: "no"}],
			["with tv-timestamp='no' and $timestamp='yes'", true, {variable: "no", attribute: "yes"}],
			["with tv-timestamp='yes' and $timestamp='no'", false, {variable: "yes", attribute: "no"}],
			["with timestamps disabled globally", false, {disabled: true}],
			["with timestamps disabled globally despite $timestamp='yes' and tv-timestamp='yes'", false, {disabled: true, variable: "yes", attribute: "yes"}]
		];
		writes.forEach(function([name,markup,title,trigger]) {
			settings.forEach(function([description,expected,options]) {
				it(name + " " + description,function() {
					let text = markup.replace("TS",options.attribute ? "$timestamp='" + options.attribute + "'" : "");
					if(options.variable) {
						text = "<$let tv-timestamp='" + options.variable + "'>" + text + "</$let>";
					}
					const s = setup(text);
					s.wiki.addTiddler({title: "$:/status/UserName", text: "Tester"});
					if(options.disabled) {
						s.wiki.addTiddler({title: "$:/config/TimestampDisable", text: "yes"});
					}
					const before = s.wiki.getTiddler(title);
					trigger(find(s.root,markup.match(/<\$([\w-]+)/)[1]));
					const after = s.wiki.getTiddler(title);
					// Guard against passing because nothing was written
					expect(after).not.toBe(before);
					expect(after.fields.modifier).toBe(expected ? "Tester" : undefined);
					if(before) {
						expect(isStamped(s.wiki,title)).toBe(expected);
					} else {
						expect(!!after.fields.modified).toBe(expected);
						expect(!!after.fields.created).toBe(expected);
						expect(after.fields.creator).toBe(expected ? "Tester" : undefined);
					}
				});
			});
		});
	});
});
