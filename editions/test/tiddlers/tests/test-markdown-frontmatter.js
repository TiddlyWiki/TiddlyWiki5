/*\
title: test-markdown-frontmatter.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests markdown frontmatter deserializing and serializing.

\*/

/* eslint-env node, browser, jasmine */
"use strict";

describe("markdown frontmatter tests", function() {
	const markdownDeserializer = require("$:/plugins/tiddlywiki/markdown/serializer/deserializer.js"),
		markdownSerializer = require("$:/plugins/tiddlywiki/markdown/serializer/serializer.js"),
		frontmatterUtils = require("$:/plugins/tiddlywiki/markdown/serializer/frontmatter-utils.js");

	it("reads Obsidian flow lists and preserves quoted commas",function() {
		const fields = frontmatterUtils.parseYamlLikeFields("aliases: [\"One, Two\", 'it''s nice']\ncssclasses: [wide, blue]\ntags: []");
		expect($tw.utils.parseStringArray(fields.aliases)).toEqual(["One, Two","it's nice"]);
		expect(fields.cssclasses).toBe("wide blue");
		expect(fields.tags).toBe("");
	});

	it("should deserialize YAML-style frontmatter from markdown", function() {
		const source = [
			"---",
			"title: Frontmatter Title",
			"tags:",
			"  - alpha",
			"  - beta gamma",
			"aliases:",
			"  - Alias One",
			"description: \"value: with colon\"",
			"---",
			"",
			"Body line 1",
			"---",
			"Body line 3"
		].join("\n");
		const tiddlers = markdownDeserializer["text/x-markdown"](source,Object.create(null)),
			tiddler = tiddlers[0];
		expect(tiddler.title).toBe("Frontmatter Title");
		expect(tiddler.type).toBe("text/x-markdown");
		expect(tiddler.tags).toBe("alpha [[beta gamma]]");
		expect(tiddler.aliases).toBe("[[Alias One]]");
		expect(tiddler.description).toBe("value: with colon");
		expect(tiddler.text).toBe("Body line 1\n---\nBody line 3");
	});

	it("should serialize markdown tiddler fields into frontmatter", function() {
		const serializer = markdownSerializer["text/x-markdown"],
			tiddler = new $tw.Tiddler({
				title: "Serializer Title",
				type: "text/x-markdown",
				tags: "alpha [[beta gamma]]",
				aliases: "[[Alias One]]",
				text: "Body"
			});
		expect(serializer).toBeDefined();
		const output = serializer(tiddler);
		expect(output).toContain("---\n");
		expect(output).toContain("title: Serializer Title");
		expect(output).toContain("tags:\n  - alpha\n  - beta gamma");
		expect(output).toContain("aliases:\n  - Alias One");
		expect(output).toContain("\n---\n\nBody");
	});

	it("should round-trip quoted strings and backslashes in scalar and list fields", function() {
		const listItems = ['"quoted item"',"'single quoted item'","C:\\Temp\\file"],
			fields = {
				description: '"Literal outer quotes" and \\backslashes',
				tags: $tw.utils.stringifyList(listItems)
			},
			yaml = frontmatterUtils.stringifyYamlLikeFields(fields),
			parsed = frontmatterUtils.parseYamlLikeFields(yaml);
		expect(yaml).toContain("description: " + JSON.stringify(fields.description));
		expect(parsed.description).toBe(fields.description);
		expect($tw.utils.parseStringArray(parsed.tags)).toEqual(listItems);
	});

	it("should round-trip newlines, carriage returns and CRLF in scalar values", function() {
		const fields = {
				lf: "line one\nline two",
				cr: "line one\rline two",
				crlf: "line one\r\nline two"
			},
			yaml = frontmatterUtils.stringifyYamlLikeFields(fields),
			parsed = frontmatterUtils.parseYamlLikeFields(yaml);
		expect(yaml).not.toContain("\r");
		expect(yaml.split("\n").length).toBe(3);
		expect(parsed.lf).toBe(fields.lf);
		expect(parsed.cr).toBe(fields.cr);
		expect(parsed.crlf).toBe(fields.crlf);
	});

	it("should parse CRLF frontmatter and preserve CRLF in the body", function() {
		const source = "---\r\ndescription: \"line one\\r\\nline two\"\r\ntags:\r\n  - \"quoted item\"\r\n---\r\n\r\nBody\r\n";
		const parsed = frontmatterUtils.parseFrontmatter(source);
		expect(parsed.fields.description).toBe("line one\r\nline two");
		expect($tw.utils.parseStringArray(parsed.fields.tags)).toEqual(["quoted item"]);
		expect(parsed.body).toBe("Body\r\n");
	});

	it("should parse legacy unknown escapes and YAML single-quoted strings", function() {
		const parsed = frontmatterUtils.parseYamlLikeFields([
			"legacy: \"C:\\unknown\\path and \\q\"",
			"single: 'it''s \\literal'",
			"list:",
			"  - 'single quoted'",
			"  - \"C:\\\\Temp\""
		].join("\n"));
		expect(parsed.legacy).toBe("C:\\unknown\\path and \\q");
		expect(parsed.single).toBe("it's \\literal");
		expect($tw.utils.parseStringArray(parsed.list)).toEqual(["single quoted","C:\\Temp"]);
	});

	it("should reject frontmatter with non-exact delimiter lines", function() {
		expect(frontmatterUtils.parseFrontmatter("----\ntitle: Test\n---\nBody")).toBeNull();
		expect(frontmatterUtils.parseFrontmatter("--- \ntitle: Test\n---\nBody")).toBeNull();
		expect(frontmatterUtils.parseFrontmatter("---\ntitle: Test\n----\nBody")).toBeNull();
		expect(frontmatterUtils.parseFrontmatter("---\ntitle: Test\n--- trailing\nBody")).toBeNull();
	});
});
