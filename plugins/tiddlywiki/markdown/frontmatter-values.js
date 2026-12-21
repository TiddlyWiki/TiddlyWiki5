/*\
title: $:/plugins/tiddlywiki/markdown/frontmatter-values.js
type: application/javascript
module-type: library

String and list conventions shared by Markdown frontmatter readers and writers.
\*/
"use strict";

exports.listFields = Object.freeze({tags: true,list: true,aliases: true,cssclasses: true});

exports.readString = function(value) {
	if(value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
		try {
			return JSON.parse(value);
		} catch(error) {
			// Preserve unknown escapes in legacy paths.
			return value.slice(1,-1).replace(/\\(["\\])/g,"$1");
		}
	}
	if(value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
		return value.slice(1,-1).replace(/''/g,"'");
	}
	return value;
};

exports.writeString = function(value) {
	// Keep YAML indicators and values resembling typed scalars literal.
	if(!value || /^\s|\s$|[:#\u0000-\u001f"'\\]|^[!&*%@`|>{}\[\],?]|^-(?:\s|$)/.test(value) ||
			/^(?:---|\.\.\.|true|false|null|~|yes|no|on|off|[+-]?\.(?:inf|nan))$/i.test(value) ||
			/^[+-]?(?:\d|\.\d)/.test(value)) {
		return JSON.stringify(value);
	}
	return value;
};

// Split a flow list only at top-level commas, never inside a quote or link.
exports.readList = function(value,parseItem) {
	const items = [];
	let start = 1, quote = "", depth = 0;
	for(let index = 1; index < value.length - 1; index++) {
		const ch = value[index];
		if(quote) {
			if(ch === "\\" && quote === '"') {
				index++;
			} else if(ch === quote) {
				quote = "";
			}
		} else if((ch === '"' || ch === "'") && !value.slice(start,index).trim()) {
			quote = ch;
		} else if(ch === "[" || ch === "{") {
			depth++;
		} else if(ch === "]" || ch === "}") {
			depth--;
		} else if(ch === "," && !depth) {
			items.push(parseItem(value.slice(start,index).trim()));
			start = index + 1;
		}
	}
	const last = value.slice(start,-1).trim();
	if(last) {
		items.push(parseItem(last));
	}
	return items;
};
