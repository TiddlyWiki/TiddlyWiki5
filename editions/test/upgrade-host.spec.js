/*
Tests that a wiki can have itself upgraded by an upgrade page shown in a modal, checks what comes back and saves it when asked
*/

const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

const PASSWORD = "secret";

// An upgrade page that returns whatever the test asks it to
const FAKE_PAGE = `<!doctype html>
<meta charset="utf-8">
<script>
window.addEventListener("message",function(event) {
	if(event.data.verb === "UPGRADE-OPEN") {
		window.wiki = event.data.body;
		window.port = event.ports[0];
	}
});
window.parent.postMessage({verb: "UPGRADE-READY", version: "99.0.0"},"*");
</script>`;

// An upgrade page that never says that it is ready
const SILENT_PAGE = "<!doctype html>";

let tempDir, servers, origin, otherOrigin;

// Files written by PUT requests, and how the next request for a path under /dav/ is answered
const written = new Map();

function runTiddlyWiki(root,edition,args,plugins) {
	execFileSync(process.execPath,[path.join(root,"tiddlywiki.js")].concat(plugins || [],[
		path.join(root,"editions",edition),
		"--output",tempDir
	],args));
}

async function startServer() {
	const server = http.createServer((request, response) => {
		// Stands in for an upgrade page that has been redirected to another origin
		if(request.url === "/redirect.html") {
			response.writeHead(302,{"Location": otherOrigin + "/fake.html"});
			response.end();
			return;
		}
		// Paths under /dav/ can be overwritten with PUT, except those ending in -readonly
		const dav = request.url.startsWith("/dav/");
		if(dav && request.method === "OPTIONS") {
			response.writeHead(200,{"DAV": "1"});
			response.end();
			return;
		}
		if(dav && request.method === "PUT") {
			const chunks = [];
			request.on("data",(chunk) => chunks.push(chunk));
			request.on("end",() => {
				if(request.url.endsWith("-readonly")) {
					response.writeHead(403);
				} else {
					written.set(request.url,Buffer.concat(chunks));
					response.writeHead(204);
				}
				response.end();
			});
			return;
		}
		// A name after ~ keeps the files written by different tests apart
		const file = path.join(tempDir,path.basename(request.url).split("~")[0]);
		let body = written.get(request.url) || ({"/fake.html": FAKE_PAGE, "/silent.html": SILENT_PAGE}[request.url] || null);
		if(!body && fs.existsSync(file) && fs.statSync(file).isFile()) {
			body = fs.readFileSync(file);
		}
		// The TiddlyWeb sync adaptor asks for things that this server does not have
		if(!body) {
			response.writeHead(404);
			response.end();
			return;
		}
		response.writeHead(200,{"Content-Type": "text/html; charset=utf-8"});
		response.end(body);
	});
	await new Promise((resolve) => {
		server.listen(0,"127.0.0.1",resolve);
	});
	return server;
}

test.beforeAll(async () => {
	tempDir = fs.mkdtempSync(path.join(os.tmpdir(),"tw-upgrade-host-"));
	const root = path.resolve(__dirname,"..","..");
	runTiddlyWiki(root,"upgrade",["--build","upgrade"]);
	const tiddlerPath = path.join(tempDir,"user.tid");
	fs.writeFileSync(tiddlerPath,"title: User tiddler\n\nHello from the host wiki\n");
	runTiddlyWiki(root,"empty",["--load",tiddlerPath,"--render","$:/core/save/all","plain.html","text/plain"]);
	runTiddlyWiki(root,"empty",["--load",tiddlerPath,"--password",PASSWORD,"--render","$:/core/save/all","encrypted.html","text/plain"]);
	runTiddlyWiki(root,"empty",["--render","$:/core/save/all","server.html","text/plain"],["+plugins/tiddlywiki/tiddlyweb"]);
	servers = [await startServer(),await startServer()];
	[origin,otherOrigin] = servers.map((server) => "http://127.0.0.1:" + server.address().port);
});

test.afterAll(() => {
	(servers || []).forEach((server) => {
		server.closeAllConnections();
		server.close();
	});
	fs.rmSync(tempDir,{recursive: true, force: true});
});

async function loadHost(page,url,password) {
	await page.goto(url);
	if(password) {
		await page.fill("input[name=password]",password);
		await page.press("input[name=password]","Enter");
	}
	await page.waitForFunction(() => window.$tw && window.$tw.pageContainer);
}

