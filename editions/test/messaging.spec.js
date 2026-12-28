/*
Tests save delegation between real windows, both across HTTP origins and from local files
*/

const { test, expect } = require("@playwright/test");
const { execFileSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");

const TYPES = ["SAVE","PAGETITLE","FAVICON"];

// Host page that can frame or open a wiki and subscribe to it
const HOST_PAGE = `<!doctype html>
<meta charset="utf-8">
<script>
window.received = [];
window.subscribe = function(target,type) {
	return new Promise(function(resolve) {
		var channel = new MessageChannel(),
			timer = setTimeout(function() { resolve(false); },1000);
		channel.port1.onmessage = function(event) {
			if(event.data.verb === "SUBSCRIBED") {
				clearTimeout(timer);
				resolve(true);
			} else {
				window.received.push(event.data);
				if(event.ports[0]) {
					event.ports[0].postMessage({verb: "OK"});
				}
			}
		};
		target.postMessage({verb: "SUBSCRIBE", to: type},"*",[channel.port2]);
	});
};
</script>`;

let tempDir, servers, origins;

function createServer() {
	return http.createServer((request, response) => {
		const name = ["/wiki.html","/wiki-trusting.html","/wiki-trusting-all.html"].includes(request.url) ? request.url.slice(1) : "host.html";
		response.writeHead(200,{"Content-Type": "text/html; charset=utf-8"});
		response.end(fs.readFileSync(path.join(tempDir,name)));
	});
}

// Resolves with the origin of the server once it is listening
function listen(server) {
	return new Promise((resolve) => {
		server.listen(0,"127.0.0.1",() => {
			resolve("http://127.0.0.1:" + server.address().port);
		});
	});
}

// Build a wiki that has the given text in the setting for trusted origins
function buildWiki(root,name,trustedOrigins) {
	const tiddlerPath = path.join(tempDir,name + ".tid");
	fs.writeFileSync(tiddlerPath,"title: $:/config/Messaging/TrustedOrigins\n\n" + trustedOrigins);
	execFileSync(process.execPath,[
		path.join(root,"tiddlywiki.js"),
		path.join(root,"editions","empty"),
		"--load",tiddlerPath,
		"--output",tempDir,
		"--render","$:/core/save/all",name,"text/plain"
	]);
}

test.beforeAll(async () => {
	tempDir = fs.mkdtempSync(path.join(os.tmpdir(),"tw-messaging-"));
	const root = path.resolve(__dirname,"..","..");
	execFileSync(process.execPath,[
		path.join(root,"tiddlywiki.js"),
		path.join(root,"editions","empty"),
		"--output",tempDir,
		"--render","$:/core/save/all","wiki.html","text/plain"
	]);
	fs.writeFileSync(path.join(tempDir,"host.html"),HOST_PAGE);
	// Two servers give two origins
	servers = [createServer(),createServer()];
	origins = await Promise.all(servers.map(listen));
	// Wikis with the setting, which has to be set before the wiki loads
	buildWiki(root,"wiki-trusting.html",origins[1]);
	buildWiki(root,"wiki-trusting-all.html","*");
});

test.afterAll(() => {
	(servers || []).forEach((server) => {
		server.closeAllConnections();
		server.close();
	});
	fs.rmSync(tempDir,{recursive: true, force: true});
});

function fileUrl(name) {
	return pathToFileURL(path.join(tempDir,name)).href;
}

function waitForWiki(frame) {
	// Poll on a timer: animation frames are paused in cross origin iframes that are out of view
	return frame.waitForFunction(() => window.$tw && window.$tw.pageContainer && window.$tw.saverHandler,undefined,{polling: 100});
}

// Load the host page and frame the wiki in it
async function frameWiki(page,hostUrl,wikiUrl) {
	await page.goto(hostUrl);
	await page.evaluate((url) => {
		const iframe = document.createElement("iframe");
		iframe.src = url;
		document.body.appendChild(iframe);
	},wikiUrl);
	await expect.poll(() => page.frames().length).toBe(2);
	const frame = page.frames()[1];
	await waitForWiki(frame);
	return frame;
}

// Subscribe to every type of message and report which requests were accepted
function subscribeAll(page) {
	return page.evaluate((types) => Promise.all(types.map((type) => window.subscribe(window.frames[0],type))),TYPES);
}

async function expectSave(page,frame) {
	await frame.evaluate(() => window.$tw.rootWidget.dispatchEvent({type: "tm-save-wiki", paramObject: {}}));
	await expect.poll(() => page.evaluate(() => window.received.filter((data) => data.verb === "SAVE").length)).toBe(1);
	expect(await page.evaluate(() => window.received.find((data) => data.verb === "SAVE").body)).toContain("tiddlywiki-tiddler-store");
}

test("a host on the same origin can save", async ({ page }) => {
	const frame = await frameWiki(page,origins[0] + "/host.html",origins[0] + "/wiki.html");
	expect(await subscribeAll(page)).toEqual([true,true,true]);
	await expectSave(page,frame);
});

test("a host on another origin gets no reply", async ({ page }) => {
	await frameWiki(page,origins[1] + "/host.html",origins[0] + "/wiki.html");
	expect(await subscribeAll(page)).toEqual([false,false,false]);
	expect(await page.evaluate(() => window.received)).toEqual([]);
});

test("a host on another origin that the wiki lists can save", async ({ page }) => {
	const frame = await frameWiki(page,origins[1] + "/host.html",origins[0] + "/wiki-trusting.html");
	expect(await subscribeAll(page)).toEqual([true,true,true]);
	await expectSave(page,frame);
});

test("listing an origin after the wiki has loaded has no effect", async ({ page }) => {
	const frame = await frameWiki(page,origins[1] + "/host.html",origins[0] + "/wiki.html");
	await frame.evaluate((origin) => window.$tw.wiki.addTiddler({title: "$:/config/Messaging/TrustedOrigins", text: origin}),origins[1]);
	expect(await subscribeAll(page)).toEqual([false,false,false]);
});

test("a local host gets no reply from a served wiki", async ({ page, browserName }) => {
	test.skip(browserName === "firefox","Playwright cannot run script in an HTTP frame inside a file: page in Firefox, although the frame loads. Checked by hand instead");
	await frameWiki(page,fileUrl("host.html"),origins[0] + "/wiki.html");
	expect(await subscribeAll(page)).toEqual([false,false,false]);
});

test("a local host can save a local wiki that it frames", async ({ page }) => {
	const frame = await frameWiki(page,fileUrl("host.html"),fileUrl("wiki.html"));
	expect(await subscribeAll(page)).toEqual([true,true,true]);
	await expectSave(page,frame);
});

test("a local host can subscribe to a local wiki that it opens", async ({ page }) => {
	await page.goto(fileUrl("host.html"));
	const popupPromise = page.waitForEvent("popup");
	await page.evaluate((url) => { window.wikiWindow = window.open(url); },fileUrl("wiki.html"));
	await waitForWiki(await popupPromise);
	expect(await page.evaluate(() => window.subscribe(window.wikiWindow,"SAVE"))).toBe(true);
});

// Subscribe to the wiki from a sandboxed iframe with an opaque origin, and report whether the wiki replied
function subscribeFromSandbox(page) {
	return page.evaluate(() => new Promise((resolve) => {
		window.addEventListener("message",(event) => {
			if(event.data.verb === "RESULT") {
				resolve(event.data.accepted);
			}
		});
		const iframe = document.createElement("iframe");
		iframe.setAttribute("sandbox","allow-scripts");
		iframe.srcdoc = `<script>
			var channel = new MessageChannel(), accepted = false;
			channel.port1.onmessage = function() { accepted = true; };
			parent.postMessage({verb: "SUBSCRIBE", to: "SAVE"},"*",[channel.port2]);
			setTimeout(function() { parent.postMessage({verb: "RESULT", accepted: accepted},"*"); },1000);
		<\/script>`;
		document.body.appendChild(iframe);
	}));
}

test("a sandboxed iframe inside a local wiki gets no reply", async ({ page }) => {
	await page.goto(fileUrl("wiki.html"));
	await waitForWiki(page);
	expect(await subscribeFromSandbox(page)).toBe(false);
});

// Subscribe from a host wiki with the core subscriber class, resolving with its error if any
function subscribeFromHostWiki(page,targetOrigin) {
	return page.evaluate((targetOrigin) => new Promise((resolve) => {
		window.received = [];
		new window.$tw.utils.BrowserMessagingSubscriber({
			target: window.frames[0],
			type: "SAVE",
			targetOrigin: targetOrigin,
			onsubscribe: resolve,
			onmessage: (data,callback) => {
				window.received.push(data);
				callback({verb: "OK"});
			}
		});
	}),targetOrigin);
}

test("a host wiki can save without pinning the target origin", async ({ page }) => {
	const frame = await frameWiki(page,origins[0] + "/wiki.html",origins[0] + "/wiki.html");
	await waitForWiki(page);
	expect(await subscribeFromHostWiki(page)).toBeNull();
	await expectSave(page,frame);
});

test("a listed host wiki can save with a pinned target origin", async ({ page }) => {
	const frame = await frameWiki(page,origins[1] + "/wiki.html",origins[0] + "/wiki-trusting.html");
	await waitForWiki(page);
	expect(await subscribeFromHostWiki(page,origins[0])).toBeNull();
	await expectSave(page,frame);
});

test("a pinned target origin stops the request reaching any other origin", async ({ page }) => {
	const frame = await frameWiki(page,origins[0] + "/wiki.html",origins[0] + "/wiki.html");
	await waitForWiki(page);
	await frame.evaluate(() => {
		window.requests = 0;
		window.addEventListener("message",() => window.requests++);
	});
	expect(await subscribeFromHostWiki(page,origins[1])).toBe("NO_RESPONSE");
	expect(await frame.evaluate(() => window.requests)).toBe(0);
});

test("a local host wiki can save a local wiki without pinning the target origin", async ({ page }) => {
	const frame = await frameWiki(page,fileUrl("wiki.html"),fileUrl("wiki.html"));
	await waitForWiki(page);
	expect(await subscribeFromHostWiki(page)).toBeNull();
	await expectSave(page,frame);
});

test("a host on another origin can save when the wiki lists *", async ({ page }) => {
	const frame = await frameWiki(page,origins[1] + "/host.html",origins[0] + "/wiki-trusting-all.html");
	expect(await subscribeAll(page)).toEqual([true,true,true]);
	await expectSave(page,frame);
});

test("a local host can save a served wiki that lists *", async ({ page, browserName }) => {
	test.skip(browserName === "firefox","Playwright cannot run script in an HTTP frame inside a file: page in Firefox, although the frame loads. Checked by hand instead");
	const frame = await frameWiki(page,fileUrl("host.html"),origins[0] + "/wiki-trusting-all.html");
	expect(await subscribeAll(page)).toEqual([true,true,true]);
	await expectSave(page,frame);
});

test("a sandboxed iframe inside a local wiki that lists * can subscribe", async ({ page }) => {
	await page.goto(fileUrl("wiki-trusting-all.html"));
	await waitForWiki(page);
	expect(await subscribeFromSandbox(page)).toBe(true);
});
