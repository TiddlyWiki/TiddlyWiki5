/*\
title: test-commander.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the order in which $tw.Commander runs commands and change events, which is node-only.

Reproduce from the CLI, in the repository root. It renders all test cases twice, with a memory limit of 250 MB, in about 5 seconds:

	node --max-old-space-size=250 ./tiddlywiki.js editions/tw5.com --render "[prefix[TestCases/]]" "[encodeuricomponent[]addsuffix[.html]]" text/plain "$:/core/templates/static.tiddler.html" --render "[prefix[TestCases/]]" "[encodeuricomponent[]addsuffix[.html]]" text/plain "$:/core/templates/static.tiddler.html"

Expected: it ends without an error, and the pages are in editions/tw5.com/output

Without the fix: "JavaScript heap out of memory". Every <$testcase> creates a wiki with a waiting change event, which keeps
its widgets in memory. If the next command starts directly, these events have to wait until the last command has finished.

\*/

"use strict";

if($tw.node) {

	describe("Commander", function() {

		afterEach(function() {
			delete $tw.commands["spec-add-tiddler"];
		});

		// Both commands add a tiddler, so the log shows whether the change event of "One" runs before the command "Two" starts
		it("should run the change events of a command before the next command", function(done) {
			const wiki = new $tw.Wiki(),
				log = [];
			$tw.commands["spec-add-tiddler"] = {
				info: {name: "spec-add-tiddler", synchronous: true},
				Command: function(params,commander) {
					this.execute = function() {
						log.push("command " + params[0]);
						commander.wiki.addTiddler({title: params[0]});
						return null;
					};
				}
			};
			wiki.addEventListener("change",function(changes) {
				log.push("change " + Object.keys(changes).join(" "));
			});
			new $tw.Commander(["--spec-add-tiddler","One","--spec-add-tiddler","Two"],function(err) {
				expect(err).toBeNull();
				expect(log).toEqual(["command One","change One","command Two","change Two"]);
				done();
			},wiki).execute();
		});

	});

}
