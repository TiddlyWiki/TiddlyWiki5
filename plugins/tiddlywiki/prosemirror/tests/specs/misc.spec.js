"use strict";

const { test, expect } = require("@playwright/test");
const { setupProseMirrorTest, clearEditor } = require("../helpers.js");

// ─────────────────────────────────────────────────────────────────────────────
// Find & Replace
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Find & Replace", () => {
	test("should open find panel with Ctrl+F", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "hello world hello" });
		await editor.press("Control+f");
		await page.waitForTimeout(200);
		await expect(page.locator(".tc-prosemirror-find-replace-panel")).toBeVisible();
	});

	test("should highlight search matches", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "hello world hello planet hello" });
		await editor.press("Control+f");
		await page.waitForTimeout(200);
		await page.locator(".tc-prosemirror-find-input").fill("hello");
		await page.waitForTimeout(200);
		await expect(editor.locator(".tc-prosemirror-find-match, .tc-prosemirror-find-current")).toHaveCount(3);
	});

	test("should replace single match", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "foo bar foo baz" });
		await editor.press("Control+f");
		await page.waitForTimeout(200);
		await page.locator(".tc-prosemirror-find-input").fill("foo");
		await page.waitForTimeout(200);
		const replacement = page.locator(".tc-prosemirror-replace-input");
		await replacement.fill("qux");
		const accepted = await replacement.evaluate((input) => [{ isComposing: true }, { keyCode: 229 }].map((flags) => input.dispatchEvent(new KeyboardEvent("keydown", Object.assign({ key: "Enter", bubbles: true, cancelable: true }, flags)))
		));
		expect(accepted).toEqual([true, true]);
		await expect(editor).toHaveText("foo bar foo baz");
		await page.locator(".tc-prosemirror-find-replace-row").nth(1).locator("button").first().click();
		await page.waitForTimeout(200);
		await expect(editor).toContainText("qux");
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Autocomplete
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Autocomplete", () => {
	test("should show autocomplete dropdown on [[ trigger", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "" });
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("[[");
		await page.waitForTimeout(300);
		await expect(page.locator(".tc-prosemirror-autocomplete")).toBeVisible();
	});

	test("should close autocomplete on Escape", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "" });
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("[[");
		await page.waitForTimeout(300);
		const dropdown = page.locator(".tc-prosemirror-autocomplete");
		await expect(dropdown).toBeVisible();
		await editor.press("Escape");
		await page.waitForTimeout(200);
		await expect(dropdown).not.toBeVisible();
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Wikitext Inline Input Rules
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Wikitext Inline Input Rules", () => {
	test("should convert [[TiddlerTitle]] to a link mark on typing ]]]", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "" });
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("Visit [[MyTarget]] now");
		await page.waitForTimeout(200);
		const link = editor.locator("a");
		await expect(link).toHaveCount(1);
		await expect(link).toContainText("MyTarget");
		await expect(link).toHaveAttribute("data-tw-href", "MyTarget");
		await expect(editor).not.toContainText("[[MyTarget]]");
	});

	test("should convert [[Display|Target]] to a link mark with correct href", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "" });
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("Click [[here|MyTiddler]] now");
		await page.waitForTimeout(200);
		const link = editor.locator("a");
		await expect(link).toHaveCount(1);
		await expect(link).toContainText("here");
		await expect(link).toHaveAttribute("data-tw-href", "MyTiddler");
		await expect(editor).not.toContainText("[[here|MyTiddler]]");
	});

	test("should convert ''bold'' to strong mark", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "" });
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("Some ''bold text'' here");
		await page.waitForTimeout(200);
		await expect(editor.locator("strong")).toHaveCount(1);
		await expect(editor.locator("strong")).toContainText("bold text");
		await expect(editor).not.toContainText("''bold text''");
	});

	test("should convert //italic// to em mark without trapping input in the slash menu", async ({ page }) => {
		const editor = await setupProseMirrorTest(page,"ItalicSlashEscape",{
			initialText: "", useReadmeTiddler: false
		});
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("Some //italic text// here");
		await page.waitForTimeout(200);
		await expect(editor.locator("em")).toHaveCount(1);
		await expect(editor.locator("em")).toContainText("italic text");
		await expect(editor).not.toContainText("//italic text//");
		await expect(page.locator(".tc-editor-command-menu:visible")).toHaveCount(0);
		await expect.poll(() => page.evaluate(() => $tw.wiki.getTiddlerText("ItalicSlashEscape"))).toBe("Some //italic text// here");
	});

	test("should convert `code` to code mark", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "" });
		await clearEditor(editor);
		await editor.click();
		await editor.pressSequentially("Some `inline code` here");
		await page.waitForTimeout(200);
		await expect(editor.locator("code")).toHaveCount(1);
		await expect(editor.locator("code")).toContainText("inline code");
		await expect(editor).not.toContainText("`inline code`");
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Link Tooltip
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Link Tooltip", () => {
	test("should show tooltip with unlink button when cursor is inside a link", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "Visit [[MyTarget]] now" });
		await editor.locator("a").first().click();
		await page.waitForTimeout(500);
		const tooltip = page.locator(".tc-prosemirror-link-tooltip");
		await expect(tooltip).toBeVisible({ timeout: 5000 });
		expect(await tooltip.locator(".tc-prosemirror-link-tooltip-btn").count()).toBeGreaterThanOrEqual(2);
	});

	test("should edit link text from the tooltip", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "Visit [[Display|Target]] now" });
		const link = editor.locator("a").first();
		await link.click();
		await page.waitForTimeout(500);
		const tooltip = page.locator(".tc-prosemirror-link-tooltip");
		await expect(tooltip).toBeVisible({ timeout: 5000 });
		await tooltip.locator(".tc-prosemirror-link-tooltip-btn").nth(0).click();
		const textInput = tooltip.locator('input[data-tw-link-field="text"]');
		await expect(textInput).toBeVisible();
		await textInput.fill("NewDisplay");
		await tooltip.locator(".tc-prosemirror-link-tooltip-btn-ok").click();
		await page.waitForTimeout(300);
		await expect(editor.locator("a").first()).toContainText("NewDisplay");
		await expect(editor.locator("a").first()).toHaveAttribute("data-tw-href", "Target");
	});

	test("should style internal and external links differently", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "Visit [[InternalLinkTarget]] and [[TiddlyWiki|https://tiddlywiki.com]]",
			configTiddlers: [{ title: "InternalLinkTarget", text: "Example target" }]
		});
		const links = editor.locator("a[data-tw-href]");
		await expect(links).toHaveCount(2);
		await expect(links.nth(0)).toHaveClass(/tc-tiddlylink-resolves/);
		await expect(links.nth(0)).not.toHaveClass(/tc-tiddlylink-external/);
		await expect(links.nth(1)).toHaveClass(/tc-tiddlylink-external/);
	});
});

