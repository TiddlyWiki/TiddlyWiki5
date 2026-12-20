"use strict";

const { test, expect } = require("@playwright/test");
const { loadTestPage } = require("../helpers.js");

test("the editor toolbar toggles only the tilde of an edited WikiWord in a real draft", async ({ page }) => {
	await loadTestPage(page);
	const title = "Editable WikiWord";
	const source = "Use ~TiddlyWiki today.";
	const edit = await page.evaluate(({ title, source }) => {
		$tw.wiki.addTiddler({ title, text: source, type: "text/vnd.tiddlywiki" });
		$tw.wiki.setText("$:/config/EditorTypeMappings/text/vnd.tiddlywiki","text",null,"prosemirror");
		$tw.wiki.setText("$:/StoryList","list",null,[title]);
		return $tw.wiki.getTiddlerText("$:/language/Buttons/Edit/Hint");
	},{ title, source });
	await page.locator(`.tc-tiddler-frame[data-tiddler-title="${title}"]`).getByRole("button",{ name: edit, exact: true }).click();
	const editor = page.locator(".tc-tiddler-frame .ProseMirror");
	await expect(editor).toBeVisible();
	const draft = await page.evaluate((t) => $tw.wiki.findDraft(t),title);
	expect(draft).toBeTruthy();
	const expectSource = (text) => expect.poll(() => page.evaluate((t) => $tw.wiki.getTiddlerText(t),draft)).toBe(text);
	const toggle = page.locator(".tc-text-editor-toolbar-item-wrapper button:has(.tc-image-suppress-wikilink)");
	const placeCaret = () => editor.evaluate((root) => {
		root.focus();
		const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
		while(walker.nextNode()) {
			const offset = walker.currentNode.data.indexOf("Tiddly");
			if(offset !== -1) {
				window.getSelection().collapse(walker.currentNode,offset + "Tiddly".length);
				return;
			}
		}
		throw new Error("WikiWord not found in editor");
	});

	await placeCaret();
	await page.keyboard.type("x");
	const suppressed = "Use ~TiddlyxWiki today.";
	const linked = "Use TiddlyxWiki today.";
	await expectSource(suppressed);
	await toggle.click();
	await expectSource(linked);
	await editor.press("Control+z");
	await expectSource(suppressed);
	await editor.press("Control+Shift+z");
	await expectSource(linked);
	await placeCaret();
	await toggle.click();
	await expectSource(suppressed);
	await toggle.click();
	await page.keyboard.type("New");
	const renamed = "TiddlyNewxWiki";
	await expect(editor.locator("a[data-tw-auto]")).toHaveAttribute("data-tw-href",renamed);
	await page.locator(".tc-prosemirror-link-tooltip:visible button[title='Remove link']").click();
	await expectSource("Use ~" + renamed + " today.");
});
