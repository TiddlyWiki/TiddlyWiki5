/*
Tests that the upgrade page, shown in an iframe, receives a wiki from the page that frames it and imports it as if it had been dropped on the page, and that it sends the upgraded wiki back

The framed tests run with the host page and the upgrade page on the same origin, on different origins, and loaded from local files
*/

const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

const PASSWORD = "secret";

// Host page that frames the upgrade page and sends it a wiki
const HOST_PAGE = `<!doctype html>
<meta charset="utf-8">
<script>
window.readyCount = 0;
window.addEventListener("message",function(event) {
	if(window.upgradeFrame && event.source === window.upgradeFrame.contentWindow && event.data && event.data.verb === "UPGRADE-READY") {
		window.readyCount++;
		window.readyVersion = event.data.version;
	}
});
window.frameUpgrade = function(url) {
	window.upgradeFrame = document.createElement("iframe");
	window.upgradeFrame.src = url;
	window.upgradeFrame.style.cssText = "width: 800px; height: 600px";
	document.body.appendChild(window.upgradeFrame);
};
// A page loaded from a local file has no origin that can be named
window.targetOrigin = function() {
	var url = new URL(window.upgradeFrame.src);
	return url.protocol === "file:" ? "*" : url.origin;
};
window.results = [];
window.sendWiki = function(body) {
	var channel = new MessageChannel();
	window.replyPort = channel.port1;
	window.replyPort.onmessage = function(event) {
		window.results.push(event.data);
	};
	window.upgradeFrame.contentWindow.postMessage({verb: "UPGRADE-OPEN", body: body},window.targetOrigin(),[channel.port2]);
};
</script>`;

// Where the host page and the upgrade page are loaded from. The behaviour of the upgrade page is tested with the first pair, which is how a hosted wiki meets tiddlywiki.com
const MAIN_PAIR = {name: "HTTP host, HTTP upgrade page on another origin", host: "otherHttp", upgrade: "http"};

const PAIRS = [
	MAIN_PAIR,
	{name: "HTTP host, HTTP upgrade page on the same origin", host: "http", upgrade: "http"},
	{name: "file: host, HTTP upgrade page", host: "file", upgrade: "http"},
	{name: "file: host, file: upgrade page", host: "file", upgrade: "file"}
];

let tempDir, servers, origin, hostUrls, upgradeUrls, wikis, upgradeVersion, upgradedWiki;

// Run TiddlyWiki in node, with the given arguments after the edition
function runTiddlyWiki(root,edition,args) {
	execFileSync(process.execPath,[
		path.join(root,"tiddlywiki.js"),
		path.join(root,"editions",edition),
		"--output",tempDir
	].concat(args));
}

test.beforeAll(async () => {
	tempDir = fs.mkdtempSync(path.join(os.tmpdir(),"tw-upgrade-receive-"));
	const root = path.resolve(__dirname,"..","..");
	runTiddlyWiki(root,"upgrade",["--build","upgrade"]);
	// Old wikis to upgrade, with a tiddler of their own
	const tiddlerPath = path.join(tempDir,"user.tid");
	fs.writeFileSync(tiddlerPath,"title: User tiddler\n\nHello from the old wiki\n");
	runTiddlyWiki(root,"empty",["--load",tiddlerPath,"--render","$:/core/save/all","plain.html","text/plain"]);
	runTiddlyWiki(root,"empty",["--load",tiddlerPath,"--password",PASSWORD,"--render","$:/core/save/all","encrypted.html","text/plain"]);
	// A wiki without the upgrade plugin, holding the widget that would receive one
	const dropzonePath = path.join(tempDir,"dropzone.tid");
	fs.writeFileSync(dropzonePath,"title: Dropzone\ntags: $:/tags/AboveStory\n\n<$upgrade-dropzone>Dropzone</$upgrade-dropzone>\n");
	runTiddlyWiki(root,"empty",["--load",dropzonePath,"--render","$:/core/save/all","ordinary.html","text/plain"]);
	wikis = {};
	["plain","encrypted"].forEach((name) => {
		wikis[name] = fs.readFileSync(path.join(tempDir,name + ".html"),"utf8");
	});
	expect(wikis.encrypted).toContain("encryptedStoreArea");
	upgradeVersion = require(path.join(root,"package.json")).version;
	fs.writeFileSync(path.join(tempDir,"host.html"),HOST_PAGE);
	// Two servers give two origins. The second is also reached by another host name, so that it is another site too
	servers = [await startServer(),await startServer()];
	origin = "http://127.0.0.1:" + servers[0].address().port;
	hostUrls = {
		http: origin + "/host.html",
		otherHttp: "http://localhost:" + servers[1].address().port + "/host.html",
		file: pathToFileURL(path.join(tempDir,"host.html")).href
	};
	upgradeUrls = {
		http: origin + "/upgrade.html",
		file: pathToFileURL(path.join(tempDir,"upgrade.html")).href
	};
});

