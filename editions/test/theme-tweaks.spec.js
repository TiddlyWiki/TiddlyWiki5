"use strict";

const {test,expect} = require("@playwright/test");
const {execFileSync} = require("child_process");
const {resolve} = require("path");
const {pathToFileURL} = require("url");

test("background image dropdown in theme tweaks stays inside the window",async ({page},testInfo) => {
	const output = testInfo.outputPath("theme-tweaks-wiki");
	execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
		"--render","$:/core/save/all","empty.html","text/plain"],{cwd: resolve(__dirname,"../..")});
	await page.route(/^https?:/,(route) => route.abort());
	await page.setViewportSize({width: 1280,height: 800});
	await page.goto(pathToFileURL(resolve(output,"empty.html")).href + "#%24%3A%2FControlPanel");
	await page.evaluate(() => $tw.wiki.addTiddler({title: "$:/state/sidebar",text: "no"}));
	await page.getByRole("tab",{name: "Appearance",exact: true}).click();
	await page.getByRole("tab",{name: "Theme Tweaks",exact: true}).click();
	const button = page.locator(".tc-control-panel .tc-drop-down-wrapper .tc-btn-dropdown");
	await button.click();
	const dropdown = page.locator(".tc-control-panel .tc-drop-down-wrapper .tc-drop-down");
	await expect(dropdown).toBeVisible();
	const result = await dropdown.evaluate((el) => {
		const d = el.getBoundingClientRect(),
			b = document.querySelector(".tc-control-panel .tc-drop-down-wrapper .tc-btn-dropdown").getBoundingClientRect(),
			label = el.querySelector(".tc-image-chooser > label.tc-checkbox"),
			checkbox = label.querySelector("input[type=checkbox]").getBoundingClientRect();
		return {
			alignedWithButton: Math.abs(d.right - b.right) <= 1,
			insideWindow: d.left >= 0 && d.right <= document.documentElement.clientWidth,
			checkboxOnSameLine: checkbox.width < label.getBoundingClientRect().width / 2
		};
	});
	expect(result).toEqual({alignedWithButton: true,insideWindow: true,checkboxOnSameLine: true});
});