function startUpgrade(page,url) {
	return page.evaluate((url) => {
		window.$tw.wiki.addTiddler({title: "$:/config/Upgrade/URL", text: url});
		window.$tw.rootWidget.dispatchEvent({type: "tm-upgrade-wiki"});
	},url);
}

function confirmUpgrade(page) {
	return page.locator(".tc-modal-body").getByRole("button",{name: "Continue"}).click();
}

async function startAndConfirm(page,url) {
	await startUpgrade(page,url);
	await confirmUpgrade(page);
}

function saveButton(page) {
	return page.locator(".tc-modal-body").getByRole("button",{name: "Save upgraded wiki"});
}

function status(page) {
	return page.evaluate(() => window.$tw.wiki.getTiddlerText("$:/temp/upgrade-host/status"));
}

// The frame of the upgrade page. elementHandle.contentFrame() fails in Firefox for a frame from another origin, so it is found among the frames of the page
async function findUpgradeFrame(page) {
	await page.waitForSelector("iframe.tc-upgrade-frame");
	await expect.poll(() => page.frames().length).toBe(2);
	return page.frames().find((frame) => frame !== page.mainFrame());
}

async function upgradeFrame(page) {
	const frame = await findUpgradeFrame(page);
	await frame.waitForFunction(() => window.$tw && window.$tw.pageContainer,undefined,{polling: 100});
	return frame;
}

async function fakeFrame(page) {
	await expect.poll(() => status(page)).toBe("upgrading");
	return findUpgradeFrame(page);
}

// Upgrade in the frame and send the result back
async function upgradeAndSend(page,password) {
	const frame = await upgradeFrame(page);
	if(password) {
		await frame.fill("input[name=password]",password);
		await frame.press("input[name=password]","Enter");
	}
	await frame.getByRole("button",{name: "Upgrade", exact: true}).click();
	await frame.getByRole("button",{name: "Continue to save"}).click();
}

function addTiddler(page,title) {
	return page.evaluate((title) => window.$tw.wiki.addTiddler({title: title, text: "Not yet saved"}),title);
}

function isDirty(page) {
	return page.evaluate(() => window.$tw.saverHandler.isDirty());
}

// Load the wiki from a server that accepts PUT, once the put saver has found that out
async function loadDavHost(page,url,password) {
	await loadHost(page,url,password);
	await page.waitForFunction(() => window.$tw.saverHandler && window.$tw.saverHandler.savers.some((saver) => saver.serverAcceptsPuts));
}

["http","file"].forEach((protocol) => {
	const hostUrl = (name) => (protocol === "file" ? pathToFileURL(path.join(tempDir,name)).href : otherOrigin + "/" + name);

	test.describe(protocol + " host that cannot overwrite itself",() => {
		test("a wiki is sent with its unsaved changes, and the upgraded wiki is downloaded", async ({ page, browserName }) => {
			test.skip(browserName === "firefox" && protocol === "file","Playwright cannot run script in an HTTP frame inside a file: page in Firefox, although the frame loads. Checked by hand instead");
			await loadHost(page,hostUrl("plain.html"));
			await addTiddler(page,"Unsaved tiddler");
			await startUpgrade(page,origin + "/upgrade.html");
			await expect(page.locator(".tc-modal-header")).toHaveText("Upgrade this wiki");
			await expect(page.locator(".tc-modal")).toContainText(origin);
			// Nothing is loaded until the user has been warned
			await expect(page.locator(".tc-modal")).toContainText("unsaved changes might be lost");
			await expect(page.locator("iframe.tc-upgrade-frame")).toHaveCount(0);
			await confirmUpgrade(page);
			await upgradeAndSend(page);
			await expect.poll(() => status(page)).toBe("valid");
			// The upgrade page is closed as soon as its result arrives
			await expect(page.locator("iframe.tc-upgrade-frame")).toHaveCount(0);
			const download = page.waitForEvent("download");
			await saveButton(page).click();
			const text = fs.readFileSync(await (await download).path(),"utf8");
			expect(text).toContain("Unsaved tiddler");
			await expect.poll(() => status(page)).toBe("saved");
			await expect(page.locator(".tc-modal")).toContainText("replace this file with the downloaded one");
			await expect(page.locator(".tc-modal-footer button")).toHaveCount(0);
		});
	});
});