test.describe("ProseMirror Editor - Plain Text HTML-Like Content", () => {
	test("should keep proxy configuration placeholders as plain editable text", async ({ page }) => {
		const title = "ProxyPlainTextPlaceholders";
		const proxyText = "HTTP_PROXY=\"http://127.0.0.1:<mixed 端口>\"\nHTTPS_PROXY=\"http://127.0.0.1:<mixed 端口>\"\nALL_PROXY=\"socks5h://127.0.0.1:<mixed 端口>\"\nNO_PROXY=\"localhost,127.0.0.1,::1\"";
		const editor = await setupProseMirrorTest(page, title, {
			useReadmeTiddler: false,
			initialText: proxyText
		});

		await expect(editor).toContainText("HTTP_PROXY");
		await expect(editor.locator(".pm-nodeview-opaque")).toHaveCount(0);
		await page.waitForTimeout(500);
		const savedText = await page.evaluate((t) => $tw.wiki.getTiddlerText(t, ""), title);
		expect(savedText).toBe(proxyText);
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Initial wikilink rendering
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Initial Wikilink Rendering", () => {
	test("should render multiple initial wikilinks without freezing", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, "InitialMultipleWikilinks", {
			useReadmeTiddler: false,
			initialText: "!! 相关文档\n\n* [[编年史]]\n* [[古神森林]]"
		});
		const links = editor.locator("a[data-tw-href]");
		await expect(links).toHaveCount(2);
		await expect(links.first()).toHaveClass(/tc-tiddlylink/);
		await expect(editor).toContainText("编年史");
		await expect(editor).toContainText("古神森林");
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Static block rendering
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Static Block Rendering", () => {
	test("should render common block elements from wikitext", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "; Term\n: Definition\n\n<<<\nQuoted text\n<<<\n\n```\nconst x = 1;\n```\n\nAbove\n\n---\n\nBelow\n\n|!Header 1|!Header 2|\n|Cell 1|Cell 2|"
		});
		await expect(editor.locator("dl")).toHaveCount(1);
		await expect(editor.locator("dt")).toContainText("Term");
		await expect(editor.locator("dd")).toContainText("Definition");
		await expect(editor.locator("blockquote")).toContainText("Quoted text");
		await expect(editor.locator("pre code, pre").first()).toContainText("const x = 1;");
		await expect(editor.locator("hr")).toBeVisible();
		const table = editor.locator("table");
		await expect(table).toBeVisible();
		await expect(table).toContainText("Header 1");
		await expect(table).toContainText("Cell 1");
	});

	test("should keep empty code blocks editable", async ({ page }) => {
		const consoleErrors = [];
		page.on("console", (message) => {
			if(message.type() === "error") {
				consoleErrors.push(message.text());
			}
		});
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "```\n\n```"
		});

		await expect(editor).toBeVisible();
		await editor.click();
		await page.keyboard.type("after");

		expect(consoleErrors.some((message) => message.indexOf("Empty text nodes are not allowed") !== -1)).toBe(false);
		await expect(editor).toContainText("after");
	});

	test("should dissolve code blocks to opaque source", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "```\nconst port = 8080;\n```"
		});
		const codeBlock = editor.locator(".pm-nodeview-codeblock").first();
		await expect(codeBlock).toBeVisible({ timeout: 5000 });
		await expect(codeBlock.locator(".tc-prosemirror-block-placeholder")).toHaveCount(0);
		await codeBlock.hover();
		await codeBlock.locator(".pm-nodeview-btn-source").click({ force: true });
		const opaqueBlock = editor.locator(".pm-nodeview-opaque").first();
		await expect(opaqueBlock).toBeVisible({ timeout: 5000 });
		const textarea = opaqueBlock.locator("textarea.pm-nodeview-editor");
		await expect(textarea).toBeVisible({ timeout: 5000 });
		await expect(textarea).toBeFocused();
		await expect(textarea).toHaveValue(/const port = 8080;/);
		await page.keyboard.type("\nconst next = 9090;");
		await expect(textarea).toHaveValue(/const next = 9090;/);
	});

	test("should isolate every block nodeview failure behind editable source fallback", async ({ page }) => {
		await setupProseMirrorTest(page, null, { initialText: "" });
		const cases = [
			{ name: "image", expectedSource: "missing.png" },
			{ name: "pragma", expectedSource: "\\define test() broken" },
			{ name: "opaque", expectedSource: "@@broken" },
			{ name: "hardbreaks", expectedSource: "broken hard breaks" },
			{ name: "typed", expectedSource: "broken typed" },
			{ name: "widget", expectedSource: "<<now>>" }
		];
		const outcomes = await page.evaluate(() => {
			const schema = $tw.modules.execute("$:/plugins/tiddlywiki/prosemirror/core/schema.js").buildSchema();
			const createSafeNodeView = $tw.modules.execute("$:/plugins/tiddlywiki/prosemirror/blocks/safe-nodeview.js").createSafeNodeView;
			const host = document.createElement("div");
			document.body.appendChild(host);
			const doc = schema.nodes.doc.create(null, schema.nodes.paragraph.create());
			const fakeView = {
				dom: host,
				state: {
					schema,
					doc,
					tr: {
						replaceRangeWith: function() { return this; }
					}
				},
				dispatch: function() { this.dispatched = true; },
				dispatched: false
			};
			const nodeCases = [
				{ name: "image", node: schema.nodes.image.create({ src: "missing.png", twSource: "missing.png", twKind: "shortcut" }) },
				{ name: "pragma", node: schema.nodes.pragma_block.create({ rawText: "\\define test() broken", firstLine: "\\define test() broken" }) },
				{ name: "opaque", node: schema.nodes.opaque_block.create({ rawText: "@@broken", firstLine: "@@broken", parseTreeJson: null }) },
				{ name: "hardbreaks", node: schema.nodes.hard_line_breaks_block.create(null, schema.text("broken hard breaks")) },
				{ name: "typed", node: schema.nodes.typed_block.create({ rawText: "broken typed", parseType: "text/plain", renderType: null }) },
				{ name: "widget", node: schema.nodes.paragraph.create(null, schema.text("<<now>>")) }
			];
			return nodeCases.map((testCase) => {
				fakeView.dispatched = false;
				const nodeView = createSafeNodeView(() => { throw new Error("forced " + testCase.name); })(testCase.node, fakeView, () => 0);
				host.appendChild(nodeView.dom);
				const sourceText = nodeView.dom.querySelector(".pm-nodeview-error-source").textContent;
				nodeView.enterEditMode();
				const textarea = nodeView.dom.querySelector("textarea.pm-nodeview-editor");
				const editableValue = textarea && textarea.value;
				if(textarea) {
					textarea.value = sourceText + " fixed";
					nodeView.commitEdit();
				}
				return {
					name: testCase.name,
					sourceText,
					editableValue,
					dispatched: fakeView.dispatched
				};
			});
		});

		expect(outcomes).toHaveLength(cases.length);
		for(const testCase of cases) {
			const outcome = outcomes.find((item) => item.name === testCase.name);
			expect(outcome.sourceText).toBeTruthy();
			expect(outcome.editableValue).toBe(outcome.sourceText);
			expect(outcome.sourceText).toBe(testCase.expectedSource);
			expect(outcome.dispatched).toBe(true);
		}
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Table
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Table", () => {

	test("should insert table via slash menu", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "",
			configTiddlers: [{
				title: "$:/tests/prosemirror/actions/insert-table",
				"action-id": "insert-table",
				caption: "Insert table",
				category: "block-insert",
				tags: "$:/tags/ProseMirror/EditorAction"
			}]
		});
		await editor.click();
		await editor.press("Slash");
		const menu = page.locator(".tc-editor-command-menu:visible");
		await expect(menu).toBeVisible({ timeout: 5000 });
		await page.keyboard.type("table");
		await expect(menu.locator(".tc-editor-command-menu-item-label", { hasText: "Insert table" }).first()).toBeVisible({ timeout: 5000 });
		await menu.locator(".tc-editor-command-menu-item").filter({ hasText: "Insert table" }).first().click();
		await expect(editor.locator("table").first()).toBeVisible({ timeout: 5000 });
		const selectionInTable = await editor.evaluate((root) => {
			const selection = root.ownerDocument.getSelection();
			if(!selection || !selection.anchorNode) return false;
			const el = selection.anchorNode.nodeType === Node.ELEMENT_NODE
				? selection.anchorNode : selection.anchorNode.parentElement;
			return !!(el && el.closest("td,th"));
		});
		expect(selectionInTable).toBeTruthy();
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Pragma Blocks & Procedure Snippet
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Pragma Blocks", () => {
	test("should render \\procedure as pragma block", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "\\procedure myProc()\nHello\n\\end\n\nContent after"
		});
		await expect(editor.locator(".pm-nodeview-pragma, .pm-pragma-block").first()).toBeVisible();
		await expect(editor).toContainText("Content after");
	});

	test("should render \\define as pragma block", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, {
			initialText: "\\define myMacro()\nBody\n\\end\n\nAfter"
		});
		await expect(editor.locator(".pm-nodeview-pragma, .pm-pragma-block").first()).toBeVisible();
	});
});

