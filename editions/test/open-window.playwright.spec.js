"use strict";

const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const { resolve } = require("path");
const { pathToFileURL } = require("url");

const repoRoot = resolve(__dirname,"../..");

test.describe("Windows opened with tm-open-window", () => {
	let wikiUrl;

	test.beforeAll(({ browserName }, testInfo) => {
		const output = testInfo.outputPath(browserName + "-open-window-wiki");
		execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
			"--render","$:/core/save/all","empty.html","text/plain"],{cwd: repoRoot});
		wikiUrl = pathToFileURL(resolve(output,"empty.html")).href;
	});

	async function openWindow(page) {
		await page.goto(wikiUrl,{waitUntil: "domcontentloaded"});
		await page.waitForFunction(() => window.$tw && $tw.rootWidget);
		const popupPromise = page.waitForEvent("popup");
		await page.evaluate(() => {
			// A test-only widget that owns a state tiddler for as long as it exists
			const Widget = $tw.modules.execute("$:/core/modules/widgets/widget.js").widget;
			class StateWidget extends Widget {
				constructor(parseTreeNode,options) {
					super();
					this.initialise(parseTreeNode,options);
				}

				render(parent,nextSibling) {
					super.render(parent,nextSibling);
					this.wiki.addTiddler({title: "$:/state/test-window",text: "open"});
				}

				onDestroy() {
					this.wiki.deleteTiddler("$:/state/test-window");
				}
			}
			Widget.prototype.widgetClasses["test-state"] = StateWidget;
			$tw.wiki.addTiddlers([
				{title: "TestTemplate",text: "<$test-state/><a class='mail' href='mailto:test@example.com'>mail</a>"}
			]);
			$tw.rootWidget.dispatchEvent({type: "tm-open-window",param: "TestTiddler",paramObject: {template: "TestTemplate",windowID: "test-window"}});
		});
		const popup = await popupPromise;
		await expect(popup.locator(".mail")).toBeVisible();
		expect(await stateExists(page)).toBe(true);
		return popup;
	}

	function stateExists(page) {
		return page.evaluate(() => $tw.wiki.tiddlerExists("$:/state/test-window"));
	}

	test("destroys the widgets when the window is closed by a message", async ({ page }) => {
		await openWindow(page);
		await page.evaluate(() => $tw.rootWidget.dispatchEvent({type: "tm-close-window",param: "test-window"}));
		await expect.poll(() => stateExists(page)).toBe(false);
	});

	test("destroys the widgets when the window is closed by the user", async ({ page }) => {
		const popup = await openWindow(page);
		await popup.close({runBeforeUnload: true});
		await expect.poll(() => stateExists(page)).toBe(false);
	});

	// In Chromium such a link triggers "beforeunload", although the window stays open
	test("keeps the widgets after clicking a mailto link", async ({ page }) => {
		const popup = await openWindow(page);
		await popup.evaluate(() => {
			window.linkClicked = new Promise((resolve) => {
				document.addEventListener("click",() => setTimeout(resolve,500));
			});
		});
		await popup.locator(".mail").click();
		await popup.evaluate(() => window.linkClicked);
		expect(popup.isClosed()).toBe(false);
		expect(await stateExists(page)).toBe(true);
	});
});