[
	{name: "a plain wiki", file: "plain.html", password: null},
	{name: "an encrypted wiki", file: "encrypted.html", password: PASSWORD}
].forEach((wiki) => {
	test(wiki.name + " is overwritten with the upgraded wiki and reloaded", async ({ page }) => {
		const url = "/dav/" + wiki.file + "~" + test.info().workerIndex;
		await loadDavHost(page,origin + url,wiki.password);
		await addTiddler(page,"Unsaved tiddler");
		await startAndConfirm(page,origin + "/upgrade.html");
		await upgradeAndSend(page,wiki.password);
		await expect.poll(() => status(page)).toBe("valid");
		// Nothing is written until the user asks
		expect(written.has(url)).toBe(false);
		await saveButton(page).click();
		await expect.poll(() => status(page)).toBe("saved");
		const text = written.get(url).toString("utf8");
		expect(text.includes("Unsaved tiddler")).toBe(!wiki.password);
		await expect(page.locator(".tc-modal")).toContainText("refresh the page");
		await expect(page.locator(".tc-modal-footer button")).toHaveCount(0);
		await expect(page.locator("iframe.tc-upgrade-frame")).toHaveCount(0);
		// The save clears the unsaved changes, as any save does, and later changes are tracked again
		expect(await isDirty(page)).toBe(false);
		await addTiddler(page,"Later tiddler");
		await expect.poll(() => isDirty(page)).toBe(true);
		page.on("dialog",(dialog) => dialog.accept());
		await page.reload();
		if(wiki.password) {
			await page.fill("input[name=password]",wiki.password);
			await page.press("input[name=password]","Enter");
		}
		await page.waitForFunction(() => window.$tw && window.$tw.pageContainer);
		expect(await page.evaluate(() => window.$tw.wiki.getTiddlerText("Unsaved tiddler"))).toBe("Not yet saved");
	});
});

// Have the fake upgrade page return results. They are sent later, because the first one removes the frame
function sendResults(frame,bodies) {
	return frame.evaluate((bodies) => {
		setTimeout(() => bodies.forEach((body) => window.port.postMessage({verb: "UPGRADE-RESULT", body: body})),50);
	},bodies);
}

async function startWithFakePage(page,url) {
	await loadDavHost(page,origin + url);
	await startAndConfirm(page,origin + "/fake.html");
	return fakeFrame(page);
}

test("a saver error is shown as usual, and saving can be tried again", async ({ page }) => {
	const messages = [];
	page.on("dialog",(dialog) => {
		messages.push(dialog.message());
		dialog.accept();
	});
	const frame = await startWithFakePage(page,"/dav/plain.html~error-readonly");
	await sendResults(frame,[fakeWiki("99.0.0")]);
	await saveButton(page).click();
	await expect.poll(() => messages.length).toBe(1);
	await saveButton(page).click();
	await expect.poll(() => messages.length).toBe(2);
	expect(await status(page)).toBe("valid");
});

test("changes made during the upgrade do not stop the upgraded wiki being saved", async ({ page }) => {
	const url = "/dav/plain.html~changed",
		frame = await startWithFakePage(page,url);
	await addTiddler(page,"Newer tiddler");
	// A second result does not replace the first
	await sendResults(frame,[fakeWiki("99.0.0"),fakeWiki("99.0.1")]);
	await expect.poll(() => status(page)).toBe("valid");
	await saveButton(page).click();
	await expect.poll(() => status(page)).toBe("saved");
	expect(written.get(url).toString("utf8")).toBe(fakeWiki("99.0.0"));
});

const PLAIN_STORE = "<script class=\"tiddlywiki-tiddler-store\" type=\"application/json\">[]<\/script>";

function fakeWiki(version) {
	return "<!doctype html><html><meta name=\"tiddlywiki-version\" content=\"" + version + "\" />" + PLAIN_STORE + "</html>";
}

