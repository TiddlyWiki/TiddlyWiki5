/*\
title: $:/core/modules/utils/filepaths.js
type: application/javascript
module-type: utils

Tiddler file naming that needs no file system, shared by the Node.js saver and the browser

\*/

"use strict";

/*
Make a widget with the global macros available to it
*/
exports.makeGlobalsImportWidget= function(wiki) {
	let widget = wiki.makeWidget({tree: [
		wiki.makeImportVariablesParseTreeNode("$:/core/config/GlobalImportFilter",{filterType:"indirect", type: "widget", children: [{type: "widget", children:[] }]})
	]});
	widget.render($tw.fakeDocument.createElement("div"),null);
	return widget.children[0].children[0];
};

/*
Get the file type, meta file flag and extension a tiddler is saved with
Options include:
	extFilters: optional array of filters to be used to generate the extension
	wiki: optional wiki for evaluating the extFilters
	widget: optional parent widget for evaluating the extFilters (defaults to a widget with the global macros imported)
Returns {type, hasMetaFile, extension} plus encoding when an extension filter picks a non-tiddler type
*/
exports.getTiddlerFileType = function(tiddler,options) {
	var result = {},
		metaExt;
	// Check if the tiddler has any unsafe fields that can't be expressed in a .tid or .meta file: containing control characters, or leading/trailing whitespace
	var hasUnsafeFields = false;
	$tw.utils.each(tiddler.getFieldStrings(),function(value,fieldName) {
		if(fieldName !== "text") {
			hasUnsafeFields = hasUnsafeFields || /[\x00-\x1F]/mg.test(value);
			hasUnsafeFields = hasUnsafeFields || ($tw.utils.trim(value) !== value);
		}
		hasUnsafeFields = hasUnsafeFields || /:|#/mg.test(fieldName);
	});
	if(hasUnsafeFields) {
		// Save as a JSON file
		result.type = "application/json";
		result.hasMetaFile = false;
	} else {
		// Save as a .tid file or a text/binary file plus a .meta file
		var tiddlerType = tiddler.fields.type || "text/vnd.tiddlywiki";
		if(tiddlerType === "text/vnd.tiddlywiki" || tiddlerType === "text/vnd.tiddlywiki-multiple" || tiddler.hasField("_canonical_uri")) {
			result.type = "application/x-tiddler";
			result.hasMetaFile = false;
		} else {
			result.type = tiddlerType;
			result.hasMetaFile = true;
		}
		if(options.extFilters) {
			// Check for extension overrides
			metaExt = $tw.utils.generateTiddlerExtension(tiddler.fields.title,{
				extFilters: options.extFilters,
				wiki: options.wiki,
				widget: options.widget
			});
			if(metaExt) {
				if(metaExt === ".tid") {
					// Overriding to the .tid extension needs special handling
					result.type = "application/x-tiddler";
					result.hasMetaFile = false;
				} else if(metaExt === ".json") {
					// Overriding to the .json extension needs special handling
					result.type = "application/json";
					result.hasMetaFile = false;
				} else {
					// If the new type matches a known extension, use that MIME type's encoding
					var extInfo = $tw.utils.getFileExtensionInfo(metaExt);
					result.type = extInfo ? extInfo.type : null;
					result.encoding = $tw.utils.getTypeEncoding(metaExt);
					result.hasMetaFile = true;
				}
			}
		}
	}
	// Take the file extension from the tiddler content type or metaExt
	result.extension = metaExt || ($tw.config.contentTypeInfo[result.type] || {extension: ""}).extension;
	return result;
};

/*
Generate the file extension for saving a tiddler
Options include:
	extFilters: optional array of filters to be used to generate the extention
	wiki: optional wiki for evaluating the extFilters
	widget: optional parent widget for evaluating the extFilters (defaults to a widget with the global macros imported)
*/
exports.generateTiddlerExtension = function(title,options) {
	var extension;
	// Check if any of the extFilters applies
	if(options.extFilters && options.wiki) {
		// Evaluate as a cascade so that currentTiddler and the global macros are available
		extension = options.wiki.filterCascade([title],options.extFilters,options.widget || $tw.utils.makeGlobalsImportWidget(options.wiki),{skipEmptyResults: true})[0];
	}
	return extension;
};

