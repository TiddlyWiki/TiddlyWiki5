"use strict";

const {test, expect} = require("@playwright/test");
const {execFileSync} = require("child_process");
const {resolve} = require("path");
const {pathToFileURL} = require("url");

const repoRoot = resolve(__dirname,"../..");
let wikiUrl;

// An empty wiki, because the page of the test edition first runs all Jasmine specs
test.beforeAll(({browserName},testInfo) => {
	const output = testInfo.outputPath(browserName + "-editor-wiki");
	execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
		"--render","$:/core/save/all","empty.html","text/plain"],{cwd: repoRoot});
	wikiUrl = pathToFileURL(resolve(output,"empty.html")).href;
});

async function openEditor(page, toolbar) {
	await page.route("http://**/*",(route) => route.abort());
	await page.route("https://**/*",(route) => route.abort());
	await page.goto(wikiUrl,{waitUntil: "domcontentloaded"});
	// Startup sets $:/StoryList before it renders the page, so wait for the page
	await expect(page.locator(".tc-site-title")).toBeVisible();
	await page.evaluate((toolbar) => {
		$tw.wiki.addTiddler({title: "Engine hooks source", text: "initial"});
		$tw.wiki.addTiddler({
			title: "Engine hooks harness",
			text: '<$edit-text tiddler="Engine hooks source" class="hook-input">' +
				(toolbar ? '<$button class="hook-bold"><$action-sendmessage $message="tm-edit-text-operation" $param="wrap-selection" prefix="\'\'" suffix="\'\'"/>Bold</$button>' : "") +
				"</$edit-text>"
		});
		$tw.wiki.setText("$:/StoryList","list",null,["Engine hooks harness"]);
	},toolbar);
	return page.locator('.tc-tiddler-frame[data-tiddler-title="Engine hooks harness"]');
}

test("keeps simple-editor input and rerendering working without engine hooks", async ({page}) => {
	const frame = await openEditor(page,false);
	const input = frame.locator("textarea.hook-input");
	await input.fill("Simple editor text");
	await expect.poll(() => page.evaluate(() => $tw.wiki.getTiddlerText("Engine hooks source"))).toBe("Simple editor text");
	await page.evaluate(() => $tw.wiki.setText("$:/StoryList","list",null,[]));
	await expect(frame).toHaveCount(0);
	await page.evaluate(() => $tw.wiki.setText("$:/StoryList","list",null,["Engine hooks harness"]));
	await expect(input).toHaveValue("Simple editor text");
});

test("keeps framed-editor typing and toolbar text operations working", async ({page}) => {
	const frame = await openEditor(page,true);
	const input = frame.frameLocator("iframe.hook-input").locator("textarea");
	await input.click();
	await input.press("ControlOrMeta+a");
	await input.pressSequentially("Framed editor text");
	await expect.poll(() => page.evaluate(() => $tw.wiki.getTiddlerText("Engine hooks source"))).toBe("Framed editor text");
	await input.press("ControlOrMeta+a");
	await frame.locator(".hook-bold").click();
	await expect(input).toHaveValue("''Framed editor text''");
	await expect.poll(() => page.evaluate(() => $tw.wiki.getTiddlerText("Engine hooks source"))).toBe("''Framed editor text''");
});
