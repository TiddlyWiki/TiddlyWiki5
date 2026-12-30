/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/text-operations/format-wikitext.js
type: application/javascript
module-type: texteditoroperation

Text editor operation to format/prettify wikitext

\*/

"use strict";

// A macro parsed in isolation can be inline in the document. Follow the
// final branch through any enclosing pragmas to check its original position.
function endsWithMacroBlock(text,start) {
	var nodes = $tw.wiki.parseText("text/vnd.tiddlywiki",text).tree;
	while(nodes && nodes.length) {
		var node = nodes[nodes.length - 1];
		if(node.rule === "macrocallblock" && node.start === start) {
			return true;
		}
		nodes = node.children;
	}
	return false;
}

exports["format-wikitext"] = function(event, operation) {
	if(!$tw.utils.serializeWikitextParseTree) {
		return;
	}
	
	// Get the text to format (selection or entire text)
	var text;
	if(operation.selStart !== operation.selEnd) {
		// Use selection
		text = operation.text.substring(operation.selStart, operation.selEnd);
	} else {
		// Use entire text
		text = operation.text;
	}
	
	if(!text) {
		return;
	}
	
	try {
		// Parse wikitext to AST - this strips leading whitespace automatically
		var parser = $tw.wiki.parseText("text/vnd.tiddlywiki", text);
		if(!parser || !parser.tree) {
			return;
		}
		
		// The serializer supplies required block terminators; trailing whitespace
		// can also be part of a paragraph's text.
		var formattedWikitext = $tw.utils.serializeWikitextParseTree(parser.tree),
			isSelection = operation.selStart !== operation.selEnd,
			last = parser.tree[parser.tree.length - 1];
		if(isSelection && operation.selEnd < operation.text.length) {
			// The selection's end isn't EOF. Keep its original boundary with the
			// following text, including any part of a paragraph separator.
			var boundary = text.slice(text.trimEnd().length);
			if(boundary.includes("\n") || formattedWikitext.endsWith("\n")) {
				formattedWikitext = formattedWikitext.trimEnd() + boundary;
			}
		} else if(isSelection && operation.selStart > 0 && last && last.rule === "macrocallblock" &&
				!text.endsWith("\n") && formattedWikitext.endsWith("\n") &&
				!endsWithMacroBlock(operation.text,operation.selStart + last.start)) {
			formattedWikitext = formattedWikitext.slice(0,-1);
		}
		if(isSelection && operation.selStart > 0) {
			// Leading whitespace discarded by the parser may separate the
			// selection from the preceding paragraph, even across a split CRLF.
			formattedWikitext = text.match(/^\s*/)[0] + formattedWikitext.trimStart();
		}
		
		// Replace the selection or entire text
		operation.replacement = formattedWikitext;
		if(operation.selStart !== operation.selEnd) {
			// Replace selection
			operation.cutStart = operation.selStart;
			operation.cutEnd = operation.selEnd;
		} else {
			// Replace entire text
			operation.cutStart = 0;
			operation.cutEnd = operation.text.length;
		}
		operation.newSelStart = operation.cutStart;
		operation.newSelEnd = operation.cutStart + formattedWikitext.length;
	} catch(e) {
		console.error("Error formatting wikitext:", e);
	}
};