async function startServer() {
	const server = http.createServer((request, response) => {
		response.writeHead(200,{"Content-Type": "text/html; charset=utf-8"});
		if(request.url === "/upgrade.html") {
			response.end(fs.readFileSync(path.join(tempDir,"upgrade.html")));
		} else {
			response.end(request.url === "/upgraded.html" ? upgradedWiki : HOST_PAGE);
		}
	});
	// No address is given, so that localhost reaches the server over IPv4 and IPv6
	await new Promise((resolve) => {
		server.listen(0,resolve);
	});
	return server;
}

test.afterAll(() => {
	(servers || []).forEach((server) => {
		server.closeAllConnections();
		server.close();
	});
	fs.rmSync(tempDir,{recursive: true, force: true});
});

function waitForWiki(frame) {
	// Poll on a timer: animation frames are paused in cross origin iframes that are out of view
	return frame.waitForFunction(() => window.$tw && window.$tw.pageContainer,undefined,{polling: 100});
}

// Load the host page and frame the upgrade page in it
async function frameUpgrade(page,pair) {
	await page.goto(hostUrls[pair.host]);
	await page.evaluate((url) => window.frameUpgrade(url),upgradeUrls[pair.upgrade]);
	await expect.poll(() => page.frames().length).toBe(2);
	const frame = page.frames()[1];
	await waitForWiki(frame);
	return frame;
}

// The wiki with its tiddler under another title, in its store and everywhere else
function withTitle(body,title) {
	return body.split("User tiddler").join(title);
}

function sendWiki(page,body) {
	return page.evaluate((body) => window.sendWiki(body),body);
}

function waitForPendingImport(frame) {
	return frame.waitForFunction(() => {
		const tiddler = window.$tw.wiki.getTiddler("$:/Import");
		return !!tiddler && tiddler.fields.status === "pending";
	},undefined,{polling: 100});
}

// The import tiddler, without the fields that vary between runs
function readImport(frame) {
	return frame.evaluate(() => {
		const tiddler = window.$tw.wiki.getTiddler("$:/Import");
		return tiddler ? JSON.parse(JSON.stringify(tiddler.fields)) : null;
	});
}

function importedTitles(importFields) {
	return Object.keys(JSON.parse(importFields.text).tiddlers).sort();
}

function enterPassword(frame,password) {
	return frame.fill("input[name=password]",password).then(() => frame.press("input[name=password]","Enter"));
}

// Wait until the window has handled the messages that were sent to it before this call
function flushMessages(target) {
	return target.evaluate(() => new Promise((resolve) => {
		window.addEventListener("message",function onMessage(event) {
			if(event.data && event.data.flush) {
				window.removeEventListener("message",onMessage);
				resolve();
			}
		});
		window.postMessage({flush: true},"*");
	}));
}

// Drop a wiki on the page of a frame or window, by default on the dropzone around the whole page
function dropFile(frame,body,selector = ".tc-dropzone") {
	return frame.evaluate(([body,selector]) => {
		const dataTransfer = new DataTransfer();
		dataTransfer.items.add(new File([body],"wiki.html",{type: "text/html"}));
		document.querySelector(selector).dispatchEvent(new DragEvent("drop",{dataTransfer: dataTransfer, bubbles: true, cancelable: true}));
	},[body,selector]);
}

// Drop a wiki on an upgrade page that is not framed, entering the password if it has one, and return the import
async function dropWiki(page,url,body,password) {
	await page.goto(url);
	await waitForWiki(page);
	await dropFile(page,body);
	if(password) {
		await enterPassword(page,password);
	}
	await waitForPendingImport(page);
	return readImport(page);
}

// Import the wiki sent by the host, or dropped on the framed page, and upgrade it
async function upgrade(frame,password) {
	if(password) {
		await enterPassword(frame,password);
	}
	await waitForPendingImport(frame);
	await frame.getByRole("button",{name: "Upgrade", exact: true}).click();
	await expect(frame.getByText(/Upgrade completed|Your wiki has been upgraded/)).toBeVisible();
}

function sendButton(frame) {
	return frame.getByRole("button",{name: "Continue to save"});
}

function downloadButton(frame) {
	return frame.getByRole("button",{name: "Save upgraded"});
}

