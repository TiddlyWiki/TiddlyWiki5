/*\
title: test-server-routes.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests for server rendering, actions and filters.
\*/
"use strict";

if($tw.node) {
	describe("Server API routes",() => {
		const http = require("http"),
			Server = require("$:/core/modules/server/server.js").Server,
			actions = "/recipes/default/actions",
			filter = "/recipes/default/filter";
		let wiki, listener;

		beforeEach((done) => {
			wiki = new $tw.Wiki();
			wiki.addTiddlers([
				{title: "Template",text: "<<currentTiddler>>: <<first>> <<second>>"},
				{title: "One",tags: ["Example"]},
				{title: "Two",tags: ["Example"]},
				{title: "Action",tags: ["My [actions]"],text: '<$action-setfield $tiddler="Result" text=<<value>>/>'},
				{title: "Draft","draft.of": "Action",tags: ["My [actions]"],text: '<$action-setfield $tiddler="Unexpected" text="draft"/>'}
			]);
			const server = new Server({wiki: wiki,boot: {},variables: {"tiddler-render-template": "Template"}});
			listener = http.createServer(server.requestHandler.bind(server)).listen(0,"127.0.0.1",done);
		});

		afterEach((done) => listener.close(done));

		function request(path,data) {
			const post = data !== undefined;
			return new Promise((resolve,reject) => {
				const req = http.request({
					hostname: "127.0.0.1",port: listener.address().port,path: path,agent: false,
					method: post ? "POST" : "GET",
					headers: post ? {"Content-Type": "application/json","X-Requested-With": "TiddlyWiki"} : {}
				},(response) => {
					let body = "";
					response.setEncoding("utf8");
					response.on("data",(chunk) => {body += chunk;});
					response.on("error",reject);
					response.on("end",() => {
						resolve({status: response.statusCode,type: response.headers["content-type"],body: body});
					});
				});
				req.on("error",reject);
				req.end(typeof data === "string" ? data : JSON.stringify(data));
			});
		}

		async function post(path,data,status) {
			const response = await request(path,data);
			expect(response.status).toBe(status);
			expect(response.type).toContain("application/json");
			return JSON.parse(response.body);
		}

		it("renders query variables with the requested title as the default currentTiddler",async () => {
			expect((await request("/One?first=A&second=B")).body).toContain("One: A B");
			expect((await request("/One?currentTiddler=Two")).body).toContain("Two:");
			expect((await request("/Missing")).status).toBe(404);
		});

		const endpoints = [actions,filter];
		for(const path of endpoints) {
			it("validates JSON and variables for " + path,async () => {
				await Promise.all(["{",null,[],42,{}].map(async (data) => {
					expect((await post(path,data,400)).error).toBeDefined();
				}));
				await Promise.all([null,[],"value",42].map(async (variables) => {
					expect((await post(path,{variables: variables},400)).error).toContain("variables");
				}));
			});
		}

		it("uses a literal tag, ignores drafts and falls back from a blank title",async () => {
			await post(actions,{title: "  ",tag: "My [actions]",variables: {value: "tagged"}},200);
			expect(wiki.getTiddlerText("Result")).toBe("tagged");
			expect(wiki.tiddlerExists("Unexpected")).toBe(false);
			expect((await post(actions,{tag: "Unknown"},200)).success).toBe(true);
		});

		it("prefers title over tag and query variables over body variables",async () => {
			await post(actions + "?value=query",{title: "Action",tag: "Unknown",variables: {value: "body"}},200);
			expect(wiki.getTiddlerText("Result")).toBe("query");
		});

		it("distinguishes a missing action from an empty action",async () => {
			await post(actions,{title: "Missing"},404);
			await post(actions,{title: "One",tag: "My [actions]"},200);
			expect(wiki.tiddlerExists("Result")).toBe(false);
		});

		it("checks filter permissions and passes body and query variables",async () => {
			const data = {filter: "[tag<name>]",variables: {name: "Example"}};
			await post(filter,data,403);
			wiki.addTiddler({title: "$:/config/Server/ExternalFilters/" + data.filter,text: "yes"});
			expect((await post(filter,data,200)).results).toEqual(["One","Two"]);
			expect((await post(filter + "?name=Other",data,200)).results).toEqual([]);
		});

		it("validates and respects the source, including an empty list",async () => {
			wiki.addTiddler({title: "$:/config/Server/AllowAllExternalFilters",text: "yes"});
			const data = {filter: "[tag[Example]]",source: ["Two","Template"]};
			expect((await post(filter,data,200)).results).toEqual(["Two"]);
			expect((await post(filter,{filter: data.filter,source: []},200)).results).toEqual([]);
			await Promise.all([null,{},42,"One",["One",42]].map(async (source) => {
				expect((await post(filter,{filter: data.filter,source: source},400)).error).toContain("source");
			}));
		});
	});
}
