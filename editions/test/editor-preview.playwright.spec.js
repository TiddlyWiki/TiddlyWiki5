"use strict";

const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const { resolve } = require("path");
const { pathToFileURL } = require("url");

const repoRoot = resolve(__dirname,"../..");

test.describe("Editor preview dropdown in the edit template", () => {
	let wikiUrl;

	test.beforeAll(({ browserName }, testInfo) => {
		const output = testInfo.outputPath(browserName + "-preview-wiki");
		execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
			"--render","$:/core/save/all","empty.html","text/plain"],{cwd: repoRoot});
		wikiUrl = pathToFileURL(resolve(output,"empty.html")).href;
	});

	async function openEditor(page, mapping, autoClamp = false) {
		// Use the ordinary story, EditTemplate, toolbar button and popup. Do not
		// set tv-editor-type or render the dropdown in an artificial variable scope.
		await page.route(/^https?:/,(route) => route.abort());
		await page.goto(wikiUrl,{waitUntil: "domcontentloaded"});
		await page.waitForFunction(() => window.$tw && $tw.rootWidget);
		await page.evaluate(([editorMapping,autoClamp]) => {
			// A test-only editor using the real core text engine. This avoids
			// depending on an optional editor plugin just to exercise the mapping.
			const Widget = $tw.modules.execute("$:/core/modules/widgets/widget.js").widget;
			Widget.prototype.widgetClasses["edit-custom"] = Widget.prototype.widgetClasses["edit-text"];
			if(autoClamp) {
				const title = "$:/core/ui/EditTemplate/body/toolbar/button";
				$tw.wiki.setText(title,"text",null,$tw.wiki.getTiddlerText(title).replace('type="popup"','type="popup" clamp="auto"'));
			}
			$tw.wiki.addTiddlers([
				{title: "Preview review",type: "text/custom",text: "Edit this custom content-type example."},
				{title: "AlwaysPreview",tags: ["$:/tags/EditPreview"],caption: "Always caption",text: "Always preview content"},
				{title: "CustomEditorPreview",tags: ["$:/tags/EditPreview"],caption: "Custom editor preview",
					condition: "[<tv-editor-type>match[custom]]",text: "Custom editor preview content"},
				{title: "CustomContentPreview",tags: ["$:/tags/EditPreview"],caption: "text/custom content preview",
					condition: "[<targetTiddler>type[text/custom]]",text: "Custom content-type preview content"},
				{title: "$:/StoryList",list: ["Preview review"]}
			]);
			if(editorMapping !== null) {
				$tw.wiki.addTiddler({title: "$:/config/EditorTypeMappings/text/custom",text: editorMapping});
			}
		},[mapping,autoClamp]);
		await page.waitForFunction(() => $tw.wiki.getSizeOfTiddlerEventQueue() === 0);
		const frame = page.locator('.tc-tiddler-frame[data-tiddler-title="Preview review"]');
		await frame.getByRole("button",{name: "Edit this tiddler"}).click();
		await page.waitForFunction(() => $tw.wiki.getSizeOfTiddlerEventQueue() === 0);
		return page.locator(".tc-tiddler-frame").filter({has: page.locator(".tc-edit-texteditor-body")});
	}

	async function openDropdown(frame) {
		await frame.getByRole("button",{name: "Choose preview type",exact: true}).click();
		const popup = frame.locator(".tc-drop-down").filter({has: frame.page().locator(".tc-preview-type-button")});
		await expect(popup).toBeVisible();
		return popup;
	}

	test("distinguishes a content type from the selected editor name", async ({ page }, testInfo) => {
		const frame = await openEditor(page,null);
		const popup = await openDropdown(frame);
		await expect(popup.getByText("Always caption",{exact: true})).toBeVisible();
		await expect(popup.getByText("text/custom content preview",{exact: true})).toBeVisible();
		await expect(popup.getByText("Custom editor preview",{exact: true})).toHaveCount(0);
		await expect(popup.locator("p")).toHaveCount(0);
		await popup.getByText("text/custom content preview",{exact: true}).click();
		await frame.getByRole("button",{name: "Show preview pane",exact: false}).click();
		await expect(frame.locator(".tc-tiddler-preview-preview")).toHaveText("Custom content-type preview content");
		await openDropdown(frame);
		await frame.screenshot({path: testInfo.outputPath("content-type-preview.png")});
	});

	test("auto placement keeps the preview button clickable while its menu is open", async ({ page }) => {
		const frame = await openEditor(page,"custom\n",true);
		const popup = await openDropdown(frame);
		// Verify the opt-in was applied, not just the default placement.
		expect(await popup.evaluate((node) => getComputedStyle(node).getPropertyValue("--tw-popup-width"))).not.toBe("");
		await frame.getByRole("button",{name: "Choose preview type",exact: true}).click();
		await expect(popup).toBeHidden();
	});

	// By hand: import the custom-editor gist from PR #9938, save, reopen, edit "Preview review" and pick each entry.
	test("selects every preview entry and moves the single checkmark", async ({ page }) => {
		const frame = await openEditor(page,"custom\n");
		const dropdownButton = frame.getByRole("button",{name: "Choose preview type",exact: true});
		const visiblePopup = frame.locator(".tc-drop-down:visible");
		const entries = [
			["output","Edit this custom content-type example."],
			["differences from shadow (if any)","Edit this custom content-type example."],
			["differences from current","Edit this custom content-type example."],
			["Always caption","Always preview content"],
			["text/custom content preview","Custom content-type preview content"],
			["Custom editor preview","Custom editor preview content"]
		];
		const captions = entries.map(([caption]) => caption);
		async function closeDropdown() {
			await dropdownButton.click();
			await expect(visiblePopup).toHaveCount(0);
		}
		async function selectEntry([caption,content]) {
			await (await openDropdown(frame)).locator(".tc-preview-type-button").filter({hasText: caption}).click();
			await expect(visiblePopup).toHaveCount(0);
			if(caption === "output") {
				await frame.getByRole("button",{name: "Show preview pane",exact: false}).click();
			}
			await expect(frame.locator(".tc-tiddler-preview-preview")).toContainText(content);
			await expect((await openDropdown(frame)).locator(".tc-drop-down-checkmark"))
				.toHaveText(captions.map((other) => (other === caption ? "✓" : "")));
			await closeDropdown();
		}
		await expect((await openDropdown(frame)).locator(".tc-preview-type-button"))
			.toHaveText(captions.map((caption) => (caption === "output" ? "✓output" : caption)));
		await closeDropdown();
		// The steps share one editor, so they run in sequence.
		await entries.reduce((previous,entry) => previous.then(() => selectEntry(entry)),Promise.resolve());
	});

	test("refreshes a real toolbar when its editor mapping changes", async ({ page }, testInfo) => {
		const frame = await openEditor(page,"custom");
		const input = frame.frameLocator("iframe.tc-edit-texteditor-body").getByRole("textbox");
		await input.press("ControlOrMeta+A");
		await input.pressSequentially("Keep this edit when changing editor.");
		const draftTitle = await frame.getAttribute("data-tiddler-title");
		await expect.poll(() => page.evaluate((title) => $tw.wiki.getTiddlerText(title),draftTitle))
			.toBe("Keep this edit when changing editor.");
		let popup = await openDropdown(frame);
		await expect(popup.getByText("Custom editor preview",{exact: true})).toBeVisible();
		await page.evaluate(() => $tw.wiki.addTiddler({title: "$:/config/EditorTypeMappings/text/custom",text: "text\n"}));
		await page.waitForFunction(() => $tw.wiki.getSizeOfTiddlerEventQueue() === 0);
		// The replacement toolbar may retain the popup state. Toggle it only
		// when necessary; do not hide a failed first click with another click.
		popup = frame.locator(".tc-drop-down").filter({has: page.locator(".tc-preview-type-button")});
		if(!await popup.isVisible()) {
			popup = await openDropdown(frame);
		}
		await expect(popup.getByText("Custom editor preview",{exact: true})).toHaveCount(0);
		await expect(popup.getByText("Always caption",{exact: true})).toBeVisible();
		await expect(popup.getByText("text/custom content preview",{exact: true})).toBeVisible();
		await expect(frame.frameLocator("iframe.tc-edit-texteditor-body").getByRole("textbox"))
			.toHaveValue("Keep this edit when changing editor.");
		await frame.screenshot({path: testInfo.outputPath("switched-text-editor-preview.png")});
	});
});