[
	{name: "a file that is not a wiki", body: "<html></html>", reason: "not-a-wiki", message: "complete TiddlyWiki file"},
	{name: "an older wiki", body: fakeWiki("5.0.0"), reason: "older", message: "older version"}
].forEach((bad) => {
	test(bad.name + " is rejected and not offered for saving, and only one result is accepted", async ({ page }) => {
		await loadHost(page,origin + "/plain.html");
		await startAndConfirm(page,origin + "/fake.html");
		const frame = await fakeFrame(page);
		await sendResults(frame,[bad.body,fakeWiki("99.0.0")]);
		await expect.poll(() => status(page)).toBe(bad.reason);
		await expect(page.locator(".tc-modal")).toContainText(bad.message);
		await expect(page.locator("iframe.tc-upgrade-frame")).toHaveCount(0);
		await expect(saveButton(page)).toHaveCount(0);
		await page.waitForTimeout(300);
		expect(await status(page)).toBe(bad.reason);
	});
});

test("a plain result for an encrypted wiki is rejected", async ({ page }) => {
	await loadHost(page,origin + "/encrypted.html",PASSWORD);
	await startAndConfirm(page,origin + "/fake.html");
	const frame = await fakeFrame(page);
	await sendResults(frame,[fakeWiki("99.0.0")]);
	await expect.poll(() => status(page)).toBe("not-encrypted");
	await expect(saveButton(page)).toHaveCount(0);
});

test("an upgrade page at another origin than its address gets no wiki", async ({ page }) => {
	await page.clock.install();
	await loadHost(page,origin + "/plain.html");
	await startAndConfirm(page,origin + "/redirect.html");
	const frame = await findUpgradeFrame(page);
	await frame.waitForURL(otherOrigin + "/fake.html");
	await frame.waitForLoadState();
	await page.clock.fastForward(31000);
	await expect.poll(() => status(page)).toBe("timeout");
	expect(await frame.evaluate(() => window.wiki)).toBeUndefined();
});

test("an address that is not HTTP or HTTPS is refused", async ({ page }) => {
	await loadHost(page,origin + "/plain.html");
	await startUpgrade(page,"file:///tmp/upgrade.html");
	await expect(page.locator(".tc-modal")).toContainText("must start with");
	await expect(page.locator("iframe.tc-upgrade-frame")).toHaveCount(0);
});

// Open the Control Panel and return it, with the captions of its tabs
async function openControlPanel(page) {
	await page.evaluate(() => window.$tw.wiki.addTiddler({title: "$:/StoryList", list: "$:/ControlPanel"}));
	const panel = page.locator("[data-tiddler-title='$:/ControlPanel']"),
		tabs = panel.locator(".tc-tab-buttons").first().getByRole("tab");
	await expect(tabs.first()).toBeVisible();
	return {panel, captions: (await tabs.allTextContents()).map((caption) => caption.trim())};
}

test("the Upgrade tab follows the Saving tab, and its button starts an upgrade", async ({ page }) => {
	await loadHost(page,origin + "/plain.html");
	const {panel, captions} = await openControlPanel(page);
	expect(captions.indexOf("Upgrade")).toBe(captions.indexOf("Saving") + 1);
	await panel.getByRole("tab",{name: "Upgrade", exact: true}).click();
	await panel.getByRole("button",{name: "Upgrade this wiki"}).click();
	await expect(page.locator(".tc-modal")).toContainText("unsaved changes might be lost");
});

test("a wiki with the TiddlyWeb sync adaptor has no Upgrade tab", async ({ page }) => {
	// The sync adaptor is only used over HTTP
	await loadHost(page,origin + "/server.html");
	expect(await page.evaluate(() => !!window.$tw.syncadaptor)).toBe(true);
	const {captions} = await openControlPanel(page);
	expect(captions).toContain("Saving");
	expect(captions).not.toContain("Upgrade");
});

// Open the Upgrade tab and click its button
async function startFromTab(page) {
	const {panel} = await openControlPanel(page);
	await panel.getByRole("tab",{name: "Upgrade", exact: true}).click();
	await panel.getByRole("button",{name: "Upgrade this wiki"}).click();
}

function setUpgradeUrl(page,url) {
	return page.evaluate((url) => window.$tw.wiki.addTiddler({title: "$:/config/Upgrade/URL", text: url}),url);
}

async function closeModal(page) {
	await page.locator(".tc-modal-footer").getByRole("button",{name: "Close"}).click();
	await expect(page.locator(".tc-modal")).toHaveCount(0);
}