// Click Continue to save and return the wiki that the host receives
async function sendBack(page,frame) {
	await sendButton(frame).click();
	await expect.poll(() => page.evaluate(() => window.results.length)).toBe(1);
	const result = await page.evaluate(() => window.results[0]);
	expect(result.verb).toBe("UPGRADE-RESULT");
	return result.body;
}

// Open a wiki that the host received, and return what it holds
async function openResult(page,body,password) {
	upgradedWiki = body;
	await page.goto(origin + "/upgraded.html");
	if(password) {
		await enterPassword(page,password);
	}
	await waitForWiki(page);
	return page.evaluate(() => ({
		version: window.$tw.version,
		userText: window.$tw.wiki.getTiddlerText("User tiddler"),
		hasImport: !!window.$tw.wiki.getTiddler("$:/Import"),
		hasSendStatus: !!window.$tw.wiki.getTiddler("$:/temp/upgrade/send-status"),
		hasUpgradePlugin: !!window.$tw.wiki.getTiddler("$:/plugins/tiddlywiki/upgrade")
	}));
}

function expectUpgraded(contents) {
	expect(contents).toEqual({
		version: upgradeVersion,
		userText: "Hello from the old wiki\n",
		hasImport: false,
		hasSendStatus: false,
		hasUpgradePlugin: false
	});
}

// The page shows why it gave up, and the host is sent nothing
async function expectAborted(page,frame,message) {
	await expect(frame.getByText(message)).toBeVisible();
	await flushMessages(page);
	expect(await page.evaluate(() => window.results)).toEqual([]);
	await expectStopped(frame);
}

// Nothing is left to carry on the upgrade with
async function expectStopped(frame) {
	await expect(frame.locator("input[name=password]")).toHaveCount(0);
	await expect(frame.locator("input[type=file]")).toHaveCount(0);
	await expect(frame.getByRole("button",{name: "Upgrade", exact: true})).toHaveCount(0);
	await expect(sendButton(frame)).toHaveCount(0);
	await expect(downloadButton(frame)).toHaveCount(0);
}

PAIRS.forEach((pair) => {
	test.describe(pair.name,() => {
		test.beforeEach(({ browserName }) => {
			test.skip(browserName === "firefox" && pair.host === "file" && pair.upgrade === "http","Playwright cannot run script in an HTTP frame inside a file: page in Firefox, although the frame loads. Checked by hand instead");
		});

		test("the host page and the upgrade page are loaded as the pair says", async ({ page }) => {
			const frame = await frameUpgrade(page,pair);
			const host = await page.evaluate(() => ({protocol: location.protocol, origin: window.origin}));
			const upgrade = await frame.evaluate(() => ({protocol: location.protocol, origin: window.origin}));
			expect(host.protocol).toBe(pair.host === "file" ? "file:" : "http:");
			expect(upgrade.protocol).toBe(pair.upgrade === "file" ? "file:" : "http:");
			// A local file has an opaque origin
			expect(host.origin === "null").toBe(pair.host === "file");
			expect(upgrade.origin === "null").toBe(pair.upgrade === "file");
			if(pair.host === "http") {
				expect(host.origin).toBe(upgrade.origin);
			} else if(pair.host === "otherHttp") {
				expect(host.origin).not.toBe(upgrade.origin);
			}
			await expect.poll(() => page.evaluate(() => window.readyCount)).toBe(1);
			expect(await page.evaluate(() => window.readyVersion)).toBe(upgradeVersion);
		});

		test("a wiki makes the round trip", async ({ page, context }) => {
			const frame = await frameUpgrade(page,pair);
			await sendWiki(page,wikis.plain);
			await upgrade(frame);
			const body = await sendBack(page,frame);
			expectUpgraded(await openResult(await context.newPage(),body));
		});
	});
});

