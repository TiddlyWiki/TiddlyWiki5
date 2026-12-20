"use strict";

const { test, expect } = require("@playwright/test");
const { setupProseMirrorTest } = require("../helpers.js");

test("Enter after End keeps the bold text selected by redo", async ({ page }) => {
	const title = "FastEndAfterRedo";
	const editor = await setupProseMirrorTest(page,title,{ initialText: "中文 English", useReadmeTiddler: false });
	await editor.click();
	await editor.evaluate((root) => {
		const text = root.querySelector("p").firstChild;
		window.getSelection().setBaseAndExtent(text,10,text,3);
	});
	await page.waitForFunction(() => getSelection().toString() === "English");
	await page.keyboard.press("Control+b");
	await expect(editor.locator("strong")).toHaveText("English");
	await page.keyboard.press("Control+z");
	await expect(editor.locator("strong")).toHaveCount(0);
	await page.keyboard.press("Control+Shift+z");
	await expect(editor.locator("strong")).toHaveText("English");
	// Deliver End's native caret move in the same task as Enter, before
	// the browser has a chance to notify ProseMirror of the new selection.
	await editor.evaluate((root) => {
		root.addEventListener("keydown",() => {
			window.getSelection().collapse(root.querySelector("strong").firstChild,7);
		},{ capture: true, once: true });
	});
	await page.keyboard.press("Enter");
	await page.keyboard.insertText("第二段");
	await expect(editor.locator("p")).toHaveText(["中文 English","第二段"]);
	await expect.poll(() => page.evaluate((t) => $tw.wiki.getTiddlerText(t),title)).toBe("中文 ''English''\n\n第二段");
});

test("rapid arrows, paragraph splits and deletion keep the surrounding text", async ({ page }) => {
	const title = "RapidParagraphSplit";
	const editor = await setupProseMirrorTest(page,title,{ initialText: "中文abcd", useReadmeTiddler: false });
	await editor.click();
	const keys = page.keyboard;
	await keys.press("End");
	await keys.press("ArrowLeft");
	await keys.press("ArrowLeft");
	await keys.press("Enter");
	await keys.press("Enter");
	await keys.press("Enter");
	await keys.press("Backspace");
	await keys.press("Backspace");
	await keys.press("ArrowRight");
	await keys.press("Delete");
	await keys.insertText("尾");
	await expect(editor.locator("p")).toHaveText(["中文ab","c尾"]);
	await expect.poll(() => page.evaluate((t) => $tw.wiki.getTiddlerText(t),title)).toBe("中文ab\n\nc尾");
});

test("typing immediately after moving the caret to a list preserves the selected header", async ({ page }) => {
	const title = "FastCaretChange";
	const header = '<div class="hero">Welcome</div>';
	const source = header + "\n\n* ~TiddlyWiki stores data\n\n* More";
	const editor = await setupProseMirrorTest(page,title,{ initialText: source, useReadmeTiddler: false });
	await editor.locator(".pm-nodeview-opaque .hero").click();
	await expect(editor).toBeFocused();
	await editor.evaluate((root) => {
		// Force the browser's selectionchange to arrive after the first keystroke.
		root.addEventListener("keydown",() => {
			window.getSelection().collapse(root.querySelector(".list-content p"),0);
		},{ capture: true, once: true });
	});
	await page.keyboard.type("New ");
	await expect(editor.locator(".list-content").first()).toHaveText("New TiddlyWiki stores data");
	await expect.poll(() => page.evaluate((t) => $tw.wiki.getTiddlerText(t),title)).toBe(source.replace("* ~","* New ~"));
});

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

test("Chromium browser IME input commits Chinese text as one undoable edit", async ({ page, browserName }) => {
	test.skip(browserName !== "chromium","Chromium DevTools IME input protocol; OS candidate windows are outside this test");
	const title = "NativeCompositionSource";
	const editor = await setupProseMirrorTest(page,title,{ initialText: "", useReadmeTiddler: false });
	await editor.click();
	const session = await page.context().newCDPSession(page);
	try {
		// These commands use Chromium's input/composition path rather than
		// dispatching synthetic DOM CompositionEvents in page JavaScript.
		await session.send("Input.imeSetComposition",{ text: "zhong", selectionStart: 5, selectionEnd: 5 });
		await expectComposing(editor,true);
		await expect(editor).toHaveText("zhong");
		await session.send("Input.imeSetComposition",{ text: "中文", selectionStart: 2, selectionEnd: 2 });
		await session.send("Input.insertText",{ text: "中文" });
		await expectComposing(editor,false);
		await expect(editor).toHaveText("中文");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe("中文");
		await expect(page.locator(".tc-editor-command-menu:visible")).toHaveCount(0);
		await editor.press("ControlOrMeta+z");
		await expect(editor).toHaveText("");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe("");
	} finally{
		await session.detach();
	}
});
