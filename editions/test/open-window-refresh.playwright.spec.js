"use strict";

const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const { resolve } = require("path");
const { pathToFileURL } = require("url");

const repoRoot = resolve(__dirname,"../..");

test.describe("Tracking of windows opened with tm-open-window", () => {
	let wikiUrl;

	test.beforeAll(({ browserName }, testInfo) => {
		const output = testInfo.outputPath(browserName + "-open-window-refresh-wiki");
		execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
			"--render","$:/core/save/all","empty.html","text/plain"],{cwd: repoRoot});
		wikiUrl = pathToFileURL(resolve(output,"empty.html")).href;
	});

	async function openWindow(page) {
		await page.goto(wikiUrl,{waitUntil: "domcontentloaded"});
		await page.waitForFunction(() => window.$tw && $tw.rootWidget);
		const popupPromise = page.waitForEvent("popup");
		await page.evaluate(() => {
			$tw.wiki.addTiddlers([
				{title: "TestTemplate",text: "<a class='mail' href='mailto:test@example.com'>mail</a> <a class='tel' href='tel:123'>tel</a> <span class='value'>{{TestValue}}</span>"},
				{title: "TestValue",text: "before"}
			]);
			window.openTestWindow = () => $tw.rootWidget.dispatchEvent({type: "tm-open-window",param: "TestTiddler",paramObject: {template: "TestTemplate",windowID: "test-window"}});
			window.closeTestWindow = () => $tw.rootWidget.dispatchEvent({type: "tm-close-window",param: "test-window"});
			window.openTestWindow();
		});
		const popup = await popupPromise;
		await expectTracked(page,popup,"before");
		return popup;
	}

	function getTracking(page) {
		return page.evaluate(() => ({
			windowIDs: Object.keys($tw.windows),
			hasDimensions: $tw.wiki.filterTiddlers("[all[shadows+tiddlers]prefix[$:/info/browser/window/user/test-window]]").length > 0
		}));
	}

	async function expectTracked(page, popup, value) {
		await page.evaluate((text) => $tw.wiki.addTiddler({title: "TestValue",text}),value);
		await expect(popup.locator(".value")).toHaveText(value);
		await expect.poll(() => getTracking(page)).toEqual({windowIDs: ["test-window"],hasDimensions: true});
	}

	// Browsers can trigger "beforeunload" for such links, although the window stays open
	for(const type of["mail","tel"]) {
		test("keeps refreshing the window after clicking a " + type + " link", async ({ page }) => {
			const popup = await openWindow(page);
			await popup.evaluate(() => {
				window.linkClicked = new Promise((resolve) => {
					document.addEventListener("click",() => setTimeout(resolve,500));
				});
			});
			await popup.locator("." + type).click();
			await popup.evaluate(() => window.linkClicked);
			await expectTracked(page,popup,"after");
		});
	}

	test("stops tracking the window when it is closed", async ({ page }) => {
		await openWindow(page);
		await page.evaluate(() => window.closeTestWindow());
		await expect.poll(() => getTracking(page)).toEqual({windowIDs: [],hasDimensions: false});
	});

	test("tracks a window that is reopened right after closing it", async ({ page }) => {
		const oldPopup = await openWindow(page);
		const popupPromise = page.waitForEvent("popup");
		await page.evaluate(() => {
			window.closeTestWindow();
			window.openTestWindow();
		});
		const popup = await popupPromise;
		await expect.poll(() => oldPopup.isClosed()).toBe(true);
		await page.waitForTimeout(500);
		await expectTracked(page,popup,"after");
	});
});
