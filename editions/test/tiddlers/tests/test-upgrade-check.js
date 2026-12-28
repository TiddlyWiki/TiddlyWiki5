/*\
title: test-upgrade-check.js
type: application/javascript
tags: [[$:/tags/test-spec]]

Tests the checks on an upgraded wiki

\*/

"use strict";

describe("Upgraded wiki checks", function() {

	const PLAIN = "<script class=\"tiddlywiki-tiddler-store\" type=\"application/json\">[]</script>",
		ENCRYPTED = "<pre id=\"encryptedStoreArea\" type=\"text/plain\" style=\"display:none;\">{}</pre>";

	function wiki(version,store) {
		return "<!doctype html>\n<html><meta name=\"tiddlywiki-version\" content=\"" + version + "\" />" + store + "</html>\n";
	}

	function check(text,encrypted) {
		return $tw.utils.checkUpgradedWiki(text,{version: "5.4.0", encrypted: !!encrypted});
	}

	it("should accept the same or a newer version", function() {
		expect(check(wiki("5.4.0",PLAIN))).toBeNull();
		expect(check(wiki("5.5.0-prerelease",PLAIN))).toBeNull();
		expect(check(wiki("5.4.0",ENCRYPTED))).toBeNull();
	});

	it("should reject an older version", function() {
		expect(check(wiki("5.3.8",PLAIN))).toBe("older");
	});

	it("should reject anything that is not a complete wiki", function() {
		expect(check(undefined)).toBe("not-a-wiki");
		expect(check("")).toBe("not-a-wiki");
		expect(check("<html><body>Hello</body></html>")).toBe("not-a-wiki");
		expect(check(wiki("5.4.0",""))).toBe("not-a-wiki");
		expect(check(wiki("nonsense",PLAIN))).toBe("not-a-wiki");
		expect(check(wiki("5.4.0",PLAIN).replace("</html>",""))).toBe("not-a-wiki");
	});

	it("should require an encrypted store and no plain one of an encrypted wiki", function() {
		expect(check(wiki("5.4.0",ENCRYPTED),true)).toBeNull();
		expect(check(wiki("5.4.0",PLAIN),true)).toBe("not-encrypted");
		expect(check(wiki("5.4.0",ENCRYPTED + PLAIN),true)).toBe("not-encrypted");
	});

});
