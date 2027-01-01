"use strict";

const {test,expect} = require("@playwright/test");
const {execFileSync} = require("child_process");
const {resolve} = require("path");
const {pathToFileURL} = require("url");

test("sidebar search scrolls the selected result into view on tw5.com",async ({page},testInfo) => {
	const output = testInfo.outputPath("tw5.com");
	execFileSync(process.execPath,["tiddlywiki.js","editions/tw5.com","--output",output,"--build","index"],
		{cwd: resolve(__dirname,"../..")});
	await page.route(/^https?:/,(route) => route.abort());
	// Leave room for the whole dropdown below the tw5.com sidebar header.
	await page.setViewportSize({width: 1280,height: 900});
	await page.goto(pathToFileURL(resolve(output,"index.html")).href);
	const sidebar = page.locator(".tc-sidebar-scrollable"),
		search = sidebar.locator(".tc-sidebar-search"),
		input = search.locator("input[type=search]"),
		results = search.locator(".tc-menu-list-item a"),
		selected = search.locator(".tc-list-item-selected a");
	await input.fill("tiddler");
	await expect(results.first()).toBeInViewport();
	await expect(results.last()).not.toBeInViewport();
	const top = await sidebar.evaluate((node) => node.scrollTop);
	// Up from the query selects the last result.
	await page.keyboard.press("ArrowUp");
	await expect(selected).toHaveText(await results.last().innerText());
	await expect(selected).toBeInViewport({ratio: 0.99});
	expect(await sidebar.evaluate((node) => node.scrollTop)).toBe(top);
	// Down cycles through the query to the first result.
	await page.keyboard.press("ArrowDown");
	await expect(input).toHaveValue("tiddler");
	await page.keyboard.press("ArrowDown");
	await expect(selected).toHaveText(await results.first().innerText());
	await expect(selected).toBeInViewport({ratio: 0.99});
	await expect(input).toBeFocused();
	expect(await sidebar.evaluate((node) => node.scrollTop)).toBe(top);
});