// ─────────────────────────────────────────────────────────────────────────────
// Linkify (wrap-selection with [[ ]]) toolbar operation
// ─────────────────────────────────────────────────────────────────────────────
test.describe("ProseMirror Editor - Linkify toolbar wrap-selection", () => {

	/**
	 * Helper: select a text range within the ProseMirror editor and dispatch
	 * the same "tm-edit-text-operation" event the linkify toolbar button sends.
	 */
	/**
	 * Helper: select a text range and dispatch a bold wrap-selection event
	 * through handleEditTextOperation (same path as the toolbar button).
	 */
	async function wrapSelectionBold(page, editor, from, to) {
		return await page.evaluate(({ from, to }) => {
			function findAllEngines(widget) {
				const results = [];
				if(widget && widget.engine && widget.engine.view) results.push(widget.engine);
				if(widget && widget.children) {
					for(const child of widget.children) results.push.apply(results, findAllEngines(child));
				}
				return results;
			}
			const engine = findAllEngines($tw.rootWidget).find((e) => e.view);
			if(!engine || !engine.view) return { handled: false, error: "engine not found" };
			const state = engine.view.state;
			const TextSelection = $tw.modules.execute("prosemirror-state").TextSelection;
			try {
				engine.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
			} catch(e) {
				return { handled: false, error: "selection dispatch failed: " + e.message };
			}
			engine.view.focus();
			const event = {
				param: "wrap-selection",
				paramObject: { prefix: "''", suffix: "''", trimSelection: "yes" }
			};
			let handled;
			try {
				handled = engine.handleEditTextOperation(event);
			} catch(e) {
				return { handled: false, error: "handleEditTextOperation threw: " + e.message };
			}
			if(!handled) return { handled: false, error: "handleEditTextOperation returned false" };
			const doc = engine.view.state.doc;
			// Find all strong marks
			const strongMarks = [];
			doc.descendants((node, pos) => {
				if(node.isText) {
					const strongMark = node.marks.find((m) => m.type.name === "strong");
					if(strongMark) {
						strongMarks.push({
							text: node.text,
							from: pos,
							to: pos + node.nodeSize
						});
					}
				}
				return true;
			});
			return { handled: true, strongMarks: strongMarks };
		}, { from, to });
	}

	test("should be undoable after bold wrap-selection (toolbar path)", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "asdf", useReadmeTiddler: false });
		await page.waitForTimeout(300);

		// Apply bold to "sd" via toolbar path
		let result = await wrapSelectionBold(page, editor, 2, 4);
		expect(result.handled).toBe(true);
		expect(result.strongMarks.length).toBe(1);

		// Wait for save cycle
		await page.waitForTimeout(800);

		// Undo with Ctrl+Z
		await editor.press("Control+z");
		await page.waitForTimeout(400);

		// Check strong mark is gone
		result = await page.evaluate(() => {
			function findEngine() {
				function walk(w) {
					if(w && w.engine && w.engine.view) return w.engine;
					if(w && w.children) { for(const c of w.children) { const r = walk(c); if(r) return r; } }
					return null;
				}
				return walk($tw.rootWidget);
			}
			const engine = findEngine();
			if(!engine || !engine.view) return { error: "no engine" };
			const doc = engine.view.state.doc;
			let hasStrong = false;
			doc.descendants((node) => {
				if(node.isText && node.marks.some((m) => m.type.name === "strong")) hasStrong = true;
			});
			return { hasStrong: hasStrong, docText: doc.textContent };
		});
		expect(result.hasStrong).toBe(false);
		expect(result.docText).toBe("asdf");
	});

	async function wrapSelectionWithBrackets(page, editor, from, to) {
		return await page.evaluate(({ from, to }) => {
			function findAllEngines(widget) {
				const results = [];
				if(widget && widget.engine && widget.engine.view) results.push(widget.engine);
				if(widget && widget.children) {
					for(const child of widget.children) results.push.apply(results, findAllEngines(child));
				}
				return results;
			}
			const engine = findAllEngines($tw.rootWidget).find((e) => e.view);
			if(!engine || !engine.view) return { handled: false, error: "engine not found" };
			const state = engine.view.state;
			const TextSelection = $tw.modules.execute("prosemirror-state").TextSelection;
			try {
				engine.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
			} catch(e) {
				return { handled: false, error: "selection dispatch failed: " + e.message };
			}
			engine.view.focus();
			const event = {
				param: "wrap-selection",
				paramObject: { prefix: "[[", suffix: "]]", trimSelection: "yes" }
			};
			let handled;
			try {
				handled = engine.handleEditTextOperation(event);
			} catch(e) {
				return { handled: false, error: "handleEditTextOperation threw: " + e.message };
			}
			if(!handled) return { handled: false, error: "handleEditTextOperation returned false" };
			const doc = engine.view.state.doc;
			const result = { handled: true };
			const links = [];
			doc.descendants((node, pos) => {
				if(node.isText) {
					const linkMark = node.marks.find((m) => m.type.name === "link");
					if(linkMark) {
						links.push({
							text: node.text,
							href: linkMark.attrs.href,
							from: pos,
							to: pos + node.nodeSize
						});
					}
				}
				return true;
			});
			result.links = links;
			return result;
		}, { from, to });
	}

	test("should link only the selected text (not trailing characters)", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "asdf", useReadmeTiddler: false });
		await page.waitForTimeout(300);

		// In ProseMirror, the document is doc(paragraph("asdf")).
		// Characters start at position 1 (after paragraph opening token).
		// Position 1="a", 2="s", 3="d", 4="f".
		// To select "sd" we need positions 2 to 4 (textBetween excludes the end pos).
		const result = await wrapSelectionWithBrackets(page, editor, 2, 4);

		expect(result.handled).toBe(true);
		expect(result.error).toBeUndefined();
		// Should have exactly one link
		expect(result.links.length).toBe(1);
		// That link should have text "sd", not "f" or anything else
		expect(result.links[0].text).toBe("sd");
		expect(result.links[0].href).toBe("sd");
		// The link should start at position 2 and end at position 4
		expect(result.links[0].from).toBe(2);
		expect(result.links[0].to).toBe(4);
	});

	test("should be undoable after linkify wrap-selection (including save cycle)", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "asdf", useReadmeTiddler: false });
		await page.waitForTimeout(300);

		// Apply linkify to "sd"
		let result = await wrapSelectionWithBrackets(page, editor, 2, 4);
		expect(result.handled).toBe(true);
		expect(result.links.length).toBe(1);

		// Wait long enough for the debounced save to fire and for the
		// save-cycle refresh to complete (300ms debounce + buffer).
		await page.waitForTimeout(800);

		// Undo with Ctrl+Z
		await editor.press("Control+z");
		await page.waitForTimeout(400);

		// Check that the link is gone
		result = await page.evaluate(() => {
			function findEngine() {
				function walk(w) {
					if(w && w.engine && w.engine.view) return w.engine;
					if(w && w.children) { for(const c of w.children) { const r = walk(c); if(r) return r; } }
					return null;
				}
				return walk($tw.rootWidget);
			}
			const engine = findEngine();
			if(!engine || !engine.view) return { error: "no engine" };
			const doc = engine.view.state.doc;
			const links = [];
			doc.descendants((node, pos) => {
				if(node.isText && node.marks.some((m) => m.type.name === "link")) {
					links.push({ text: node.text, pos: pos });
				}
			});
			return { links: links, docText: doc.textContent };
		});
		expect(result.links.length).toBe(0);
		expect(result.docText).toBe("asdf");
	});

	test("should link the selected text using it as href", async ({ page }) => {
		const editor = await setupProseMirrorTest(page, null, { initialText: "hello world", useReadmeTiddler: false });
		await page.waitForTimeout(300);

		// Characters start at position 1. "world" spans positions 7-12.
		const result = await wrapSelectionWithBrackets(page, editor, 7, 12);

		expect(result.handled).toBe(true);
		expect(result.links.length).toBe(1);
		expect(result.links[0].text).toBe("world");
		expect(result.links[0].href).toBe("world");
	});
});
