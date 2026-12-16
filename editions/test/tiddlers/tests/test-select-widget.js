/*\
title: test-select-widget.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the select widget, focused on multi-select refresh behaviour.

\*/

"use strict";

describe("Select widget", function() {

	var widget = require("$:/core/modules/widgets/widget.js");

	// Helpers reused from: test-widget.js and  test-checkbox-widget.js
	function createWidgetNode(parseTreeNode,wiki) {
		return new widget.widget(parseTreeNode,{
			wiki: wiki,
			document: $tw.fakeDocument
		});
	}

	function parseText(text,wiki,options) {
		var parser = wiki.parseText("text/vnd.tiddlywiki",text,options);
		return parser ? {type: "widget", children: parser.tree} : undefined;
	}

	function renderWidgetNode(widgetNode) {
		$tw.fakeDocument.setSequenceNumber(0);
		var wrapper = $tw.fakeDocument.createElement("div");
		widgetNode.render(wrapper,null);
		return wrapper;
	}

	function refreshWidgetNode(widgetNode,wrapper,changes) {
		var changedTiddlers = {};
		if(changes) {
			$tw.utils.each(changes,function(title) {
				changedTiddlers[title] = true;
			});
		}
		widgetNode.refresh(changedTiddlers,wrapper,null);
	}

	// Don't pass fakedom elements to Jasmine matchers. The matchers pretty-print
	// values on assertion which walks the element.style Proxy with Symbol keys and
	// crashes inside convertStyleNameToPropertyName.
	// TODO: once issue: "fakedom style Proxy guards against non-string property keys" lands
	//       revert these workarounds to idiomatic matchers (toBe(null), toBeUndefined()).
	function findSelectDom(node) {
		if(node.tag === "select") return node;
		if(node.children) {
			for(var i = 0; i < node.children.length; i++) {
				var found = findSelectDom(node.children[i]);
				if(found) return found;
			}
		}
		return null;
	}

	// Find the widget instance (as opposed to its DOM node), so tests can call
	// handleChangeEvent the same way the change listener registered in render() does.
	function findSelectWidget(node) {
		if(node.parseTreeNode && node.parseTreeNode.type === "select") return node;
		if(node.children) {
			for(var i = 0; i < node.children.length; i++) {
				var found = findSelectWidget(node.children[i]);
				if(found) return found;
			}
		}
		return null;
	}

	function selectedFlags(parent) {
		var result = [];
		for(var i = 0; i < parent.children.length; i++) {
			result.push(!!parent.children[i].selected);
		}
		return result;
	}

	// Regression test for https://github.com/TiddlyWiki/TiddlyWiki5/issues/9839
	// PR #8093 added <optgroup> support but used `child.children.length === 0` to
	// distinguish a plain <option> from an <optgroup>. That heuristic misfires for
	// any <option> whose contents render to inline HTML elements (e.g. tc-tiddlylink
	// auto-links generated for "$:/..." titles), so the option's `selected` state
	// was never restored on refresh.
	it("preserves multi-select state across refresh when options contain inline HTML children",function() {
		var wiki = $tw.test.wiki();
		wiki.addTiddlers([
			{title: "Picks", mylist: "foo $:/mumble"}
		]);
		// Each option has element children to mimic the auto-link case from #9839.
		// Explicit value attribute lets fakedom resolve option.value (real browsers
		// fall back to text content).
		var widgetText = "<$select tiddler='Picks' field='mylist' multiple>" +
			"<option value='foo'><span>foo</span></option>" +
			"<option value='bar'><span>bar</span></option>" +
			"<option value='$:/mumble'><a class='tc-tiddlylink'>$:/mumble</a></option>" +
			"</$select>";
		var widgetNode = createWidgetNode(parseText(widgetText,wiki),wiki);
		var wrapper = renderWidgetNode(widgetNode);
		var select = findSelectDom(wrapper);
		expect(select === null).toBe(false);
		expect(select.children.length).toBe(3);

		// After initial render, options matching the field value should be selected.
		// foo (idx 0), bar (idx 1), $:/mumble (idx 2).
		expect(selectedFlags(select)).toEqual([true,false,true]);

		// Change the stored field value and refresh - this is where the bug surfaced:
		// the "$:/mumble" option (with an <a> child) was wrongly skipped.
		wiki.addTiddler({title: "Picks", mylist: "bar $:/mumble"});
		refreshWidgetNode(widgetNode,wrapper,["Picks"]);

		expect(selectedFlags(select)).toEqual([false,true,true]);
		// The inner <a> must not be touched - .selected is meaningful only on <option>.
		var innerLinkSelected = select.children[2].children[0].selected;
		expect(innerLinkSelected === undefined).toBe(true);
	});

	it("still selects options inside <optgroup> across refresh, including $:/-prefixed entries with inline HTML",function() {
		var wiki = $tw.test.wiki();
		wiki.addTiddlers([
			{title: "Picks", mylist: "1 $:/mumble"}
		]);
		// The "high" group mixes a plain option with a $:/-prefixed option whose
		// content is wrapped in an auto-link <a> - same pattern that broke #9839
		// for top-level options, exercised here inside an <optgroup>.
		var widgetText = "<$select tiddler='Picks' field='mylist' multiple>" +
			"<optgroup label='low'>" +
				"<option value='1'>1</option>" +
				"<option value='2'>2</option>" +
			"</optgroup>" +
			"<optgroup label='high'>" +
				"<option value='4'>4</option>" +
				"<option value='$:/mumble'><a class='tc-tiddlylink'>$:/mumble</a></option>" +
			"</optgroup>" +
			"</$select>";
		var widgetNode = createWidgetNode(parseText(widgetText,wiki),wiki);
		var wrapper = renderWidgetNode(widgetNode);
		var select = findSelectDom(wrapper);
		expect(select === null).toBe(false);
		expect(select.children.length).toBe(2);

		// Initial state: "1" and "$:/mumble" selected
		expect(selectedFlags(select.children[0])).toEqual([true,false]);
		expect(selectedFlags(select.children[1])).toEqual([false,true]);

		wiki.addTiddler({title: "Picks", mylist: "2 4"});
		refreshWidgetNode(widgetNode,wrapper,["Picks"]);
		expect(selectedFlags(select.children[0])).toEqual([false,true]);
		expect(selectedFlags(select.children[1])).toEqual([true,false]);
	});

	// https://github.com/TiddlyWiki/TiddlyWiki5/issues/10101
	describe("timestamp attribute",function() {

		var MODIFIED = "20240101000000000";

		// Render a select bound to the given field, point the <select> at the new
		// value and fire the change handler that render() registers as listener.
		function selectValue(wiki,widgetText,value) {
			var widgetNode = createWidgetNode(parseText(widgetText,wiki),wiki);
			var wrapper = renderWidgetNode(widgetNode);
			findSelectDom(wrapper).value = value;
			findSelectWidget(widgetNode).handleChangeEvent({});
			return widgetNode;
		}

		it("updates modified when the attribute is absent",function() {
			var wiki = $tw.test.wiki();
			wiki.addTiddlers([{title: "Status", myfield: "old", modified: MODIFIED}]);
			var before = wiki.getTiddler("Status").fields.modified;
			selectValue(wiki,"<$select tiddler='Status' field='myfield'><option value='new'>new</option></$select>","new");
			var tiddler = wiki.getTiddler("Status");
			expect(tiddler.fields.myfield).toBe("new");
			// The default is "yes", so the modification timestamp is refreshed.
			expect(tiddler.fields.modified).not.toEqual(before);
		});

		it("preserves modified when the attribute is no",function() {
			var wiki = $tw.test.wiki();
			wiki.addTiddlers([{title: "Status", myfield: "old", modified: MODIFIED}]);
			var before = wiki.getTiddler("Status").fields.modified;
			selectValue(wiki,"<$select tiddler='Status' field='myfield' timestamp='no'><option value='new'>new</option></$select>","new");
			var tiddler = wiki.getTiddler("Status");
			expect(tiddler.fields.myfield).toBe("new");
			expect(tiddler.fields.modified).toEqual(before);
		});

		it("leaves creator and created untouched for a new tiddler when the attribute is no",function() {
			var wiki = $tw.test.wiki();
			selectValue(wiki,"<$select tiddler='Fresh' field='myfield' timestamp='no'><option value='new'>new</option></$select>","new");
			var tiddler = wiki.getTiddler("Fresh");
			expect(tiddler.fields.myfield).toBe("new");
			expect(tiddler.fields.created).toBeUndefined();
			expect(tiddler.fields.creator).toBeUndefined();
		});

		it("still fires the actions attribute when the attribute is no",function() {
			var wiki = $tw.test.wiki();
			wiki.addTiddlers([{title: "Status", myfield: "old"}]);
			selectValue(wiki,
				"<$select tiddler='Status' field='myfield' timestamp='no' actions='<$action-setfield $tiddler=\"Log\" $field=\"text\" $value=\"fired\"/>'>" +
				"<option value='new'>new</option></$select>","new");
			expect(wiki.getTiddler("Log").fields.text).toBe("fired");
		});

		it("switches behaviour when the attribute changes on refresh",function() {
			var wiki = $tw.test.wiki();
			wiki.addTiddlers([
				{title: "Status", myfield: "old", modified: MODIFIED},
				{title: "Toggle", text: "no"}
			]);
			var before = wiki.getTiddler("Status").fields.modified;
			var widgetNode = selectValue(wiki,
				"<$select tiddler='Status' field='myfield' timestamp={{Toggle!!text}}>" +
				"<option value='a'>a</option><option value='b'>b</option></$select>","a");
			expect(wiki.getTiddler("Status").fields.modified).toEqual(before);
			// Flip the tiddler that drives the attribute, then refresh and select again.
			wiki.addTiddler({title: "Toggle", text: "yes"});
			wiki.addTiddlers([{title: "Status", myfield: "a", modified: MODIFIED}]);
			refreshWidgetNode(widgetNode,null,["Status","Toggle"]);
			var widget = findSelectWidget(widgetNode);
			widget.getSelectDomNode().value = "b";
			widget.handleChangeEvent({});
			var tiddler = wiki.getTiddler("Status");
			expect(tiddler.fields.myfield).toBe("b");
			expect(tiddler.fields.modified).not.toEqual(before);
		});

	});

});
