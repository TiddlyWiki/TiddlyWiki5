"use strict";

const {test, expect} = require("@playwright/test");
const {setupProseMirrorTest, operationPageUrl, waitForOperationPage} = require("../helpers.js");

async function saveAndReopen(page, testInfo, title) {
	const [download] = await Promise.all([
		page.waitForEvent("download"),
		page.locator(".tc-sidebar-header").getByRole("button",{name: "save changes", exact: true}).click()
	]);
	const filename = testInfo.outputPath("code-delimiters.html");
	await download.saveAs(filename);
	await page.goto("about:blank");
	await page.goto(operationPageUrl(filename) + "#" + encodeURIComponent("Harness_" + title),{waitUntil: "domcontentloaded"});
	await waitForOperationPage(page);
}

test.describe("ProseMirror code delimiter safety", () => {
	test("keeps the following paragraph next to fallback code after editing and reopening", async ({page}, testInfo) => {
		const title = "Code fence with following paragraph";
		const editor = await setupProseMirrorTest(page,title,{useReadmeTiddler: false, initialText: "```markdown\nbefore\n```\n\nAfter"});
		await page.evaluate(() => {
			const clipboard = document.createElement("textarea");
			clipboard.id = "code-clipboard";
			document.body.prepend(clipboard);
		});
		const clipboard = page.locator("#code-clipboard");
		await clipboard.fill("\n```\nafter");
		await clipboard.press("ControlOrMeta+a");
		await clipboard.press("ControlOrMeta+c");
		await editor.locator("pre code").click({position: {x: 5,y: 5}});
		await page.keyboard.press("End");
		await expect.poll(() => page.evaluate(() => window.getSelection().anchorOffset)).toBe(6);
		await expect.poll(() => editor.evaluate((element) => {
			function findView(widget) {
				if(widget.engine && widget.engine.view && widget.engine.view.dom === element) return widget.engine.view;
				for(const child of widget.children || []) {
					const view = findView(child);
					if(view) return view;
				}
			}
			const view = findView($tw.rootWidget);
			return view && view.state.selection.from;
		})).toBe(7);
		await page.keyboard.press("ControlOrMeta+v");
		await expect(editor.locator("pre code")).toHaveText("before\n```\nafter");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toMatch(/\/>\n\nAfter$/);
		await expect.poll(() => page.evaluate((title) => {
			const source = $tw.wiki.getTiddlerText(title);
			return $tw.wiki.parseText("text/vnd.tiddlywiki",source,{preserveBlankLines: true}).tree.map((node) => node.type);
		},title)).toEqual(["codeblock","element"]);
		const source = await page.evaluate((title) => $tw.wiki.getTiddlerText(title),title);
		await saveAndReopen(page,testInfo,title);
		await expect(editor.locator("pre code")).toHaveText("before\n```\nafter");
		await expect(editor.locator(":scope > p")).toHaveText(["After"]);
		await editor.locator("p").click();
		await editor.press("End");
		await page.keyboard.type("X");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe(source + "X");
		await editor.screenshot({path: testInfo.outputPath("code-block-following-paragraph.png")});
	});

	test("edits a closing fence inside code, undoes it and reopens a saved wiki", async ({page}, testInfo) => {
		const title = "Code fence collision";
		const initial = "```markdown\nbefore\n```";
		const addition = "\n```\nafter \"double\" 'single' \"\"\"triple\"\"\" ]] end] 中文 📝";
		const code = "before" + addition;
		const editor = await setupProseMirrorTest(page,title,{useReadmeTiddler: false, initialText: initial});
		await page.evaluate(() => {
			const clipboard = document.createElement("textarea");
			clipboard.id = "code-clipboard";
			document.body.prepend(clipboard);
		});
		const clipboard = page.locator("#code-clipboard");
		await clipboard.fill(addition);
		await clipboard.press("ControlOrMeta+a");
		await clipboard.press("ControlOrMeta+c");
		await editor.locator("pre code").click();
		await editor.press("ControlOrMeta+End");
		await editor.press("ControlOrMeta+v");
		await expect(editor.locator("pre code")).toHaveText(code);
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toMatch(/^<\$codeblock code=\{\{\{/);
		await editor.press("ControlOrMeta+z");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toBe(initial);
		await editor.press("ControlOrMeta+Shift+z");
		await expect(editor.locator("pre code")).toHaveText(code);
		await saveAndReopen(page,testInfo,title);
		await expect(editor.locator("pre code")).toHaveText(code);
		await expect(editor.locator(".pm-nodeview-opaque")).toHaveCount(0);
		await editor.locator("pre code").click();
		await editor.press("ControlOrMeta+End");
		await page.keyboard.type("X");
		await expect(editor.locator("pre code")).toHaveText(code + "X");
		await expect.poll(() => page.evaluate((title) => {
			const source = $tw.wiki.getTiddlerText(title);
			return $tw.utils.wikitextParseTree.codeBlockParts($tw.wiki.parseText("text/vnd.tiddlywiki",source).tree[0]);
		},title)).toEqual({code: code + "X", language: "markdown"});
		await editor.screenshot({path: testInfo.outputPath("code-block-after-reopen.png")});
	});

	test("retains double backticks in inline code after editing and saving", async ({page}, testInfo) => {
		const title = "Inline code collision";
		const code = "before``after <&amp;> ''bold'' <<now>> {{X}} 中文 📝";
		const editor = await setupProseMirrorTest(page,title,{useReadmeTiddler: false, initialText: "`before`"});
		await editor.locator("code").click();
		await editor.press("End");
		await page.keyboard.insertText(code.substring("before".length));
		await expect(editor.locator("code")).toHaveText(code);
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),title)).toMatch(/^<code>/);
		await saveAndReopen(page,testInfo,title);
		await expect(editor.locator("code")).toHaveText(code);
		await expect(editor.locator(".pm-nodeview-opaque")).toHaveCount(0);
		await editor.locator("code").click();
		await editor.press("End");
		await page.keyboard.type("X");
		await expect(editor.locator("code")).toHaveText(code + "X");
		await expect.poll(() => page.evaluate((title) => {
			const source = $tw.wiki.getTiddlerText(title);
			return $tw.utils.wikitextParseTree.codeText($tw.wiki.parseText("text/vnd.tiddlywiki",source).tree[0].children[0]);
		},title)).toBe(code + "X");
		await editor.screenshot({path: testInfo.outputPath("inline-code-after-reopen.png")});
	});
});
