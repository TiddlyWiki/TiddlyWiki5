/*\
title: $:/plugins/tiddlywiki/prosemirror/tests/test-table-save.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

describe("ProseMirror table save", () => {
	const EditorState = require("prosemirror-state").EditorState;
	const commands = require("$:/plugins/tiddlywiki/prosemirror/core/editor-commands.js");
	const shared = require("$:/plugins/tiddlywiki/prosemirror/core/editor-shared.js");
	const schema = require("$:/plugins/tiddlywiki/prosemirror/core/schema.js").buildSchema();

	function insertTable(parameters) {
		const view = {
			state: EditorState.create({schema}),
			dispatch(tr) { this.state = this.state.apply(tr); },
			focus() {}
		};
		const command = commands.createCommand("insert-table", parameters);
		expect(commands.executeEditorCommand({view, wiki: $tw.wiki}, command)).toBe(true);
		return view.state.doc;
	}

	function saveAndReopen(doc, expected) {
		doc.check();
		const source = shared.serializeDocJSON(doc.toJSON());
		expect(source).toBe(expected);
		const reopened = schema.nodeFromJSON(shared.parseWikiTextToDoc($tw.wiki, "text/vnd.tiddlywiki", source));
		reopened.check();
		expect(reopened.childCount).toBe(1);
		const table = reopened.firstChild;
		expect(table.type.name).toBe("table");
		expect(table.childCount).toBe(doc.firstChild.childCount);
		table.forEach((row, offset, index) => {
			const original = doc.firstChild.child(index);
			expect(row.childCount).toBe(original.childCount);
			row.forEach((cell, pos, column) => {
				expect(cell.type).toBe(original.child(column).type);
				expect(cell.textContent).toBe(original.child(column).textContent);
			});
		});
		expect(shared.serializeDocJSON(reopened.toJSON())).toBe(source);
	}

	it("keeps the default empty 3x3 table with headers", () => {
		saveAndReopen(insertTable({}), "|!|!|!|\n||||\n||||");
	});

	it("keeps an empty 2x2 table without headers", () => {
		saveAndReopen(insertTable({rows: 2, columns: 2, header: "no"}), "|||\n|||");
	});

	it("keeps empty neighbours and separates paragraphs and inline breaks within a row", () => {
		const json = insertTable({rows: 2, columns: 2}).toJSON();
		const rows = json.content[0].content;
		rows[0].content[0].content[0].content = [{type: "text", text: "Title"}];
		rows[1].content[1].content = [
			{type: "paragraph", content: [{type: "text", text: "A"}, {type: "hard_break"}, {type: "text", text: "B"}]},
			{type: "paragraph"},
			{type: "paragraph", content: [{type: "text", text: "C"}]}
		];
		saveAndReopen(schema.nodeFromJSON(json), "|!Title|!|\n||A<br>B<br><br>C|");
	});
});
