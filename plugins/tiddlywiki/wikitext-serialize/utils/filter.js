/*\
title: $:/plugins/tiddlywiki/wikitext-serialize/utils/filter.js
type: application/javascript
module-type: utils

Filter parse tree serialization utility functions.

Serializes the output of $tw.wiki.parseFilter() back into a filter string.

Why this fits in one file: the filter AST has a uniform, flat schema —
every node follows the same shape (run → operators → operands), unlike
the wikitext AST where each rule creates entirely different node structures.

The filter parser preserves CST (Concrete Syntax Tree) information in the
`titleQuote` property on shorthand title operators so that the original
quote style can be round-tripped:
  - `titleQuote: "double"` → "My Title"
  - `titleQuote: "single"` → 'My Title'
  - `titleQuote: "none"`   → MyTitle  (unquoted)
  - absent / undefined     → [title[My Title]]  (explicit bracket form)

\*/

"use strict";

/*
Serialize a single filter operand back to its bracket string.
*/
const serializeOperand = (operand) => {
	if(operand.indirect) return `{${operand.text}}`;
	if(operand.variable) return `<${operand.text}>`;
	if(operand.multiValuedVariable) return `(${operand.text})`;
	return `[${operand.text}]`;
};

/*
Return a shorthand title only when the core filter parser will read it as one
title in this run. Otherwise return undefined so that the caller can use the
bracketed operator form.
*/
const serializeShorthandTitle = (operator, prefix) => {
	const text = operator.operands[0].text;
	const serializeQuoted = (quote) => (text && text.indexOf(quote) === -1 ? `${quote}${text}${quote}` : undefined);
	const serializeQuotedFallback = () => {
		const serialized = serializeQuoted('"') || serializeQuoted("'");
		if(serialized === undefined && text.indexOf("]") !== -1) {
			// Escape only the delimiter and literal percent signs. The core
			// decoder restores the exact title without introducing a new syntax.
			return `[title[${text.replace(/%/g,"%25").replace(/\]/g,"%5D")}]decodeuricomponent[]]`;
		}
		return serialized;
	};
	if(operator.titleQuote === "double") {
		return serializeQuoted('"') || serializeQuotedFallback();
	}
	if(operator.titleQuote === "single") {
		return serializeQuoted("'") || serializeQuotedFallback();
	}
	if(operator.titleQuote === "none") {
		const startsQuote = text.charAt(0) === '"' || text.charAt(0) === "'";
		const startsRunPrefix = !prefix && /^(?:[+\-~=]|:\w)/.test(text);
		const mergesIntoLongerPrefix = prefix === "=" && text.charAt(0) === ">";
		if(text && !/[\s\[\]]/.test(text) && !startsQuote && !startsRunPrefix && !mergesIntoLongerPrefix) {
			return text;
		}
		return serializeQuotedFallback();
	}
};

/*
Serialize a single filter operator (name + optional suffix + operands) to string.
*/
const serializeOperator = (operator) => {
	// Deprecated regexp operand /pattern/(flags) — operator.regexp is a compiled RegExp
	if(operator.regexp) {
		const flagsPart = operator.regexp.flags ? `(${operator.regexp.flags})` : "";
		return `${operator.prefix || ""}${operator.operator}/${operator.regexp.source}/${flagsPart}`;
	}
	// Operator negation prefix ("!"), name, optional raw suffix
	let result = `${operator.prefix || ""}${operator.operator}`;
	if(operator.suffix) {
		result += `:${operator.suffix}`;
	}
	// Operands, comma-separated from the second one onwards
	operator.operands.forEach((operand, index) => {
		if(index > 0) result += ",";
		result += serializeOperand(operand);
	});
	return result;
};

/*
Serialize a filter parse tree (as returned by $tw.wiki.parseFilter()) back to a
filter string.

Options:
  maxRunsPerLine {number} - if set, insert a newline + indent after every N runs
                            (useful for formatting long filters). Default: unlimited.
  indent {string}         - indentation string used when wrapping. Default: "  ".
  wrapAt {number}         - if set, wrap at approximately this column width by
                            inserting a newline before the next run that would exceed
                            it. Default: unlimited.
*/
exports.serializeFilterParseTree = function serializeFilterParseTree(tree, options) {
	if(!$tw.utils.isArray(tree)) return "";

	options = options || {};
	const indent = options.indent !== undefined ? options.indent : "  ";
	const maxRunsPerLine = options.maxRunsPerLine || 0;
	const wrapAt = options.wrapAt || 0;

	// Skip empty operations (e.g. produced by empty quoted titles "" / '' which
	// parseFilter ignores rather than pushing into results).
	const runs = tree
		.filter((operation) => operation.operators.length > 0)
		.map((operation) => {
			// Reconstruct the run prefix: named (:filter, :reduce:flat…) or symbolic (+, -, ~, =, =>)
			let prefix = "";
			if(operation.namedPrefix) {
				prefix = `:${operation.namedPrefix}`;
				if(operation.suffixes) {
					operation.suffixes.forEach((subsuffix) => {
						prefix += `:${subsuffix.join(",")}`;
					});
				}
			} else if(operation.prefix) {
				prefix = operation.prefix;
			}

			// Shorthand title operators are serialized without brackets only when
			// their operands can still be represented safely in that syntax.
			const isTitleShorthand = operation.operators.length === 1 &&
				operation.operators[0].titleQuote !== undefined &&
				operation.operators[0].operator === "title" &&
				!operation.operators[0].prefix &&
				operation.operators[0].operands.length === 1 &&
				!operation.namedPrefix;
			if(isTitleShorthand) {
				const shorthandTitle = serializeShorthandTitle(operation.operators[0], operation.prefix);
				if(shorthandTitle !== undefined) {
					return prefix + shorthandTitle;
				}
			}

			const operatorsStr = operation.operators.map(serializeOperator).join("");
			return `${prefix}[${operatorsStr}]`;
		});

	// Simple join if no wrapping requested
	if(!maxRunsPerLine && !wrapAt) {
		return runs.join(" ");
	}

	// Apply wrapping: the inter-run space separator is replaced by newline + indent
	// when wrapping is needed. No trailing space is left on the wrapped line.
	let output = "";
	let lineLen = 0;
	let runsOnLine = 0;
	runs.forEach((run, index) => {
		const needsWrap = index > 0 &&
			((maxRunsPerLine && runsOnLine >= maxRunsPerLine) ||
			 (wrapAt && lineLen + 1 + run.length > wrapAt));
		if(needsWrap) {
			output += "\n" + indent + run;
			lineLen = indent.length + run.length;
			runsOnLine = 1;
		} else {
			if(index > 0) output += " ";
			output += run;
			lineLen += (index > 0 ? 1 : 0) + run.length;
			runsOnLine++;
		}
	});
	return output;
};