/*
Get the base path the first matching pathFilter gives a tiddler, or undefined
Options include:
	pathFilters: optional array of filters to be used to generate the base path
	wiki: optional wiki for evaluating the pathFilters
	widget: optional parent widget for evaluating the pathFilters (defaults to a widget with the global macros imported)
*/
exports.generateTiddlerPathFromFilters = function(title,options) {
	var filepath;
	if(options.pathFilters && options.wiki) {
		// Evaluate as a cascade so that currentTiddler and the global macros are available, as for the cascade filter run prefix
		filepath = options.wiki.filterCascade([title],options.pathFilters,options.widget || $tw.utils.makeGlobalsImportWidget(options.wiki),{skipEmptyResults: true})[0];
	}
	return filepath;
};

/*
Make a base path and extension safe for cross-platform file names
Options include:
	title: the tiddler title, used when nothing of the path is left
	extension: file extension to be added to the finished filepath
	pinFilepath: true to keep a pinned path's characters and trailing dots
Returns {filepath, extension}
*/
exports.sanitizeTiddlerFilepath = function(filepath,options) {
	var title = options.title || "",
		extension = options.extension || "",
		pinFilepath = !!options.pinFilepath;
	// Replace any leading spaces with the same number of underscores
	filepath = filepath.replace(/^ +/,function (u) { return u.replace(/ /g, "_");});
	//If the path does not start with "." or ".." && a path seperator, then
	if(!/^\.{1,2}[/\\]/g.test(filepath)) {
		// Don't let the filename start with any dots because such files are invisible on *nix
		filepath = filepath.replace(/^\.+/g,function (u) { return u.replace(/\./g, "_");});
	}
	// Replace any Unicode control codes
	filepath = filepath.replace(/[\x00-\x1f\x80-\x9f]/g,"_");
	// Replace any characters that can't be used in cross-platform filenames.
	if(!pinFilepath) {
		filepath = $tw.utils.transliterate(filepath.replace(/<|>|~|\:|\"|\||\?|\*|\^|\\/g,"_"));
	}
	// Per segment (catches "sub/CON"), MUST be after transliterate which can create a
	// reserved name. Reserved names are wrapped on every path incl pinned;
	// trailing dots/spaces (Windows strips) fixed for generated names, not pinned.
	filepath = filepath.split("/").map(function(segment) {
		if(segment === "" || segment === "." || segment === "..") {
			return segment;
		}
		segment = segment.replace(/^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i,"_$1_");
		if(!pinFilepath) {
			segment = segment.replace(/[. ]+$/,function(u) { return u.replace(/[. ]/g,"_"); });
		}
		return segment;
	}).join("/");
	// Replace any dots or spaces at the end of the extension with the same number of underscores
	extension = extension.replace(/[\. ]+$/, function (u) { return u.replace(/[\. ]/g, "_");});
	// Truncate the extension if it is too long
	if(extension.length > 32) {
		extension = extension.substr(0,32);
	}
	// If the filepath already ends in the extension then remove it
	if(filepath.substring(filepath.length - extension.length) === extension) {
		filepath = filepath.substring(0,filepath.length - extension.length);
	}
	// Truncate the filename if it is too long
	if(filepath.length > 200) {
		filepath = filepath.substr(0,200);
	}
	// If the resulting filename is blank (eg because the title is just punctuation)
	if(!filepath || /^_+$/g.test(filepath)) {
		// ...then just use the character codes of the title
		filepath = "";
		$tw.utils.each(title.split(""),function(char) {
			if(filepath) {
				filepath += "-";
			}
			filepath += char.charCodeAt(0).toString();
		});
	}
	return {filepath: filepath, extension: extension};
};
