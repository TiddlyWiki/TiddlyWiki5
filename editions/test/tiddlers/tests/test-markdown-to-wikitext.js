/*\
title: test-markdown-to-wikitext.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests markdown to wikitext conversion.

\*/

const DataWidget = require("$:/core/modules/widgets/data.js").data;

describe("Markdown to Wikitext conversion tests", function() {
	// Check if markdown conversion is available
	if(!$tw.utils.markdownTextToWikiAST) {
		pending("Markdown conversion not available (markdown plugin may not be installed)");
		return;
	}
	function convert(source) {
		return $tw.utils.serializeWikitextParseTree($tw.utils.markdownTextToWikiAST(source)).trimEnd();
	}
	function render(source) {
		return $tw.wiki.renderText("text/html","text/vnd.tiddlywiki",convert(source));
	}
	it("uses the Markdown parser's extensions", function() {
		expect(convert("H~2~O x^2^ ++new++ ==marked==")).toBe("H,,2,,O x^^2^^ <ins>new</ins> <mark>marked</mark>");
		expect(convert("Term\n: Definition")).toBe("; Term\n: Definition");
	});
	it("links repeated and inline footnotes back to each reference", function() {
		const html = render("a[^x] b[^x] ^[note]\n\n[^x]: hello"),
			targets = html.match(/href="##fn[^"]+"/g);
		expect(targets.length).toBe(6);
		expect(targets[0]).toBe(targets[1]);
		expect(targets[0]).not.toBe(targets[2]);
		expect(new Set(targets.slice(3)).size).toBe(3);
		targets.forEach((target) => {
			expect(html).toContain(target.replace('href="#','id="'));
		});
	});
	it("preserves WikiText expressions and raw HTML", function() {
		const source = "[[Alias|Target]] [img width=20 [foo|bar]] {{Hello}} <<foo>>\n\n<pre>**hi**</pre>";
		expect(convert(source)).toBe(source);
	});
	it("keeps all the children of a link", function() {
		expect(convert("[Label](#Topic 'Hint')")).toBe("[[Label|Topic]]");
		expect(render("[Label](https://example.com 'Hint')")).toContain("class=\"tc-tiddlylink-external\"");
		expect(convert("[a **b** c](#My%20Topic)")).toBe("<$link to=\"My Topic\">a ''b'' c</$link>");
		expect(convert("[![alt](x.png)](https://example.com)")).toBe("<a href=\"https://example.com\">[img[alt|x.png]]</a>");
		expect(convert("[](url)")).toBe("<a href=\"url\"></a>");
		expect(render("[a](url 'say \"hi\"')")).toContain("title=\"say &quot;hi&quot;\"");
	});
	it("keeps image alt text and tooltip in native image syntax", function() {
		const source = "![Description](photo.png 'Hover | text')";
		expect(convert(source)).toBe('[img alt="Description" tooltip="Hover | text" [photo.png]]');
		expect(render(source)).toContain('alt="Description"');
		expect(render(source)).toContain('title="Hover | text"');
	});
	it("keeps escaped punctuation out of WikiText syntax", function() {
		expect(render("\\* item")).toBe("<p>* item</p>");
		expect(render("``a`b``")).toBe("<p><code>a`b</code></p>");
		expect(render("|a|b|\n|---|---|\n|x\\|y|z|")).toContain("<td>x|y</td><td>z</td>");
	});
	it("keeps starting numbers and paragraphs inside list items", function() {
		expect(render("3. third\n4. next")).toContain("<ol start=\"3\">");
		expect(render("- one\n\n  two")).toContain("<li><p>one</p><p>two</p></li>");
	});
	it("preserves inline and display math when KaTeX is enabled", function() {
		const MarkdownIt = require("$:/plugins/tiddlywiki/markdown/markdown-it.js");
		const md = new MarkdownIt().use(require("$:/plugins/tiddlywiki/markdown/markdown-it-katex.js"));
		function convert(source) {
			return $tw.utils.serializeWikitextParseTree($tw.utils.mdASTToWikiAST(md.parse(source,{}))).trimEnd();
		}
		expect(convert("This is a $y=x$ and $a_i+b_i$.")).toBe("This is a $$y=x$$ and $$a_i+b_i$$.");
		expect(convert("$a+\nb$")).toBe("$$a+ b$$");
		expect(convert("$$x^2$$")).toBe("$$\nx^2\n$$");
		const display = "$$\nT = \\int_0^1 f(x)dx\n$$";
		expect(convert(display)).toBe(display);
		expect(convert("Keep `$x$` and $5 or $10.")).toBe("Keep `$x$` and $5 or $10.");
	});
	const cases = $tw.wiki.filterTiddlers("[all[shadows+tiddlers]tag[$:/tags/markdown-to-wikitext-test-spec]]");
	$tw.utils.each(cases, function(title) {
		it("should convert markdown to wikitext correctly for " + title, function() {
			// Extract sub-tiddlers from compound tiddler using DataWidget
			const dataWidget = new DataWidget({}, {
				wiki: $tw.wiki,
				document: $tw.fakeDocument
			});
			const tiddlers = dataWidget.extractCompoundTiddler(title);
			if(tiddlers.length === 0) {
				throw new Error("Test tiddler " + title + " must be of type text/vnd.tiddlywiki-multiple");
			}
			const wikiAST = $tw.utils.markdownTextToWikiAST(tiddlers[0].fields.text || "");
			const wikitext = $tw.utils.serializeWikitextParseTree(wikiAST);
			// Trim trailing whitespace for comparison
			expect(wikitext.trimEnd()).toBe((tiddlers[1].fields.text || "").trimEnd());
		});
	});
});
