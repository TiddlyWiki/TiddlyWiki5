/*\
title: $:/plugins/tiddlywiki/prosemirror/ast/source-preservation.js
type: application/javascript
module-type: library

Keeps the original WikiText for unchanged top-level ProseMirror node groups.
The metadata is editor state only and is never emitted by the WikiText
serializer.

\*/

"use strict";

const SOURCE_ATTR_NAMES = [
	"twSourceGroup",
	"twSourceIndex",
	"twSourceCount",
	"twSourceText",
	"twSourceFingerprint"
];

const SOURCE_ATTR_SET = SOURCE_ATTR_NAMES.reduce((result, name) => {
	result[name] = true;
	return result;
}, Object.create(null));

function getSourceAttrSpec() {
	return {
		twSourceGroup: { default: null },
		twSourceIndex: { default: null },
		twSourceCount: { default: null },
		twSourceText: { default: null },
		twSourceFingerprint: { default: null }
	};
}

function cleanValue(value) {
	if(Array.isArray(value)) {
		return value.map(cleanValue);
	}
	if(!value || typeof value !== "object") {
		return value;
	}
	const result = {};
	for(const key in value) {
		if(!Object.prototype.hasOwnProperty.call(value, key)) {
			continue;
		}
		if(key === "attrs") {
			const attrs = {};
			const sourceAttrs = value.attrs || {};
			for(const attrName in sourceAttrs) {
				if(Object.prototype.hasOwnProperty.call(sourceAttrs, attrName) &&
					!SOURCE_ATTR_SET[attrName] && sourceAttrs[attrName] != null) {
					attrs[attrName] = cleanValue(sourceAttrs[attrName]);
				}
			}
			if(Object.keys(attrs).length > 0) {
				result.attrs = attrs;
			}
		} else if(value[key] !== undefined) {
			result[key] = cleanValue(value[key]);
		}
	}
	return result;
}

function stripSourceMetadata(value) {
	return cleanValue(value);
}

function fingerprintNodes(nodes) {
	return JSON.stringify(stripSourceMetadata(nodes || []));
}

function annotateSourceGroup(nodes, sourceText, groupId) {
	const fingerprint = fingerprintNodes(nodes);
	const count = nodes.length;
	return nodes.map((node, index) => {
		const result = Object.assign({}, node);
		result.attrs = Object.assign({}, node.attrs || {}, {
			twSourceGroup: groupId,
			twSourceIndex: index,
			twSourceCount: count,
			twSourceText: index === 0 ? sourceText : null,
			twSourceFingerprint: index === 0 ? fingerprint : null
		});
		return result;
	});
}

function getGroupId(node) {
	return node && node.attrs && node.attrs.twSourceGroup != null ? node.attrs.twSourceGroup : null;
}

function continuesSourceGroup(previous, next) {
	const step = Number(next.attrs.twSourceIndex) - Number(previous.attrs.twSourceIndex);
	// Indenting or deleting an item leaves a gap in the top-level indexes.
	// Keep these rows together so the list serializer owns their separator.
	return step === 1 || (step > 1 && previous.type === "list" && next.type === "list" &&
		previous.attrs.kind === next.attrs.kind);
}

function isCompleteUnchangedGroup(nodes) {
	if(nodes.length === 0) {
		return false;
	}
	const firstAttrs = nodes[0].attrs || {};
	const expectedCount = Number(firstAttrs.twSourceCount);
	if(!Number.isInteger(expectedCount) || expectedCount !== nodes.length ||
		typeof firstAttrs.twSourceText !== "string" ||
		typeof firstAttrs.twSourceFingerprint !== "string") {
		return false;
	}
	for(let index = 0; index < nodes.length; index++) {
		const attrs = nodes[index].attrs || {};
		if(Number(attrs.twSourceIndex) !== index || Number(attrs.twSourceCount) !== expectedCount) {
			return false;
		}
	}
	return fingerprintNodes(nodes) === firstAttrs.twSourceFingerprint;
}

function countTrailingNewlines(text) {
	const match = (text || "").match(/(?:\r?\n)+$/);
	return match ? (match[0].match(/\r?\n/g) || []).length : 0;
}

function listsShareSerializer(previousNode, nextNode) {
	return previousNode && previousNode.type === "list" &&
		nextNode && nextNode.type === "list" &&
		previousNode.attrs && nextNode.attrs &&
		previousNode.attrs.kind === nextNode.attrs.kind;
}

