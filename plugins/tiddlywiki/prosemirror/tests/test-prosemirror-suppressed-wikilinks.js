/*\
title: test-prosemirror-suppressed-wikilinks.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

describe("ProseMirror suppressed WikiLinks", () => {
	const shared = require("$:/plugins/tiddlywiki/prosemirror/core/editor-shared.js");
	const schema = require("$:/plugins/tiddlywiki/prosemirror/core/schema.js").buildSchema();
	const InlineSourceNodeView = require("$:/plugins/tiddlywiki/prosemirror/blocks/inline-source/nodeview.js").InlineSourceNodeView;
	const EditorState = require("prosemirror-state").EditorState;

	function parse(source) {
		const doc = schema.nodeFromJSON(shared.parseWikiTextToDoc($tw.wiki,"text/vnd.tiddlywiki",source));
		doc.check();
		expect(shared.serializeDocJSON(doc.toJSON())).toBe(source);
		return doc;
	}

	["", "* "].forEach((prefix) => {
		const source = prefix + "Choose how to get started quickly with ~TiddlyWiki.";
		it("keeps suppression when editing both sides of " + source, () => {
			const doc = parse(source);
			expect(doc.firstChild.type.name).toBe(prefix ? "list" : "paragraph");
			const paragraph = prefix ? doc.firstChild.firstChild : doc.firstChild;
			expect(paragraph.type.name).toBe("paragraph");
			expect(paragraph.childCount).toBe(3);
			const word = paragraph.child(1);
			expect(word.type.name).toBe("opaque_inline");
			expect(word.attrs.rawText).toBe("~TiddlyWiki");
			const view = new InlineSourceNodeView(word,{dom: {ownerDocument: $tw.fakeDocument}});
			try {
				expect(view.dom.textContent).toBe("TiddlyWiki");
			} finally{
				view.destroy();
			}
			const start = prefix ? 2 : 1;
			const tr = EditorState.create({doc: doc}).tr;
			tr.insertText(" today",start + paragraph.content.size - 1);
			tr.insertText("Now choose",start,start + "Choose".length);
			const output = shared.serializeDocJSON(tr.doc.toJSON());
			expect(output).toBe(prefix + "Now choose how to get started quickly with ~TiddlyWiki today.");
			const reopened = parse(output);
			expect((prefix ? reopened.firstChild.firstChild : reopened.firstChild).child(1).attrs.rawText).toBe("~TiddlyWiki");
		});
	});

	it("leaves literal tildes and malformed links editable", () => {
		const source = "Before ~notalink and ~[[unfinished";
		const paragraph = parse(source).firstChild;
		expect(paragraph.type.name).toBe("paragraph");
		expect(paragraph.textContent).toBe(source);
	});
});