test.describe("the framed upgrade page",() => {
	test("a wiki without the upgrade plugin takes nothing from its framing page", async ({ page }) => {
		upgradedWiki = fs.readFileSync(path.join(tempDir,"ordinary.html"),"utf8");
		await page.goto(hostUrls[MAIN_PAIR.host]);
		await page.evaluate((url) => window.frameUpgrade(url),origin + "/upgraded.html");
		await expect.poll(() => page.frames().length).toBe(2);
		const frame = page.frames()[1];
		await waitForWiki(frame);
		await sendWiki(page,wikis.plain);
		await flushMessages(frame);
		// Importing is asynchronous, so give it a moment to show up if it was wrongly accepted
		await page.waitForTimeout(500);
		expect(await readImport(frame)).toBeNull();
		expect(await page.evaluate(() => window.readyCount)).toBe(0);
	});

	test("a wiki sent by the framing page is imported as if it were dropped", async ({ page, context }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await expect.poll(() => page.evaluate(() => window.readyCount)).toBe(1);
		await sendWiki(page,wikis.plain);
		await waitForPendingImport(frame);
		const received = await readImport(frame);
		expect(importedTitles(received)).toContain("User tiddler");
		await expect(frame.getByText("The following tiddlers from your wiki will be included in the upgrade")).toBeVisible();
		const dropped = await dropWiki(await context.newPage(),upgradeUrls[MAIN_PAIR.upgrade],wikis.plain);
		expect(received).toEqual(dropped);
		// The page said it was ready once only
		expect(await page.evaluate(() => window.readyCount)).toBe(1);
	});

	test("an encrypted wiki asks for its password before it is imported", async ({ page, context }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,wikis.encrypted);
		await expect(frame.locator("input[name=password]")).toBeVisible();
		// A wrong password keeps the prompt open and imports nothing
		await enterPassword(frame,"wrong");
		await expect(frame.locator("input[name=password]")).toBeVisible();
		expect(await readImport(frame)).toBeNull();
		await enterPassword(frame,PASSWORD);
		await waitForPendingImport(frame);
		const received = await readImport(frame);
		expect(importedTitles(received)).toContain("User tiddler");
		expect(await frame.evaluate(() => window.$tw.wiki.getTiddlerText("$:/isEncrypted"))).toBe("yes");
		const dropped = await dropWiki(await context.newPage(),upgradeUrls[MAIN_PAIR.upgrade],wikis.encrypted,PASSWORD);
		expect(received).toEqual(dropped);
	});

	test("a message from any window but the parent is ignored, as is one with another verb", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await page.evaluate((url) => {
			const sibling = document.createElement("iframe");
			sibling.src = url;
			document.body.appendChild(sibling);
		},hostUrls[MAIN_PAIR.host]);
		await expect.poll(() => page.frames().length).toBe(3);
		const sibling = page.frames()[2];
		await sibling.waitForLoadState();
		await sibling.evaluate((body) => window.parent.frames[0].postMessage({verb: "UPGRADE-OPEN", body: body},"*"),withTitle(wikis.plain,"From sibling"));
		await page.evaluate(() => {
			window.upgradeFrame.contentWindow.postMessage({verb: "SOMETHING-ELSE", body: "text"},window.targetOrigin());
		});
		await flushMessages(frame);
		expect(await readImport(frame)).toBeNull();
		// The page still works, and nothing came from the sibling
		await sendWiki(page,wikis.plain);
		await waitForPendingImport(frame);
		const titles = importedTitles(await readImport(frame));
		expect(titles).toContain("User tiddler");
		expect(titles).not.toContain("From sibling");
	});

	test("a framed upgrade page shows a waiting message in place of the file picker", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await expect(frame.getByText("Waiting for your wiki")).toBeVisible();
		await expect(frame.locator("input[type=file]")).toHaveCount(0);
		await expect(frame.getByText("Drag a TiddlyWiki file here to upgrade it")).toHaveCount(0);
		// The offer to download the upgrader makes no sense in a frame
		await expect(frame.getByText("Your data will not leave your browser")).toHaveCount(0);
	});

	test("a framed upgrade page still accepts a dropped wiki", async ({ page, context }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await dropFile(frame,wikis.plain);
		await waitForPendingImport(frame);
		const received = await readImport(frame);
		expect(importedTitles(received)).toContain("User tiddler");
		expect(received).toEqual(await dropWiki(await context.newPage(),upgradeUrls[MAIN_PAIR.upgrade],wikis.plain));
	});

	test("a framed upgrade page accepts one wiki only", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,wikis.plain);
		await waitForPendingImport(frame);
		await sendWiki(page,withTitle(wikis.plain,"Second wiki"));
		await flushMessages(frame);
		// Importing is asynchronous, so give it a moment to show up if it was wrongly accepted
		await frame.evaluate(() => new Promise((resolve) => {
			setTimeout(resolve,500);
		}));
		const titles = importedTitles(await readImport(frame));
		expect(titles).toContain("User tiddler");
		expect(titles).not.toContain("Second wiki");
	});

	test("the upgraded wiki is sent back to the host once, and the page shows that it was sent", async ({ page, context }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,wikis.plain);
		await upgrade(frame);
		await expect(downloadButton(frame)).toHaveCount(0);
		const body = await sendBack(page,frame);
		await expect(frame.getByText("has been passed back, ready to be saved")).toBeVisible();
		// Closing the window is for the user of an upgrade page that is not framed
		await expect(frame.getByText("Close this browser window")).toHaveCount(0);
		await expect(sendButton(frame)).toBeDisabled();
		await expect(downloadButton(frame)).toHaveCount(0);
		expect(await page.evaluate(() => window.results.length)).toBe(1);
		expect(body).not.toContain("encryptedStoreArea\" type=");
		expect(body).not.toContain('{"title":"$:/temp/upgrade/send-status"');
		expectUpgraded(await openResult(await context.newPage(),body));
	});

	test("an encrypted wiki is sent back encrypted with its password", async ({ page, context }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,wikis.encrypted);
		await upgrade(frame,PASSWORD);
		const body = await sendBack(page,frame);
		expect(body).toContain('<pre id="encryptedStoreArea"');
		expect(body).not.toContain('<script class="tiddlywiki-tiddler-store" type="application/json">[');
		expect(body).not.toContain("Hello from the old wiki");
		expectUpgraded(await openResult(await context.newPage(),body,PASSWORD));
	});

	test("a wiki dropped on a framed page that got none from its host can only be downloaded", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await dropFile(frame,wikis.plain);
		await upgrade(frame);
		await expect(downloadButton(frame)).toBeVisible();
		await expect(sendButton(frame)).toHaveCount(0);
	});
	test("cancelling the password prompt ends the upgrade", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,wikis.encrypted);
		await expect(frame.locator("input[name=password]")).toBeVisible();
		await expect(frame.getByText("Enter the password of your wiki")).toBeVisible();
		await frame.locator("form").getByRole("button",{name: "Cancel"}).click();
		await expectAborted(page,frame,"Upgrade cancelled");
		expect(await readImport(frame)).toBeNull();
	});

	test("a wrong password keeps prompting and sends nothing to the host", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,wikis.encrypted);
		await enterPassword(frame,"wrong");
		await expect(frame.locator("input[name=password]")).toHaveValue("");
		await flushMessages(page);
		expect(await page.evaluate(() => window.results)).toEqual([]);
	});

	test("a file that is not a wiki is reported and not imported", async ({ page }) => {
		const frame = await frameUpgrade(page,MAIN_PAIR);
		await sendWiki(page,"<!doctype html><html><body><p>Not a wiki</p></body></html>");
		await expectAborted(page,frame,"Your wiki could not be read");
		expect(await readImport(frame)).toBeNull();
	});

	[undefined,42,""].forEach((body) => {
		test("an UPGRADE-OPEN with the body " + JSON.stringify(body) + " is reported", async ({ page }) => {
			const frame = await frameUpgrade(page,MAIN_PAIR);
			await sendWiki(page,body);
			await expectAborted(page,frame,"Your wiki could not be read");
		});
	});
});

