/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/text-operations/format-wikitext.js
type: application/javascript
module-type: texteditoroperation

Text editor operation to format/prettify wikitext

\*/

"use strict";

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
		var formattedWikitext = $tw.utils.serializeWikitextParseTree(parser.tree);
		if(operation.selStart !== operation.selEnd && operation.selEnd < operation.text.length) {
			// The selection's end isn't EOF. Keep its original boundary with the
			// following text, including any part of a paragraph separator.
			var boundary = text.slice(text.trimEnd().length);
			if(boundary.includes("\n") || formattedWikitext.endsWith("\n")) {
				formattedWikitext = formattedWikitext.trimEnd() + boundary;
			}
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
