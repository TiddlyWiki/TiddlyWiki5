"use strict";

const { test, expect } = require("@playwright/test");
const { loadTestPage } = require("../helpers.js");

async function openDraft(page, source, setting) {
	await loadTestPage(page);
	const title = "Editable WikiWord";
	const edit = await page.evaluate(({ title, source, setting }) => {
		$tw.wiki.setText("$:/config/WikiParserRules/Inline/wikilink","text",null,setting);
		// The Control Panel asks for a reload: apply the setting to this page's parser cache.
		delete $tw.utils.getParser("text/vnd.tiddlywiki").prototype.inlineRuleClasses;
		$tw.wiki.addTiddler({ title, text: source, type: "text/vnd.tiddlywiki" });
		$tw.wiki.setText("$:/config/EditorTypeMappings/text/vnd.tiddlywiki","text",null,"prosemirror");
		$tw.wiki.setText("$:/StoryList","list",null,[title]);
		return $tw.wiki.getTiddlerText("$:/language/Buttons/Edit/Hint");
	},{ title, source, setting });
	await page.locator(`.tc-tiddler-frame[data-tiddler-title="${title}"]`).getByRole("button",{ name: edit, exact: true }).click();
	const editor = page.locator(".tc-tiddler-frame .ProseMirror");
	await expect(editor).toBeVisible();
	const draft = await page.evaluate((t) => $tw.wiki.findDraft(t),title);
	expect(draft).toBeTruthy();
	const expectSource = (text) => expect.poll(() => page.evaluate((t) => $tw.wiki.getTiddlerText(t),draft)).toBe(text);
	const toggle = page.locator(".tc-text-editor-toolbar-item-wrapper button:has(.tc-image-suppress-wikilink)");
	return { editor, toggle, expectSource };
}

test("with CamelCase links disabled WikiWords are plain text and explicit links remain active", async ({ page }) => {
	const source = "WikiWord, ~TiddlyWiki and [[ExplicitLink]].";
	const { editor, toggle, expectSource } = await openDraft(page,source,"disable");
	await expect(toggle).toHaveCount(0);
	await expect(editor.locator("p")).toHaveText("WikiWord, TiddlyWiki and ExplicitLink.");
	await expect(editor.locator("a")).toHaveCount(1);
	await expect(editor.locator("a")).toHaveAttribute("data-tw-href","ExplicitLink");
	await editor.locator("p").click();
	await page.keyboard.press("Home");
	await page.keyboard.type("See ");
	await expectSource("See " + source);
	await expect(editor.locator("a")).toHaveCount(1);
});

test("the editor toolbar toggles only the tilde of an edited WikiWord in a real draft", async ({ page }) => {
	const { editor, toggle, expectSource } = await openDraft(page,"Use ~TiddlyWiki today.","enable");
	await expect(toggle).toBeVisible();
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
