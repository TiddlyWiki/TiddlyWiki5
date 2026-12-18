"use strict";

const {test,expect} = require("@playwright/test");
const {execFileSync} = require("child_process");
const {resolve} = require("path");
const {pathToFileURL} = require("url");

test("auto-clamped popups stay usable in a clipped editor",async ({page},testInfo) => {
	const output = testInfo.outputPath("popup-wiki");
	execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
		"--render","$:/core/save/all","empty.html","text/plain"],{cwd: resolve(__dirname,"../..")});
	await page.route(/^https?:/,(route) => route.abort());
	await page.setViewportSize({width: 420,height: 300});
	await page.goto(pathToFileURL(resolve(output,"empty.html")).href);
	await page.evaluate(() => {
		const parser = $tw.wiki.parseText("text/vnd.tiddlywiki",`<div id="clip"><div id="panel">
<$button popup="$:/state/test-menu" popupAbsCoords={{Absolute}}>Preview</$button>
<$reveal state="$:/state/test-menu" type="popup" clamp="auto" position={{Position}} retain="yes"><div id="menu">Options</div></$reveal>
</div></div>`), widget = $tw.wiki.makeWidget(parser,{document});
		widget.render(document.body,null);
		$tw.wiki.addEventListener("change",(changes) => widget.refresh(changes));
	});
	await page.addStyleTag({content: `
		#clip { position:fixed; inset:0; overflow:auto; background:white; z-index:10000 }
		#panel { position:relative; height:300px }
		#panel button { position:absolute; top:130px; left:145px; width:96px; height:32px }
		#menu { width:190px; height:180px; background:#eee; max-width:var(--tw-popup-width);
			max-height:var(--tw-popup-height); overflow:auto }
	`});
	const button = page.locator("#panel button"), menu = page.locator("#menu");
	async function checkPlacement(above) {
		await expect.poll(() => menu.evaluate((el,above) => {
			const m = el.getBoundingClientRect(), b = document.querySelector("#panel button").getBoundingClientRect();
			return m.width > 0 && m.height > 0 && m.left >= 0 && m.right <= innerWidth &&
				m.top >= 0 && m.bottom <= innerHeight && (above ? m.bottom <= b.top : m.top >= b.bottom);
		},above)).toBe(true);
	}
	async function checkToggle(absolute) {
		await page.evaluate((value) => $tw.wiki.setText("Absolute","text",null,value),absolute);
		await button.click();
		await checkPlacement(false);
		// A second real click must reach the button, not the menu.
		await button.click();
		await expect(menu).toBeHidden();
	}
	await checkToggle("no");
	await checkToggle("yes");
	await page.evaluate(() => {
		$tw.wiki.setText("Absolute","text",null,"no");
		$tw.wiki.setText("Position","text",null,"belowright");
	});
	await page.addStyleTag({content: "#panel button {left:313px;top:210px}"});
	await button.click();
	await checkPlacement(true);
	await button.click();
	await page.evaluate(() => {
		$tw.wiki.setText("Position","text",null,"below");
		document.querySelector("#panel").style.height = "760px";
		document.querySelector("#clip").scrollTop = 200;
	});
	await page.addStyleTag({content: "#panel button {left:145px;top:420px} #menu {height:32px;max-height:none}"});
	await button.click();
	await checkPlacement(false);
	await menu.evaluate((el) => el.style.height = "112px");
	await checkPlacement(true);
	await page.locator("#clip").evaluate((el) => el.scrollTop = 350);
	await checkPlacement(false);
	await page.setViewportSize({width: 300,height: 250});
	await checkPlacement(false);
	await button.click();
	await expect(menu).toBeHidden();
});
