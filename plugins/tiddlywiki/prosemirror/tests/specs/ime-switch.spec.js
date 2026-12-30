"use strict";

const { test, expect } = require("@playwright/test");
const { setupProseMirrorTest } = require("../helpers.js");

async function expectComposing(editor, expected) {
	await expect.poll(() => editor.evaluate((root) => {
		function find(widget) {
			if(widget.engine && widget.engine.view && widget.engine.view.dom === root) {
				return widget.engine.view.composing;
			}
			for(const child of widget.children || []) {
				const composing = find(child);
				if(composing !== undefined) return composing;
			}
		}
		return find($tw.rootWidget);
	})).toBe(expected);
}

test("switching between Latin typing and IME composition keeps the caret and saved source in sync", async ({ page, browserName }) => {
	test.skip(browserName !== "chromium","Chromium DevTools IME input protocol; OS candidate windows are outside this test");
	const title = "ImeSwitchSource";
	const editor = await setupProseMirrorTest(page,title,{ initialText: "", useReadmeTiddler: false });
	await editor.click();
	const session = await page.context().newCDPSession(page);
	try {
		await page.keyboard.type("latin ");
		await session.send("Input.imeSetComposition",{ text: "zhongwen", selectionStart: 8, selectionEnd: 8 });
		await expectComposing(editor,true);
		await expect(editor).toHaveText("latin zhongwen");
		await session.send("Input.imeSetComposition",{ text: "中文", selectionStart: 2, selectionEnd: 2 });
		await expect(editor).toHaveText("latin 中文");
		await session.send("Input.insertText",{ text: "中文" });
		await expectComposing(editor,false);
		await expect(editor).toHaveText("latin 中文");
		await expect.poll(() => page.evaluate((tiddlerTitle) => $tw.wiki.getTiddlerText(tiddlerTitle),title)).toBe("latin 中文");

		await page.keyboard.type("tail");
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await page.keyboard.press("ArrowLeft");
		await session.send("Input.imeSetComposition",{ text: "nihao", selectionStart: 5, selectionEnd: 5 });
		await expectComposing(editor,true);
		await expect(editor).toHaveText("latin 中文nihaotail");
		await session.send("Input.imeSetComposition",{ text: "你好", selectionStart: 2, selectionEnd: 2 });
		await session.send("Input.insertText",{ text: "你好" });
		await expectComposing(editor,false);
		await expect(editor).toHaveText("latin 中文你好tail");

		await page.keyboard.press("Enter");
		await expect(editor.locator("p")).toHaveText(["latin 中文你好","tail"]);
		await expect.poll(() => page.evaluate((tiddlerTitle) => $tw.wiki.getTiddlerText(tiddlerTitle),title)).toBe("latin 中文你好\n\ntail");
	} finally{
		await session.detach();
	}
});
