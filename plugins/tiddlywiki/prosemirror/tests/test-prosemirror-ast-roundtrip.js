/*\
title: test-prosemirror-ast-roundtrip.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the ProseMirror AST round-trip: wikitext → wiki AST → PM AST → wiki AST → wikitext.
Ensures content is not lost or corrupted when editing in the WYSIWYG editor.

\*/

if(!$tw.browser) {
	// These tests require the wikitext-serialize plugin which is available in both
	// browser and node environments, but the prosemirror AST converters should work in node too.
	describe("ProseMirror AST round-trip tests", () => {

		let wikiAstToProseMirrorAst, wikiAstFromProseMirrorAst, serializeWithPreservedSource, serializeProseMirrorNodes;
		try {
			wikiAstToProseMirrorAst = require("$:/plugins/tiddlywiki/prosemirror/ast/to-prosemirror.js").to;
			wikiAstFromProseMirrorAst = require("$:/plugins/tiddlywiki/prosemirror/ast/from-prosemirror.js").from;
			serializeWithPreservedSource = require("$:/plugins/tiddlywiki/prosemirror/ast/source-preservation.js").serializeWithPreservedSource;
			serializeProseMirrorNodes = require("$:/plugins/tiddlywiki/prosemirror/ast/serialize-wikitext.js").serializeProseMirrorNodes;
		} catch(e) {
			// If running in node and prosemirror libs aren't available, skip
			return;
		}

		function roundTrip(wikitext) {
			const parseResult = $tw.wiki.parseText("text/vnd.tiddlywiki", wikitext);
			const wikiAst = parseResult.tree;
			const pmAst = wikiAstToProseMirrorAst(wikiAst, { sourceText: wikitext });
			// pmAst is a doc object; fromPM expects the doc's content array or the doc itself
			return serializeProseMirrorNodes(pmAst.content || [], { atDocumentStart: true }).trimEnd();
		}

		function parseWithSourceSafety(wikitext) {
			const wikiAst = $tw.wiki.parseText("text/vnd.tiddlywiki", wikitext, { preserveBlankLines: false }).tree;
			return wikiAstToProseMirrorAst(wikiAst, {
				sourceText: wikitext,
				sourceType: "text/vnd.tiddlywiki",
				wiki: $tw.wiki,
				preserveSource: true
			});
		}

		function serializeSourceSafeDoc(pmAst) {
			return serializeWithPreservedSource(pmAst, serializeProseMirrorNodes);
		}

		// --- Basic inline formatting ---

		it("should round-trip bold text", () => {
			expect(roundTrip("''bold text''")).toBe("''bold text''");
		});

		it("should round-trip italic text", () => {
			expect(roundTrip("//italic text//")).toBe("//italic text//");
		});

		it("should round-trip bold+italic text", () => {
			const input = "''//bold italic//''";
			const result = roundTrip(input);
			// Both orderings are acceptable
			expect(result === "''//bold italic//''" || result === "//''bold italic''//").toBe(true);
		});

		it("should round-trip underline text", () => {
			expect(roundTrip("__underlined__")).toBe("__underlined__");
		});

		it("should round-trip strikethrough text", () => {
			expect(roundTrip("~~strikethrough~~")).toBe("~~strikethrough~~");
		});

		it("should round-trip superscript text", () => {
			expect(roundTrip("^^superscript^^")).toBe("^^superscript^^");
		});

		it("should round-trip subscript text", () => {
			expect(roundTrip(",,subscript,,")).toBe(",,subscript,,");
		});

		it("should round-trip inline code", () => {
			expect(roundTrip("`code`")).toBe("`code`");
		});

		// --- Headings ---

		it("should round-trip heading levels 1-6", () => {
			for(let i = 1; i <= 6; i++) {
				let prefix = "";
				for(let j = 0; j < i; j++) prefix += "!";
				const input = prefix + " Heading " + i;
				expect(roundTrip(input)).toBe(input);
			}
		});

		// --- Lists ---

		it("should round-trip bullet list", () => {
			const input = "* Item 1\n* Item 2\n* Item 3";
			expect(roundTrip(input)).toBe(input);
		});

		it("should round-trip ordered list", () => {
			const input = "# Item 1\n# Item 2\n# Item 3";
			expect(roundTrip(input)).toBe(input);
		});

		// --- Code blocks ---

		it("should round-trip code block", () => {
			const input = "```\nvar x = 1;\nconsole.log(x);\n```";
			const result = roundTrip(input);
			// Code block content should be preserved
			expect(result).toContain("var x = 1;");
			expect(result).toContain("console.log(x);");
		});

		it("should convert empty code blocks without empty text nodes", () => {
			const input = "```\n\n```";
			const parseResult = $tw.wiki.parseText("text/vnd.tiddlywiki", input);
			const pmAst = wikiAstToProseMirrorAst(parseResult.tree, { sourceText: input });
			const codeBlock = pmAst.content && pmAst.content[0];

			expect(codeBlock.type).toBe("code_block");
			expect(codeBlock.content).toBeUndefined();
			expect(roundTrip(input)).toContain("```");
		});

		// --- Block elements ---

		it("should round-trip hard line breaks block", () => {
			const input = '"""\nThis is some text\nThat is set like\nIt is a Poem\n"""';
			const result = roundTrip(input);
			expect(result).toContain('"""');
			expect(result).toContain("This is some text");
			expect(result).toContain("That is set like");
		});

		it("should round-trip typed block", () => {
			const input = '$$$application/javascript\nconsole.log("test");\n$$$';
			const result = roundTrip(input);
			expect(result).toContain("$$$application/javascript");
			expect(result).toContain('console.log("test");');
			expect(result).toContain("$$$");
		});

		it("should round-trip horizontal rule", () => {
			const input = "text above\n\n---\n\ntext below";
			const result = roundTrip(input);
			expect(result).toContain("---");
		});

		it("should round-trip blockquote", () => {
			const input = "<<<\nquoted text\n<<<";
			const result = roundTrip(input);
			expect(result).toContain("quoted text");
		});

		it("should round-trip blockquote with cite", () => {
			const input = "<<<\nquoted text\n<<<citation source";
			const result = roundTrip(input);
			expect(result).toContain("quoted text");
			expect(result).toContain("citation source");
		});

		it("should round-trip blockquote classes", () => {
			const input = "<<<.myClass.another-class\nquoted text\n<<< Somebody";
			const result = roundTrip(input);
			expect(result).toContain("<<<.myClass.another-class");
			expect(result).toContain("<<< Somebody");
		});

		// --- Links ---

		it("should round-trip internal link", () => {
			const input = "Click [[here|MyTiddler]] to go";
			const result = roundTrip(input);
			expect(result).toContain("[[here|MyTiddler]]");
		});

		it("should round-trip external link", () => {
			const input = "Visit [ext[example|https://example.com]]";
			const result = roundTrip(input);
			expect(result).toContain("https://example.com");
		});

		it("should preserve an inline transclusion as an editable paragraph atom", () => {
			const input = "Before {{Target}} after";
			const pmAst = parseWithSourceSafety(input);
			expect(pmAst.content.length).toBe(1);
			expect(pmAst.content[0].type).toBe("paragraph");
			expect(pmAst.content[0].content.map((node) => node.type)).toEqual([
				"text", "opaque_inline", "text"
			]);
			expect(pmAst.content[0].content[1].attrs.rawText).toBe("{{Target}}");
			expect(serializeSourceSafeDoc(pmAst)).toBe(input);
		});

		// --- Images ---

		it("should round-trip image shortcut", () => {
			const input = "[img[myimage.png]]";
			const result = roundTrip(input);
			expect(result).toContain("myimage.png");
		});

		// --- Macros / Widgets ---

		it("should round-trip simple macro call", () => {
			const input = "<<myMacro>>";
			const result = roundTrip(input);
			expect(result).toContain("myMacro");
		});

		it("should round-trip macro call with parameters", () => {
			const input = '<<myMacro "param1" key:"value">>';
			const result = roundTrip(input);
			expect(result).toContain("myMacro");
		});

		it("keeps original parameter delimiters in the block source editor", () => {
			const input = "<<myMacro  'param1' key:[[two words]]>>";
			const tree = $tw.wiki.parseText("text/vnd.tiddlywiki",input).tree;
			const doc = wikiAstToProseMirrorAst(tree,{ sourceText: input });
			expect(doc.content[0].content[0].text).toBe(input);
		});

		it("should round-trip macro with positional filter argument", () => {
			const input = '<<list-links "[tag[task]sort[title]]">>';
			const result = roundTrip(input);
			expect(result).toBe('<<list-links "[tag[task]sort[title]]">>');
		});

		it("should preserve custom parse nodes that use node start/end offsets", () => {
			const input = "[% ] Modern task one\n[%x] Modern task two";
			const customNode = {
				type: "pmtest-modern-task-list",
				start: 0,
				end: input.length,
				attributes: {
					renderLabel: { type: "string", value: "Modern custom syntax preserved" }
				},
				children: []
			};
			const pmAst = wikiAstToProseMirrorAst([customNode], { sourceText: input });
			expect(pmAst.content[0].type).toBe("opaque_block");
			expect(pmAst.content[0].attrs.rawText).toBe(input);
			const restored = wikiAstFromProseMirrorAst(pmAst);
			expect($tw.utils.serializeWikitextParseTree(restored).trimEnd()).toBe(input);
		});

		it("should keep invalid angle-bracket text as editable paragraphs", () => {
			const input = "HTTP_PROXY=\"http://127.0.0.1:<mixed 端口>\"\nHTTPS_PROXY=\"http://127.0.0.1:<mixed 端口>\"\nALL_PROXY=\"socks5h://127.0.0.1:<mixed 端口>\"\nNO_PROXY=\"localhost,127.0.0.1,::1\"";
			const parseResult = $tw.wiki.parseText("text/vnd.tiddlywiki", input, { preserveBlankLines: true });
			const pmAst = wikiAstToProseMirrorAst(parseResult.tree, { sourceText: input });
			expect(JSON.stringify(pmAst)).not.toContain("opaque_block");
			expect(pmAst.content.length).toBe(1);
			expect(pmAst.content[0].content[0].text).toBe(input);
			expect(roundTrip(input)).toBe(input);
		});

		it("should preserve custom parse nodes that store source offsets in attributes", () => {
			const input = "[@ ] Legacy task one\n[@x] Legacy task two";
			const customNode = {
				type: "pmtest-legacy-task-list",
				attributes: {
					renderLabel: { type: "string", value: "Legacy custom syntax preserved" },
					listStartPos: { type: "string", value: "0" },
					listStopPos: { type: "string", value: String(input.length) }
				},
				children: []
			};
			const pmAst = wikiAstToProseMirrorAst([customNode], { sourceText: input });
			expect(pmAst.content[0].type).toBe("opaque_block");
			expect(pmAst.content[0].attrs.rawText).toBe(input);
			const restored = wikiAstFromProseMirrorAst(pmAst);
			expect($tw.utils.serializeWikitextParseTree(restored).trimEnd()).toBe(input);
		});

		// --- Pragmas ---

		it("should preserve \\define pragma", () => {
			const input = "\\define myMacro()\nHello World\n\\end\n\nBody text";
			const result = roundTrip(input);
			expect(result).toContain("\\define");
			expect(result).toContain("myMacro");
			expect(result).toContain("Body text");
		});

		it("should preserve \\procedure pragma", () => {
			const input = "\\procedure myProc(param1)\nProcedure body\n\\end\n\nContent after";
			const result = roundTrip(input);
			expect(result).toContain("\\procedure");
			expect(result).toContain("myProc");
			expect(result).toContain("Content after");
		});

		it("should preserve \\import pragma", () => {
			const input = "\\import [tag[macros]]\n\nBody text here";
			const result = roundTrip(input);
			expect(result).toContain("\\import");
			expect(result).toContain("[tag[macros]]");
			expect(result).toContain("Body text here");
		});

		// --- Table round-trip ---

		it("should round-trip a simple table", () => {
			const input = "|!Header 1|!Header 2|\n|Cell 1|Cell 2|\n";
			const result = roundTrip(input);
			expect(result).toContain("|!Header 1|!Header 2|");
			expect(result).toContain("|Cell 1|Cell 2|");
		});

		it("should round-trip a table with mixed content", () => {
			const input = "|!Header 1|!Header 2|\n|Cell 1|Cell 2|\n\nAfter table";
			const result = roundTrip(input);
			// Table content should not be lost
			expect(result).toContain("Header 1");
			expect(result).toContain("Cell 1");
			expect(result).toContain("After table");
		});

		it("should round-trip a table with only data cells", () => {
			const input = "|A|B|\n|C|D|\n";
			const result = roundTrip(input);
			expect(result).toContain("|A|B|");
			expect(result).toContain("|C|D|");
		});

		it("should round-trip a single-row table", () => {
			const input = "|!Solo Header|\n";
			const result = roundTrip(input);
			expect(result).toContain("|!Solo Header|");
		});

		// --- Mixed content ---

		it("should handle mixed content without data loss", () => {
			const input = "! Heading\n\nNormal paragraph with ''bold'' and //italic//.\n\n* List item 1\n* List item 2\n\n---\n\nEnd.";
			const result = roundTrip(input);
			expect(result).toContain("Heading");
			expect(result).toContain("bold");
			expect(result).toContain("italic");
			expect(result).toContain("List item");
			expect(result).toContain("---");
			expect(result).toContain("End.");
		});

		// --- Empty and edge cases ---

		it("should handle empty document", () => {
			const result = roundTrip("");
			// Should produce at least an empty string or whitespace
			expect(typeof result).toBe("string");
		});

		it("should handle plain text without formatting", () => {
			expect(roundTrip("Just plain text.")).toBe("Just plain text.");
		});

		// --- Pragma edge cases ---

		it("should not duplicate body text after \\define", () => {
			const input = "\\define myMacro()\nHello World\n\\end\n\nBody text";
			const result = roundTrip(input);
			// Body text should appear exactly once
			const count = result.split("Body text").length - 1;
			expect(count).toBe(1);
		});

		it("should not duplicate body text after \\procedure", () => {
			const input = "\\procedure myProc(param1)\nProcedure body\n\\end\n\nContent after";
			const result = roundTrip(input);
			const count = result.split("Content after").length - 1;
			expect(count).toBe(1);
		});

		it("should preserve multiple pragmas", () => {
			const input = "\\define foo()\nfoo body\n\\end\n\\define bar()\nbar body\n\\end\n\nMain content";
			const result = roundTrip(input);
			expect(result).toContain("foo");
			expect(result).toContain("bar");
			expect(result).toContain("Main content");
			// Ensure content isn't duplicated
			const count = result.split("Main content").length - 1;
			expect(count).toBe(1);
		});

		// --- Entity round-trip ---

		it("should preserve content with en-dash entity", () => {
			const input = "Pages 10&ndash;20";
			const result = roundTrip(input);
			// The en-dash should be preserved (either as entity or as unicode char)
			expect(result.length).toBeGreaterThan(5);
		});

		// --- Transclusion preservation ---

		it("should preserve tiddler transclusion", () => {
			const input = "{{MyTiddler}}";
			const result = roundTrip(input);
			expect(result).toContain("MyTiddler");
		});

		it("should preserve template transclusion", () => {
			const input = "{{||MyTemplate}}";
			const result = roundTrip(input);
			expect(result).toContain("MyTemplate");
		});

		// --- Hard break (Shift-Enter) ---

		it("should round-trip hard break (line break within paragraph)", () => {
			const input = "Line one\nLine two";
			const result = roundTrip(input);
			// Hard break or soft newline should be preserved
			expect(result).toContain("Line one");
			expect(result).toContain("Line two");
		});

		// --- Nested formatting ---

		it("should round-trip bold within list item", () => {
			const input = "* Item with ''bold'' text\n* Normal item";
			const result = roundTrip(input);
			expect(result).toContain("bold");
			expect(result).toContain("Normal item");
		});

		it("should round-trip link within heading", () => {
			const input = "! Heading with [[link|target]]";
			const result = roundTrip(input);
			expect(result).toContain("Heading");
			expect(result).toContain("link");
		});

		// --- Multiple paragraphs ---

		it("should preserve multiple paragraphs separated by blank lines", () => {
			const input = "First paragraph.\n\nSecond paragraph.\n\nThird paragraph.";
			const result = roundTrip(input);
			expect(result).toContain("First paragraph.");
			expect(result).toContain("Second paragraph.");
			expect(result).toContain("Third paragraph.");
		});

		// --- Nested lists ---

		it("should round-trip nested bullet lists", () => {
			const input = "* Item 1\n** Sub-item 1\n** Sub-item 2\n* Item 2";
			const result = roundTrip(input);
			expect(result).toContain("Item 1");
			expect(result).toContain("Sub-item 1");
			expect(result).toContain("Item 2");
		});

		// --- Mixed list types ---

		it("should round-trip mixed list types", () => {
			const input = "* Bullet\n# Number";
			const result = roundTrip(input);
			expect(result).toContain("Bullet");
			expect(result).toContain("Number");
		});

		// --- Inline code within formatted text ---

		it("should round-trip inline code", () => {
			const input = "Use `console.log()` for debugging";
			const result = roundTrip(input);
			expect(result).toContain("console.log()");
		});

		// --- Widget/transclusion edge cases ---

		it("should preserve widget with $ prefix", () => {
			const input = "<$list filter=\"[tag[test]]\">\nContent\n</$list>";
			const result = roundTrip(input);
			expect(result).toContain("$list");
			expect(result).toContain("tag[test]");
		});

		it("should preserve filter transclusion", () => {
			const input = "{{{ [tag[task]] }}}";
			const result = roundTrip(input);
			expect(result).toContain("tag[task]");
		});

		// --- Extreme edge cases ---

		it("should handle document with only whitespace", () => {
			const result = roundTrip("   ");
			expect(typeof result).toBe("string");
		});

		it("should handle single character document", () => {
			expect(roundTrip("x")).toBe("x");
		});

		it("should preserve special characters in text", () => {
			const input = "Text with <angle> & \"quotes\" and 'apostrophes'";
			const result = roundTrip(input);
			expect(result).toContain("angle");
			expect(result).toContain("quotes");
		});

		// --- Definition lists ---

		it("should round-trip definition list", () => {
			const input = "; Term\n: Definition";
			const result = roundTrip(input);
			expect(result).toContain("Term");
			expect(result).toContain("Definition");
		});

		it("should round-trip multiple definition pairs", () => {
			const input = "; Apple\n: A fruit\n; Banana\n: Another fruit";
			const result = roundTrip(input);
			expect(result).toContain("Apple");
			expect(result).toContain("A fruit");
			expect(result).toContain("Banana");
			expect(result).toContain("Another fruit");
		});

		// --- Source-preserving visual safety gate ---

		it("should preserve an unchanged document byte-for-byte", () => {
			[
				"First paragraph.\n\n''bold'' &nbsp; text\n",
				"",
				"   \n\t\n"
			].forEach((input) => {
				const pmAst = parseWithSourceSafety(input);
				expect(serializeSourceSafeDoc(pmAst)).toBe(input);
			});
		});

		it("should represent source whitespace gaps as visual empty paragraphs", () => {
			const input = "A\n\n\n\nB";
			const pmAst = parseWithSourceSafety(input);
			expect(pmAst.content.map((node) => node.type)).toEqual([
				"paragraph", "paragraph", "paragraph", "paragraph"
			]);
			expect(serializeSourceSafeDoc(pmAst)).toBe(input);
		});

		it("keeps inline breaks distinct from extra blank lines when both use br elements", () => {
			const input = "A<br>B\n\n\nC";
			const tree = $tw.wiki.parseText("text/vnd.tiddlywiki", input, { preserveBlankLines: true }).tree;
			expect(tree[0].children[1]).toEqual(jasmine.objectContaining({ tag: "br", rule: "html" }));
			expect(tree[1]).toEqual(jasmine.objectContaining({ tag: "br", rule: "blankline" }));
			const doc = wikiAstToProseMirrorAst(tree, { sourceText: input });
			expect(doc.content.map((node) => node.type)).toEqual(["paragraph", "paragraph", "paragraph"]);
			expect(doc.content[0].content[1].type).toBe("hard_break");
			expect(serializeProseMirrorNodes(doc.content, { atDocumentStart: true })).toBe(input);
			const editable = parseWithSourceSafety(input);
			editable.content[2].content[0].text = "Changed";
			expect(serializeSourceSafeDoc(editable)).toBe("A<br>B\n\n\nChanged");
		});

		it("should make lossy syntax an opaque source block", () => {
			const unsafeCases = [
				"|caption|c\n|table-class|k\n|A|B|",
				"[all[tiddlers]prefix[$]!prefix[$:/plugins]!prefix[$:/config]]"
			];
			unsafeCases.forEach((input) => {
				const pmAst = parseWithSourceSafety(input);
				expect(pmAst.content.length).toBe(1);
				expect(pmAst.content[0].type).toBe("opaque_block");
				expect(pmAst.content[0].attrs.rawText).toBe(input);
				expect(serializeSourceSafeDoc(pmAst)).toBe(input);
			});
		});

		it("should edit a safe segment without rewriting an unsafe neighbour", () => {
			const unsafeTable = "|caption|c\n|table-class|k\n|A|B|";
			const input = "Original paragraph.\n\n" + unsafeTable;
			const pmAst = parseWithSourceSafety(input);
			expect(pmAst.content.map((node) => node.type)).toEqual(["paragraph", "opaque_block"]);

			pmAst.content[0].content[0].text = "Changed paragraph.";
			const output = serializeSourceSafeDoc(pmAst);
			expect(output).toContain("Changed paragraph.");
			expect(output).toContain(unsafeTable);
			expect(output.split(unsafeTable).length - 1).toBe(1);
		});

		it("should retain source for unchanged members of a multi-node group", () => {
			const input = "* one\n* two";
			const pmAst = parseWithSourceSafety(input);
			expect(pmAst.content.length).toBeGreaterThan(1);
			expect(serializeSourceSafeDoc(pmAst)).toBe(input);
		});

		it("should allocate distinct source groups for independent parses", () => {
			const first = parseWithSourceSafety("First paragraph.");
			const second = parseWithSourceSafety("Other paragraph");
			expect(first.content[0].attrs.twSourceGroup).not.toBe(second.content[0].attrs.twSourceGroup);
			const combined = {
				type: "doc",
				content: first.content.concat(second.content)
			};
			expect(serializeSourceSafeDoc(combined)).toBe("First paragraph.Other paragraph");
		});

		it("should invalidate source when a block is split", () => {
			const pmAst = parseWithSourceSafety("One two");
			const original = pmAst.content[0];
			pmAst.content = [
				Object.assign({}, original, { content: [{ type: "text", text: "One" }] }),
				Object.assign({}, original, { content: [{ type: "text", text: "Two" }] })
			];
			const output = serializeSourceSafeDoc(pmAst);
			expect(output).not.toContain("One two");
			expect(output.split("One").length - 1).toBe(1);
			expect(output.split("Two").length - 1).toBe(1);
		});

		it("should not restore a deleted member of a source group", () => {
			const pmAst = parseWithSourceSafety("* one\n* two");
			expect(pmAst.content.length).toBeGreaterThan(1);
			pmAst.content = pmAst.content.slice(1);
			const output = serializeSourceSafeDoc(pmAst);
			expect(output).not.toContain("one");
			expect(output).toContain("two");
		});

		it("should add canonical boundaries before newly inserted blocks", () => {
			const paragraphDoc = parseWithSourceSafety("Hello");
			paragraphDoc.content.push({
				type: "paragraph",
				content: [{ type: "text", text: "World" }]
			});
			expect(serializeSourceSafeDoc(paragraphDoc)).toBe("Hello\n\nWorld");

			const blankDoc = parseWithSourceSafety("Hello");
			blankDoc.content.push({ type: "paragraph" }, { type: "paragraph" });
			expect(serializeSourceSafeDoc(blankDoc)).toBe("Hello\n\n\n\n");
		});
	});
}