function ensureCanonicalBoundary(output, previousNode, nextNode, serializeNodes) {
	if(!previousNode || !output) {
		return output;
	}
	const previousCanonical = serializeNodes([stripSourceMetadata(previousNode)], { atDocumentStart: true });
	const canonicalNewlines = countTrailingNewlines(previousCanonical);
	// The list serializer owns separators between adjacent same-kind list
	// nodes. Re-serialized pieces must use the same one-newline boundary unless
	// the next item explicitly carries a preserved blank line.
	const boundaryNewlines = listsShareSerializer(previousNode, nextNode) ?
		(nextNode.attrs.blankLineBefore ? 2 : 1) : 2;
	const requiredNewlines = Math.max(boundaryNewlines, canonicalNewlines);
	const missingNewlines = Math.max(0, requiredNewlines - countTrailingNewlines(output));
	return output + "\n".repeat(missingNewlines);
}

function segmentKeepsOwnEnding(nodes) {
	// A code block may use a line-terminated codeblock widget when its body
	// cannot fit a fence. Keep the serializer's required ending on fresh boot.
	return nodes.length > 0 && (nodes[nodes.length - 1].type === "code_block" || nodes.every(function(node) {
		return node && node.type === "opaque_block";
	}));
}

function restoreSourceBoundary(node, newSource) {
	const attrs = node && node.attrs || {};
	const source = attrs.twSourceText;
	const raw = attrs.rawText;
	if(Number(attrs.twSourceCount) !== 1 || Number(attrs.twSourceIndex) !== 0 ||
		typeof source !== "string" || !raw) {
		return newSource;
	}
	const index = source.indexOf(raw);
	if(index < 0) return newSource;
	const before = source.substring(0, index);
	const after = source.substring(index + raw.length);
	// Parser offsets may exclude the separator owned by this source segment.
	// A widget only edits rawText; replacing it must not join its neighbours.
	return /^\s*$/.test(before + after) ? before + newSource + after : newSource;
}

function serializeWithPreservedSource(docJSON, serializeNodes) {
	const content = docJSON && Array.isArray(docJSON.content) ? docJSON.content : [];
	let output = "";
	let lastSegmentPreserved = true;
	let lastSegmentRegenerated = false;
	for(let index = 0; index < content.length;) {
		const groupId = getGroupId(content[index]);
		if(groupId === null) {
			output = ensureCanonicalBoundary(output, content[index - 1], content[index], serializeNodes);
			output += serializeNodes([stripSourceMetadata(content[index])], { atDocumentStart: index === 0 });
			lastSegmentPreserved = segmentKeepsOwnEnding([content[index]]);
			lastSegmentRegenerated = true;
			index++;
			continue;
		}
		let end = index + 1;
		while(end < content.length && getGroupId(content[end]) === groupId &&
			continuesSourceGroup(content[end - 1], content[end])) {
			end++;
		}
		const group = content.slice(index, end);
		if(isCompleteUnchangedGroup(group)) {
			if(lastSegmentRegenerated) {
				output = ensureCanonicalBoundary(output, content[index - 1], content[index], serializeNodes);
			}
			output += group[0].attrs.twSourceText;
			lastSegmentPreserved = true;
			lastSegmentRegenerated = false;
		} else {
			output = ensureCanonicalBoundary(output, content[index - 1], content[index], serializeNodes);
			output += serializeNodes(stripSourceMetadata(group), { atDocumentStart: index === 0 });
			lastSegmentPreserved = segmentKeepsOwnEnding(group);
			// Editing a row in the final list should keep its existing line
			// ending. A newly inserted list has no source ending to restore.
			const attrs = group[0].attrs;
			if(end === content.length && group.length === attrs.twSourceCount &&
				group.every((node) => node.type === "list") && attrs.twSourceText) {
				const ending = attrs.twSourceText.match(/(?:\r?\n)+$/);
				if(ending) {
					output = output.replace(/(?:\r?\n)+$/,"") + ending[0];
					lastSegmentPreserved = true;
				}
			}
			lastSegmentRegenerated = true;
		}
		index = end;
	}
	// Serializer rules emit block separators after every canonical block. They
	// are required between blocks, but a regenerated final segment should not
	// invent trailing newlines. Exact source groups keep their original ending.
	const lastNode = content[content.length - 1];
	const endsInEmptyParagraph = lastNode && lastNode.type === "paragraph" && !(lastNode.content || []).length;
	return lastSegmentPreserved || endsInEmptyParagraph ? output : output.replace(/(?:\r?\n)+$/g,"");
}

exports.SOURCE_ATTR_NAMES = SOURCE_ATTR_NAMES;
exports.getSourceAttrSpec = getSourceAttrSpec;
exports.stripSourceMetadata = stripSourceMetadata;
exports.fingerprintNodes = fingerprintNodes;
exports.annotateSourceGroup = annotateSourceGroup;
exports.serializeWithPreservedSource = serializeWithPreservedSource;
exports.restoreSourceBoundary = restoreSourceBoundary;
