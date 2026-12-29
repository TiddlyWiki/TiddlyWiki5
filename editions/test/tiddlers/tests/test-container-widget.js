/*\
title: test-container-widget.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the container widget

\*/

"use strict";

describe("Container widget", function() {

	var BIND = "$:/state/test-container";

	function render(wiki,text,document,parent) {
		var widgetNode = wiki.makeWidget(wiki.parseText("text/vnd.tiddlywiki",text),{document: document}),
			wrapper = document.createElement("div");
		if(parent) {
			parent.appendChild(wrapper);
		}
		widgetNode.render(wrapper,null);
		return {widgetNode: widgetNode, wrapper: wrapper};
	}

	describe("on the fakedom", function() {

		function html(text) {
			return render($tw.test.wiki(),text,$tw.fakeDocument).wrapper.innerHTML;
		}

		it("should choose the tag", function() {
			expect(html("<$container>x</$container>")).toBe("<p><span>x</span></p>");
			expect(html("<$container>\n\nx</$container>")).toBe("<div><p>x</p></div>");
			expect(html("<$container tag='nav'>x</$container>")).toBe("<p><nav>x</nav></p>");
			expect(html("<$container tag='script'>x</$container>")).not.toContain("<script");
		});

		it("should pass through attributes, except for event handlers", function() {
			expect(html("<$container class='a b' data-x='1' aria-label='l' style.color='red' onclick='bad' bind='" + BIND + "'>x</$container>")).toBe("<p><span aria-label=\"l\" class=\"a b\" data-x=\"1\" style=\"color:red;\">x</span></p>");
		});

		it("should not write to the bound tiddler", function() {
			var wiki = $tw.test.wiki();
			render(wiki,"<$container bind='" + BIND + "'>x</$container>",$tw.fakeDocument);
			expect(wiki.getTiddler(BIND)).toBeUndefined();
		});

		it("should update attributes without replacing the element, unless the tag changes", function() {
			var wiki = $tw.test.wiki();
			wiki.addTiddler({title: "Class", text: "one"});
			wiki.addTiddler({title: "Tag", text: "nav"});
			var rendered = render(wiki,"<$container tag={{Tag}} class={{Class}} data-x={{Class}}>x</$container>",$tw.fakeDocument),
				getElement = function() {
					return rendered.wrapper.children[0].children[0];
				},
				element = getElement();
			wiki.addTiddler({title: "Class", text: "two"});
			rendered.widgetNode.refresh({Class: {modified: true}});
			expect(getElement()).toBe(element);
			expect(rendered.wrapper.innerHTML).toBe("<p><nav class=\"two\" data-x=\"two\">x</nav></p>");
			wiki.addTiddler({title: "Tag", text: "section"});
			rendered.widgetNode.refresh({Tag: {modified: true}});
			expect(rendered.wrapper.innerHTML).toBe("<p><section class=\"two\" data-x=\"two\">x</section></p>");
		});
	});

	describe("in the browser", function() {

		var wiki, host, rendered, history;

		// Wait for the condition to be met, or for long enough to be confident that it won't be
		function waitFor(condition) {
			return new Promise(function(resolve) {
				var startTime = Date.now();
				(function check() {
					if(condition() || Date.now() - startTime > 2000) {
						resolve();
					} else {
						setTimeout(check,10);
					}
				})();
			});
		}

		function settle() {
			return new Promise(function(resolve) {
				setTimeout(resolve,150);
			});
		}

		function size(title) {
			var tiddler = wiki.getTiddler(title || BIND);
			return tiddler && tiddler.fields.width && (tiddler.fields.width + "x" + tiddler.fields.height);
		}

		function waitForSize(expected,title) {
			return waitFor(function() {
				return size(title) === expected;
			}).then(function() {
				expect(size(title)).toBe(expected);
			});
		}

		function start(text) {
			rendered = render(wiki,text,document,host);
			wiki.addEventListener("change",function(changes) {
				if($tw.utils.hop(changes,BIND)) {
					history.push(size());
				}
				rendered.widgetNode.refresh(changes);
			});
		}

		function container(attributes) {
			return "<$container tag='div' bind='" + BIND + "' style.width='100px' " + (attributes || "") + "/>";
		}

		beforeEach(function() {
			rendered = null;
			if(!$tw.browser) { pending("browser-only: requires a real layout engine - run in browser"); return; }
			wiki = $tw.test.wiki();
			history = [];
			host = document.createElement("div");
			document.body.appendChild(host);
			wiki.addTiddler({title: "Height", text: "20px"});
			wiki.addTiddler({title: "Show", text: "yes"});
		});

		afterEach(function() {
			if(rendered) {
				rendered.widgetNode.destroy();
				host.parentNode.removeChild(host);
			}
		});

		it("should track the border box", async function() {
			start(container("style.height={{Height}} style.box-sizing='content-box' style.padding='5px' style.border='1px solid'"));
			await waitForSize("112x32");
			wiki.addTiddler({title: "Height", text: "40.5px"});
			await waitForSize("112x52.5");
		});

		it("should ignore transforms and respect the writing mode", async function() {
			start(container("style.height={{Height}} style.transform='scale(0.5)' style.writing-mode='vertical-rl'"));
			await waitForSize("100x20");
		});

		it("should clear the dimensions when it is removed", async function() {
			start("<$list filter='[{Show}match[yes]]'>" + container("style.height='20px'") + "</$list>");
			await waitForSize("100x20");
			wiki.addTiddler({title: "Show", text: "no"});
			await waitFor(function() {
				return !wiki.tiddlerExists(BIND);
			});
			expect(wiki.tiddlerExists(BIND)).toBe(false);
			wiki.addTiddler({title: "Show", text: "yes"});
			await waitForSize("100x20");
		});

		it("should keep the other fields of the bound tiddler", async function() {
			wiki.addTiddler({title: BIND, text: "mine"});
			start("<$list filter='[{Show}match[yes]]'>" + container("style.height='20px'") + "</$list>");
			await waitForSize("100x20");
			wiki.addTiddler({title: "Show", text: "no"});
			await waitFor(function() {
				return !size();
			});
			expect(wiki.getTiddler(BIND).fields).toEqual(jasmine.objectContaining({title: BIND, text: "mine"}));
			expect(wiki.getTiddler(BIND).hasField("width")).toBe(false);
		});

		it("should not lose the dimensions when it is re-rendered", async function() {
			wiki.addTiddler({title: "Key", text: "a"});
			wiki.addTiddler({title: "Tag", text: "div"});
			// The list creates a new widget when the key changes, and the container re-renders itself when the tag changes
			start("<$list filter='[{Key}]'>" + container("style.height='20px'").replace("tag='div'","tag={{Tag}}") + "</$list>");
			await waitForSize("100x20");
			wiki.addTiddler({title: "Key", text: "b"});
			await settle();
			wiki.addTiddler({title: "Tag", text: "section"});
			await settle();
			expect(host.querySelector("section")).not.toBeNull();
			expect(history).toEqual(["100x20"]);
		});

		it("should follow a change of the bound tiddler", async function() {
			wiki.addTiddler({title: "Bind", text: BIND});
			start(container("style.height='20px'").replace("bind='" + BIND + "'","bind={{Bind}}"));
			await waitForSize("100x20");
			var element = host.querySelector("div");
			wiki.addTiddler({title: "Bind", text: BIND + "/other"});
			await waitForSize("100x20",BIND + "/other");
			await settle();
			expect(wiki.tiddlerExists(BIND)).toBe(false);
			expect(host.querySelector("div")).toBe(element);
		});

		it("should restore the dimensions if they are deleted", async function() {
			start(container("style.height='20px'"));
			await waitForSize("100x20");
			wiki.deleteTiddler(BIND);
			await waitForSize("100x20");
		});

		it("should settle when two containers share a bound tiddler", async function() {
			start("<$list filter='[{Show}match[yes]]'>" + container("style.height='30px'") + "</$list>" + container("style.height='20px'"));
			await settle();
			var writes = history.length;
			await settle();
			expect(history.length).toBe(writes);
			wiki.addTiddler({title: "Show", text: "no"});
			await waitForSize("100x20");
		});
	});

});
