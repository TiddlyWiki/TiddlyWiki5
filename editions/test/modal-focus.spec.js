"use strict";

const {test, expect} = require("@playwright/test");
const {execFileSync} = require("child_process");
const {resolve} = require("path");
const {pathToFileURL} = require("url");

const repoRoot = resolve(__dirname,"../..");
let wikiUrl;

test.beforeAll(({browserName},testInfo) => {
	const output = testInfo.outputPath(browserName + "-modal-wiki");
	execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
		"--render","$:/core/save/all","empty.html","text/plain"],{cwd: repoRoot});
	wikiUrl = pathToFileURL(resolve(output,"empty.html")).href;
});

test("focuses an edit-text widget with focus=yes inside a modal", async ({page}) => {
	await page.route("http://**/*",(route) => route.abort());
	await page.route("https://**/*",(route) => route.abort());
	await page.goto(wikiUrl,{waitUntil: "domcontentloaded"});
	await expect(page.locator(".tc-site-title")).toBeVisible();
	await page.evaluate(() => {
		$tw.wiki.addTiddler({title: "Focus modal", text: '<$edit-text tiddler="Focus target" tag="input" focus="yes" class="modal-input"/>'});
		$tw.rootWidget.dispatchEvent({type: "tm-modal", param: "Focus modal"});
	});
	await expect(page.locator(".tc-modal input.modal-input")).toBeFocused();
});
