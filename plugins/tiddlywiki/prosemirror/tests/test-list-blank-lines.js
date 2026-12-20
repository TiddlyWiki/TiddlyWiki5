/*\
title: test-prosemirror-list-blank-lines.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

describe("ProseMirror list blank lines", () => {
	const shared = require("$:/plugins/tiddlywiki/prosemirror/core/editor-shared.js");
	const schema = require("$:/plugins/tiddlywiki/prosemirror/core/schema.js").buildSchema();
	const { EditorState, TextSelection } = require("prosemirror-state");
	const { createIndentListCommand, createDedentListCommand, createSplitListCommand } = require("prosemirror-flat-list");

	function parse(input) {
		const doc = schema.nodeFromJSON(shared.parseWikiTextToDoc($tw.wiki,"text/vnd.tiddlywiki",input));
		doc.check();
		expect(shared.serializeDocJSON(doc.toJSON())).toBe(input);
		return doc;
	}

	["*", "#"].forEach((marker) => {
		it("keeps separated and adjacent " + marker + " items editable", () => {
			const input = marker + " One\n\n" + marker + " Two\n" + marker + " Three";
			const doc = parse(input);
			expect(doc.childCount).toBe(3);
			doc.forEach((node,offset,index) => {
				expect(node.type.name).toBe("list");
				expect(node.attrs.blankLineBefore).toBe(index === 1);
			});
			const pos = doc.firstChild.nodeSize + 2;
			const edited = EditorState.create({doc}).tr.insertText("Changed",pos,pos + 3).doc;
			expect(shared.serializeDocJSON(edited.toJSON())).toBe(input.replace("Two","Changed"));
		});

		it("keeps compact " + marker + " items compact when splitting an item", () => {
			const input = marker + " First\n" + marker + " Second";
			const doc = parse(input);
			let state = EditorState.create({doc, selection: TextSelection.create(doc,4)});
			const dispatch = (tr) => { state = state.apply(tr); };
			expect(createSplitListCommand()(state,dispatch)).toBe(true);
			expect(shared.serializeDocJSON(state.doc.toJSON())).toBe(marker + " Fi\n" + marker + " rst\n" + marker + " Second");
		});

		it("keeps an existing blank line between " + marker + " items when splitting an item", () => {
			const input = marker + " First\n\n" + marker + " Second";
			const doc = parse(input);
			let state = EditorState.create({doc, selection: TextSelection.create(doc,4)});
			const dispatch = (tr) => { state = state.apply(tr); };
			expect(createSplitListCommand()(state,dispatch)).toBe(true);
			expect(shared.serializeDocJSON(state.doc.toJSON())).toBe(marker + " Fi\n" + marker + " rst\n\n" + marker + " Second");
		});
	});

	it("keeps nested separators independent of the parent when editing", () => {
		const input = "* One\n\n* Two\n** Three\n\n** Four\n* Five";
		const doc = parse(input);
		const edited = EditorState.create({doc}).tr.insertText("New ",2).doc;
		expect(shared.serializeDocJSON(edited.toJSON())).toBe(input.replace("One","New One"));
	});

	it("preserves the original ending when editing a row of the final list", () => {
		for(const ending of["","\n","\n\n"]) {
			const input = "* ~TiddlyWiki stores data\n\n* More" + ending;
			const doc = parse(input);
			const edited = EditorState.create({doc}).tr.insertText("New ",2).doc;
			expect(shared.serializeDocJSON(edited.toJSON())).toBe(input.replace("* ~","* New ~"));
		}
	});

	["\n", "\n\n"].forEach((separator) => {
		it("saves the original " + separator.length + "-newline gap after indenting the middle item", () => {
			const input = "Before\n\n* One\n\n* Two" + separator + "* Three\n\nAfter";
			const doc = parse(input);
			const pos = doc.firstChild.nodeSize + doc.child(1).nodeSize + 2;
			let state = EditorState.create({doc, selection: TextSelection.create(doc,pos)});
			const dispatch = (tr) => { state = state.apply(tr); };
			expect(createIndentListCommand()(state,dispatch)).toBe(true);
			const saved = shared.serializeDocJSON(state.doc.toJSON());
			expect(saved).toBe(input.replace("* Two","** Two"));
			parse(saved);
			expect(createDedentListCommand()(state,dispatch)).toBe(true);
			expect(shared.serializeDocJSON(state.doc.toJSON())).toBe(input);
		});
	});

	it("does not restore a deleted middle row or introduce a blank line", () => {
		const doc = parse("# One\n\n# Two\n# Three");
		const start = doc.firstChild.nodeSize;
		const edited = EditorState.create({doc}).tr.delete(start,start + doc.child(1).nodeSize).doc;
		expect(shared.serializeDocJSON(edited.toJSON())).toBe("# One\n# Three");
	});

	it("keeps the separator with the item through indent and dedent", () => {
		const input = "* One\n\n* Two";
		const doc = parse(input);
		let state = EditorState.create({doc, selection: TextSelection.create(doc,doc.firstChild.nodeSize + 2)});
		const dispatch = (tr) => { state = state.apply(tr); };
		expect(createIndentListCommand()(state,dispatch)).toBe(true);
		const nested = "* One\n\n** Two";
		expect(shared.serializeDocJSON(state.doc.toJSON())).toBe(nested);
		expect(parse(nested).firstChild.lastChild.attrs.blankLineBefore).toBe(true);
		expect(createDedentListCommand()(state,dispatch)).toBe(true);
		expect(shared.serializeDocJSON(state.doc.toJSON())).toBe(input);
	});
});
