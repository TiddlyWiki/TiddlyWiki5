"use strict";

const { test, expect } = require("@playwright/test");
const { loadTestPage, setupProseMirrorTest } = require("../helpers.js");

test.describe("ProseMirror Editor - Source safety", () => {
	test("editing an HTML container in a real draft leaves no extra drafts or rendered blocks", async ({ page }) => {
		await loadTestPage(page);
		const title = "SourceSafeDraft";
		const source = '<div class="test"><$text text="Card"/></div>';
		const { edit, cancel } = await page.evaluate(({ title, source }) => {
			$tw.wiki.addTiddler({ title, text: source, tags: ["Cards"], type: "text/vnd.tiddlywiki" });
			$tw.wiki.setText("$:/config/EditorTypeMappings/text/vnd.tiddlywiki","text",null,"prosemirror");
			$tw.wiki.setText("$:/StoryList","list",null,[title]);
			return {
				edit: $tw.wiki.getTiddlerText("$:/language/Buttons/Edit/Hint"),
				cancel: $tw.wiki.getTiddlerText("$:/language/Buttons/Cancel/Hint")
			};
		},{ title, source });
		const state = () => page.evaluate(() => ({
			drafts: $tw.wiki.filterTiddlers("[all[tiddlers]has[draft.of]]"),
			blocks: $tw.wiki.filterTiddlers("[all[tiddlers]prefix[$:/temp/ProseMirror/RenderedBlock]]")
		}));
		const frame = page.locator(`.tc-tiddler-frame[data-tiddler-title="${title}"]`);
		await frame.getByRole("button",{ name: edit, exact: true }).click();
		const editor = page.locator(".tc-tiddler-frame .ProseMirror");
		const block = editor.locator(".pm-nodeview-opaque");
		await expect(block.locator("div.test")).toHaveText("Card");
		const draft = await page.evaluate(() => $tw.wiki.getTiddlerList("$:/StoryList")[0]);
		expect(await page.evaluate((t) => $tw.wiki.getTiddler(t).fields["draft.of"],draft)).toBe(title);
		const opened = await state();
		expect(opened.drafts).toEqual([draft]);
		expect(opened.blocks.length).toBeGreaterThan(0);

		await block.hover();
		const pencil = block.locator(".pm-nodeview-btn-edit");
		await expect(pencil).toBeVisible();
		await pencil.click();
		const textarea = block.locator("textarea.pm-nodeview-editor");
		await expect(textarea).toHaveValue(source);
		await expect(textarea).toBeFocused();
		expect(await textarea.evaluate((el) => el.selectionStart)).toBe(0);
		await textarea.fill("Just plain text");
		await textarea.press("Control+Enter");
		await expect(editor.locator("p")).toHaveText("Just plain text");
		await expect.poll(() => page.evaluate((t) => $tw.wiki.getTiddlerText(t),draft)).toBe("Just plain text");
		await expect.poll(state).toEqual({ drafts: [draft], blocks: [] });

		page.once("dialog",(dialog) => dialog.accept());
		await page.locator(".tc-tiddler-frame").getByRole("button",{ name: cancel, exact: true }).click();
		await expect(editor).toHaveCount(0);
		await expect(frame).toBeVisible();
		await expect.poll(state).toEqual({ drafts: [], blocks: [] });
		expect(await page.evaluate((t) => $tw.wiki.getTiddlerText(t),title)).toBe(source);
	});

	test("companion serializer edits reach the source and the visual document", async ({ page }) => {
		const title = "SourceSafeSerializerMutation";
		const source = "<<now    'YYYY'>>\n\n```js\nkeep this suffix\n```\n\n* keep this suffix";
		const editor = await setupProseMirrorTest(page,title,{
			useReadmeTiddler: false, initialText: source
		});
		await page.evaluate((title) => {
			const original = $tw.wiki.getTiddlerText(title);
			const tree = $tw.wiki.parseText("text/vnd.tiddlywiki",original).tree;
			tree[1].attributes.code.value = "keep";
			tree[1].attributes.language.value = "css";
			tree[2].children[0].children[0].text = "keep";
			$tw.wiki.setText(title,"text",null,$tw.utils.serializeWikitextParseTree(tree,{source: original}));
		},title);
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe("<<now    'YYYY'>>\n\n```css\nkeep\n```\n\n* keep");
		await expect(editor.locator("pre code")).toHaveText("keep");
		await expect(editor.locator(".list-content")).toHaveText("keep");
		const codeBlock = editor.locator(".pm-nodeview-codeblock");
		await codeBlock.hover();
		await codeBlock.locator(".pm-nodeview-btn-source").click();
		await expect(editor.locator("textarea.pm-nodeview-editor")).toHaveValue(/^```css\nkeep\n```\n*$/);
	});

	test("editing a neighbour preserves table caption, class, alignment and spans", async ({ page }) => {
		const title = "SourceSafeTable";
		const table = "|caption|c\n|my-class|k\n|!A|!B|\n|one | two|\n|~|three|";
		const editor = await setupProseMirrorTest(page,title,{
			useReadmeTiddler: false, initialText: "Before\n\n" + table
		});
		await editor.locator("p").first().click();
		await page.keyboard.press("Home");
		await page.keyboard.type("X");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe("XBefore\n\n" + table);
	});

	test("dynamic attributes never turn a loaded document into an empty one", async ({ page }) => {
		const title = "SourceSafeDynamicAttribute";
		const source = "<div class=<<mymacro param={{Something}}>>>content</div>";
		const editor = await setupProseMirrorTest(page,title,{
			useReadmeTiddler: false, initialText: source + "\n\nKeep me"
		});
		const paragraph = editor.locator("p").filter({ hasText: "Keep me" });
		await paragraph.click();
		await page.keyboard.press("End");
		await page.keyboard.type("X");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe(source + "\n\nKeep meX");
	});

	test("explicit Markdown editing stays source-only and retains its MIME type", async ({ page }) => {
		const title = "SourceSafeMarkdown";
		const source = "# Heading\n\n**bold** and [caption](https://example.com)\n";
		const editor = await setupProseMirrorTest(page,title,{
			useReadmeTiddler: false, contentType: "text/markdown", initialText: source
		});
		await expect(editor.locator("h1")).toHaveCount(0);
		const block = editor.locator(".pm-nodeview-opaque");
		await block.hover();
		await block.locator(".pm-nodeview-btn-edit").click();
		const textarea = block.locator("textarea.pm-nodeview-editor");
		await expect(textarea).toHaveValue(source);
		const next = source.replace("# Heading","# HeadingX");
		await textarea.fill(next);
		await block.locator(".pm-nodeview-btn-edit").click();
		await expect.poll(() => page.evaluate((title) => {
			const fields = $tw.wiki.getTiddler(title).fields;
			return { text: fields.text, type: fields.type };
		},title)).toEqual({ text: next, type: "text/markdown" });
	});

	test("an inline macro is valid and survives editing surrounding text", async ({ page }) => {
		const title = "SourceSafeInlineMacro";
		const editor = await setupProseMirrorTest(page,title,{
			useReadmeTiddler: false, initialText: "Before <<now>> after"
		});
		const inline = editor.locator(".pm-opaque-inline");
		await expect(inline).toHaveCount(1);
		await inline.hover();
		await inline.locator(".pm-nodeview-btn-edit").click();
		await expect(inline.locator("textarea")).toHaveValue("<<now>>");
		await inline.locator("textarea").fill("discard");
		await inline.locator(".pm-nodeview-btn-cancel").click();
		await expect(inline.locator("textarea")).toHaveCount(0);
		await editor.locator("p").click();
		await page.keyboard.press("End");
		await page.keyboard.type("X");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe("Before <<now>> afterX");
	});
});