["http","file"].forEach((protocol) => {
	test.describe(protocol + ": upgrade page that is not framed",() => {
		test("an upgrade page that is not framed does not receive a wiki", async ({ page }) => {
			await page.goto(upgradeUrls[protocol]);
			await waitForWiki(page);
			await page.evaluate((body) => window.postMessage({verb: "UPGRADE-OPEN", body: body},"*"),wikis.plain);
			await flushMessages(page);
			// Importing is asynchronous, so give it a moment to show up if it was wrongly accepted
			await page.waitForTimeout(500);
			expect(await readImport(page)).toBeNull();
		});

		test("an upgrade page that is not framed shows the file picker", async ({ page }) => {
			await page.goto(upgradeUrls[protocol]);
			await waitForWiki(page);
			await expect(page.locator("input[type=file]")).toHaveCount(1);
			await expect(page.getByText("Drag a TiddlyWiki file here to upgrade it")).toBeVisible();
			await expect(page.getByText("Your data will not leave your browser")).toBeVisible();
		});

		test("a file dropped on the wizard is imported", async ({ page }) => {
			await page.goto(upgradeUrls[protocol]);
			await waitForWiki(page);
			// The wizard has its own dropzone inside that of the page
			await expect(page.locator(".tc-dropzone .tc-dropzone .tc-upgrade-wizard")).toHaveCount(1);
			await dropFile(page,wikis.plain,".tc-upgrade-wizard");
			await upgrade(page);
			await expect(downloadButton(page)).toBeVisible();
		});

		test("an upgrade page that is not framed offers the download only", async ({ page }) => {
			await page.goto(upgradeUrls[protocol]);
			await waitForWiki(page);
			await dropFile(page,wikis.plain);
			await upgrade(page);
			await expect(downloadButton(page)).toBeVisible();
			await expect(sendButton(page)).toHaveCount(0);
			await expect(page.getByText("Close this browser window")).toBeVisible();
		});
	});
});
