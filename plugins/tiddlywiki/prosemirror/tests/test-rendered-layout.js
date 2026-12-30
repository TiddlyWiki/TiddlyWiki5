/*\
title: test-prosemirror-rendered-layout.js
type: application/javascript
tags: [[$:/tags/test-spec]]
\*/

"use strict";

// Run in the existing browser Jasmine page. Node's fake DOM has no layout.
if($tw.browser) {
	describe("ProseMirror reading and editing layout", () => {
		it("keeps the same inline-flex geometry when a macro is rendered in the editor", () => {
			const wiki = $tw.wiki;
			const title = wiki.generateNewTitle("$:/temp/test-pm-layout");
			const host = document.createElement("div");
			host.style.cssText = "position:absolute;left:-2000px;top:0;width:640px";
			document.body.appendChild(host);
			const widgets = [];
			try {
				// Community's cards have whitespace-only text nodes between flex children.
				const source = "<span class='test-pm-pill' style='display:inline-flex'>\n  <span>A</span>\n  <span>B</span>\n</span>";
				wiki.addTiddler({ title, text: "{{" + title + "/pill}}" });
				wiki.addTiddler({ title: title + "/pill", text: source });
				for(const text of["<div class='tc-tiddler-body'>{{" + title + "/pill}}</div>", '<$edit-prosemirror tiddler="' + title + '"/>']) {
					const widget = wiki.makeWidget(wiki.parseText("text/vnd.tiddlywiki",text), { document, parentWidget: $tw.rootWidget });
					widgets.push(widget);
					widget.render(host,null);
				}
				const pills = host.querySelectorAll(".test-pm-pill");
				expect(pills.length).toBe(2);
				expect(pills[1].closest(".ProseMirror")).not.toBeNull();
				expect(pills[0].offsetHeight).toBeGreaterThan(0);
				expect(pills[1].offsetHeight).toBe(pills[0].offsetHeight);
				expect(pills[1].offsetWidth).toBe(pills[0].offsetWidth);
			} finally{
				widgets.forEach((widget) => widget.destroy());
				host.remove();
				wiki.deleteTiddler(title + "/pill");
				wiki.deleteTiddler(title);
			}
		});
	});
}