test("an upgrade started from the Upgrade tab can be completed", async ({ page }) => {
	const url = "/dav/plain.html~tab";
	await loadDavHost(page,origin + url);
	await setUpgradeUrl(page,origin + "/upgrade.html");
	await startFromTab(page);
	await confirmUpgrade(page);
	await upgradeAndSend(page);
	await expect.poll(() => status(page)).toBe("valid");
	expect(written.has(url)).toBe(false);
	await saveButton(page).click();
	await expect.poll(() => status(page)).toBe("saved");
	expect(written.has(url)).toBe(true);
});

// The steps at which the user can give up, and how to get to each of them after clicking the button
[
	{step: "before confirming", page: "/fake.html", reach: async (page) => {
		await expect.poll(() => status(page)).toBe("confirm");
	}},
	{step: "while connecting", page: "/silent.html", reach: async (page) => {
		await confirmUpgrade(page);
		await expect.poll(() => status(page)).toBe("connecting");
	}},
	{step: "while upgrading", page: "/fake.html", reach: async (page) => {
		await confirmUpgrade(page);
		await fakeFrame(page);
		await expect(page.locator(".tc-modal-body")).toContainText("Follow the steps below to upgrade your wiki");
	}},
	{step: "before saving the result", page: "/fake.html", reach: async (page) => {
		await confirmUpgrade(page);
		await sendResults(await fakeFrame(page),[fakeWiki("99.0.0")]);
		await expect.poll(() => status(page)).toBe("valid");
		// The message box must not make the modal scroll sideways
		expect(await page.locator(".tc-modal-body").evaluate((body) => body.scrollWidth <= body.clientWidth)).toBe(true);
	}},
	{step: "after a rejected result", page: "/fake.html", reach: async (page) => {
		await confirmUpgrade(page);
		await sendResults(await fakeFrame(page),["<html></html>"]);
		await expect.poll(() => status(page)).toBe("not-a-wiki");
	}},
	{step: "after a timeout", page: "/silent.html", reach: async (page) => {
		await confirmUpgrade(page);
		await expect.poll(() => status(page)).toBe("connecting");
		await page.clock.fastForward(31000);
		await expect.poll(() => status(page)).toBe("timeout");
	}}
].forEach((cancel,index) => {
	test("closing " + cancel.step + " writes nothing, and another upgrade can start", async ({ page }) => {
		const url = "/dav/plain.html~cancel" + index,
			downloads = [];
		page.on("download",(download) => downloads.push(download));
		await page.clock.install();
		await loadDavHost(page,origin + url);
		await setUpgradeUrl(page,origin + cancel.page);
		await startFromTab(page);
		await cancel.reach(page);
		await closeModal(page);
		expect(await status(page)).toBeUndefined();
		await expect(page.locator("iframe.tc-upgrade-frame")).toHaveCount(0);
		expect(written.has(url)).toBe(false);
		expect(downloads).toHaveLength(0);
		await startFromTab(page);
		await expect.poll(() => status(page)).toBe("confirm");
	});
});

test("closing while connecting stops the wait for the upgrade page", async ({ page }) => {
	await page.clock.install();
	await loadHost(page,origin + "/plain.html");
	await startAndConfirm(page,origin + "/silent.html");
	await closeModal(page);
	await startUpgrade(page,origin + "/silent.html");
	await page.clock.fastForward(31000);
	expect(await status(page)).toBe("confirm");
});

test("a save that finishes after the modal is closed does not affect the next upgrade", async ({ page }) => {
	const url = "/dav/plain.html~slow";
	let release;
	const gate = new Promise((resolve) => {
		release = resolve;
	});
	// Hold back the saving of the upgraded wiki
	await page.route("**" + url,async (route) => {
		if(route.request().method() === "PUT") {
			await gate;
		}
		await route.continue();
	});
	const frame = await startWithFakePage(page,url);
	await sendResults(frame,[fakeWiki("99.0.0")]);
	await expect.poll(() => status(page)).toBe("valid");
	const put = page.waitForRequest((request) => request.method() === "PUT");
	await saveButton(page).click();
	await put;
	await closeModal(page);
	await startUpgrade(page,origin + "/fake.html");
	release();
	await expect(page.locator(".tc-notification").filter({hasText: "Saved wiki"})).toBeVisible();
	expect(await status(page)).toBe("confirm");
});
