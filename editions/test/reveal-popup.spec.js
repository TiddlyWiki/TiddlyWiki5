"use strict";

const {test,expect} = require("@playwright/test");
const {execFileSync} = require("child_process");
const {resolve} = require("path");
const {pathToFileURL} = require("url");

test.beforeEach(async ({page},testInfo) => {
	const output = testInfo.outputPath("popup-wiki");
	execFileSync(process.execPath,["tiddlywiki.js","editions/empty","--output",output,
		"--render","$:/core/save/all","empty.html","text/plain"],{cwd: resolve(__dirname,"../..")});
	await page.route(/^https?:/,(route) => route.abort());
	await page.setViewportSize({width: 420,height: 300});
	await page.goto(pathToFileURL(resolve(output,"empty.html")).href);
});

test("auto-clamped popups stay usable in a clipped editor",async ({page}) => {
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
	await page.locator("#panel").evaluate((el) => el.dir = "rtl");
	await button.click();
	await checkPlacement(false);
	await expect.poll(() => menu.evaluate((el) => el.getBoundingClientRect().right -
		document.querySelector("#panel button").getBoundingClientRect().right)).toBe(0);
	await button.click();
	await page.locator("#panel").evaluate((el) => el.dir = "ltr");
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

test("changing clamp repositions an open popup and stops the old watcher",async ({page}) => {
	const positions = await page.evaluate(() => {
		$tw.wiki.addTiddlers([{title: "Mode",text: "none"},{title: "Anchor",text: "(400,100,20,20)"}]);
		const parser = $tw.wiki.parseText("text/vnd.tiddlywiki","<$reveal type=\"popup\" stateTitle=\"Anchor\" clamp={{Mode}} style=\"width:100px\">Menu</$reveal>"),
			widget = $tw.wiki.makeWidget(parser,{document});
		widget.render(document.body,null);
		const popup = () => document.querySelector(".tc-popup");
		const results = [popup().style.left];
		let auto;
		for(const mode of["auto","none"]) {
			$tw.wiki.setText("Mode","text",null,mode);
			widget.refresh({Mode: {modified: true}});
			results.push(popup().style.left);
			if(mode === "auto") {
				auto = popup();
			}
		}
		auto.style.left = "37px";
		window.dispatchEvent(new Event("resize"));
		results.push(auto.style.left);
		return results;
	});
	expect(positions[0]).toBe("400px");
	expect(parseFloat(positions[1])).toBeLessThanOrEqual(320);
	expect(positions[2]).toBe("400px");
	expect(positions[3]).toBe("37px");
});

test("plugin attribute changes reposition an open popup without replacing its contents",async ({page}) => {
	const events = await page.evaluate(() => {
		const calls = [];
		$tw.modules.define("$:/test/gap.js","popup-positioner",{
			"test-panel"(widget,node) {
				node.style.left = widget.getAttribute("gap") + "px";
				return () => calls.push("stop panel");
			},
			"test-gap": {
				after(result,state,options) {result.left = Number(options.widget.getAttribute("gap"));},
				watch() {return () => calls.push("stop modifier");}
			}
		});
		$tw.wiki.addTiddlers([{title: "Gap",text: "10"},{title: "Anchor",text: "(80,100,20,20)"}]);
		const parser = $tw.wiki.parseText("text/vnd.tiddlywiki",`<$reveal type="popup" stateTitle="Anchor" clamp="test-panel" gap={{Gap}}>Panel</$reveal>
<$reveal type="popup" stateTitle="Anchor" clamp="auto" popupModifiers="test-gap" gap={{Gap}}>Menu</$reveal>`),
			widget = $tw.wiki.makeWidget(parser,{document});
		widget.render(document.body,null);
		const nodes = Array.from(document.querySelectorAll(".tc-popup"));
		calls.push(...nodes.map((node) => node.style.left));
		$tw.wiki.setText("Gap","text",null,"30");
		widget.refresh({Gap: {modified: true}});
		calls.push(...nodes.map((node) => node.isConnected && node.style.left));
		widget.destroy();
		return calls;
	});
	expect(events).toEqual(["10px","10px","stop panel","stop modifier","30px","30px","stop panel","stop modifier"]);
});

test("modifiers share auto placement, compose in order and dispose on close",async ({page}) => {
	const result = await page.evaluate(() => {
		const title = "$:/state/modifiers", events = [];
		$tw.modules.define("$:/test/modifiers.js","popup-positioner",{
			"test-limit": {before(state) {state.bounds.bottom = 155;}},
			"test-label": {
				after(result,state,options) {
					options.floating.dataset.side = result.position;
				},
				watch(update) {
					events.push("watch");
					window.addEventListener("test-update",update);
					return () => {
						events.push("stop");
						window.removeEventListener("test-update",update);
					};
				}
			}
		});
		let gap = 3;
		$tw.hooks.addHook("th-popup-modifiers",(mods) => mods.concat({
			after(result) {result.top -= gap;}
		}));
		$tw.wiki.setText(title,"text",null,"(80,120,20,20)");
		const parser = $tw.wiki.parseText("text/vnd.tiddlywiki",`<$reveal type="popup" stateTitle="${title}" clamp="auto" popupModifiers="test-limit missing test-label" style="width:75px;height:40px">Menu</$reveal>`),
			widget = $tw.wiki.makeWidget(parser,{document});
		widget.render(document.body,null);
		const node = document.querySelector(".tc-popup");
		events.push(node.dataset.side,node.style.top);
		gap = 7;
		window.dispatchEvent(new Event("test-update"));
		events.push(node.style.top);
		widget.destroy();
		return events;
	});
	expect(result).toEqual(["watch","above","77px","73px","stop"]);
});

test("JS clients can follow a DOM anchor in a separate scroller",async ({page}) => {
	const result = await page.evaluate(async () => {
		const box = document.createElement("div");
		box.style.cssText = "position:fixed;top:15px;left:20px;width:360px;height:260px";
		box.innerHTML = '<div style="height:250px;overflow:auto"><div style="height:500px;padding-top:120px"><button>Event</button></div></div><div style="width:120px;height:32px">Preview</div>';
		document.body.appendChild(box);
		const reference = box.querySelector("button"), floating = box.lastElementChild,
			scroller = box.firstElementChild, options = {reference,floating},
			first = $tw.utils.positionPopup(options), stop = $tw.utils.watchPopup(options);
		scroller.scrollTop = 60;
		scroller.dispatchEvent(new Event("scroll"));
		await new Promise(requestAnimationFrame);
		const second = parseFloat(floating.style.top);
		stop();
		scroller.scrollTop = 75;
		scroller.dispatchEvent(new Event("scroll"));
		await new Promise(requestAnimationFrame);
		return [first.top-second,parseFloat(floating.style.top)-second];
	});
	expect(result[0]).toBeCloseTo(60,2);
	expect(result[1]).toBe(0);
});

test("scrolling keeps the opening coordinates until the popup reopens",async ({page}) => {
	const positions = await page.evaluate(async () => {
		const title = "$:/state/anchor-test",
			parser = $tw.wiki.parseText("text/vnd.tiddlywiki",`<$reveal type="popup" stateTitle="${title}" clamp="auto" retain="yes">Menu</$reveal>`),
			widget = $tw.wiki.makeWidget(parser,{document});
		function change(value) {
			$tw.wiki.setText(title,"text",null,value);
			widget.refresh({[title]: {modified: true}});
		}
		$tw.wiki.setText(title,"text",null,"(95,100,30,20)");
		widget.render(document.body,null);
		const node = document.querySelector(".tc-popup"), start = node.style.left;
		change("(275,100,30,20)");
		window.dispatchEvent(new Event("scroll"));
		window.dispatchEvent(new Event("resize"));
		await new Promise(requestAnimationFrame);
		const scrolled = node.style.left;
		change("");
		change("(275,100,30,20)");
		return [start,scrolled,node.style.left];
	});
	expect(positions).toEqual(["95px","95px","275px"]);
});

test("a plugin can position a popup and release it on update, close and destruction",async ({page}) => {
	const events = await page.evaluate(() => {
		const calls = [], title = "$:/state/position-test";
		$tw.modules.define("$:/test/positioner.js","popup-positioner",{
			"test-panel": function(widget,node) {
				calls.push(widget.popup.left);
				node.style.left = "37px";
				return () => calls.push("dispose");
			}
		});
		const parser = $tw.wiki.parseText("text/vnd.tiddlywiki",`<$reveal type="popup" stateTitle="${title}" clamp="test-panel" style={{PanelStyle}} retain="yes" updatePopupPosition="yes">Test</$reveal>`),
			widget = $tw.wiki.makeWidget(parser,{document});
		function change(value) {
			$tw.wiki.setText(title,"text",null,value);
			widget.refresh({[title]: {modified: true}});
		}
		$tw.wiki.setText(title,"text",null,"(10,10,20,20)");
		widget.render(document.body,null);
		const node = document.querySelector(".tc-popup");
		$tw.wiki.setText("PanelStyle","text",null,"color:blue");
		widget.refresh({PanelStyle: {modified: true}});
		calls.push(node.style.color,node.style.left);
		change("(20,10,20,20)");
		change("");
		change("(30,10,20,20)");
		widget.destroy();
		return calls;
	});
	expect(events).toEqual([10,"dispose",10,"blue","37px","dispose",20,"dispose",30,"dispose"]);
});

test("closing a nested popup leaves the parent open and stops its own updates",async ({page}) => {
	await page.evaluate(() => {
		const parser = $tw.wiki.parseText("text/vnd.tiddlywiki",`<div style="position:fixed; inset:0; z-index:10000;">
<$button popup="$:/state/outer">Open menu</$button>
<$reveal type="popup" state="$:/state/outer" clamp="auto" style="width:300px;height:180px;">
<$button class="tc-popup-keep" popup="$:/state/inner">More options</$button>
<$reveal type="popup" state="$:/state/inner" clamp="auto" retain="yes" class="test-inner">Nested menu</$reveal>
</$reveal>
</div>`), widget = $tw.wiki.makeWidget(parser,{document});
		widget.render(document.body,null);
		$tw.wiki.addEventListener("change",(changes) => widget.refresh(changes));
	});
	const outer = page.getByText("Open menu",{exact:true}), inner = page.getByText("More options",{exact:true}),
		menu = page.locator(".test-inner");
	await outer.click();
	await inner.click();
	await expect(menu).toBeVisible();
	await inner.click();
	await expect(menu).toBeHidden();
	await expect(inner).toBeVisible();
	expect(await menu.evaluate((node) => {
		node.style.left = "1234px";
		window.dispatchEvent(new Event("resize"));
		if(window.visualViewport) {
			window.visualViewport.dispatchEvent(new Event("scroll"));
		}
		return node.style.left;
	})).toBe("1234px");
	await outer.click();
	await expect(inner).toBeHidden();
});
