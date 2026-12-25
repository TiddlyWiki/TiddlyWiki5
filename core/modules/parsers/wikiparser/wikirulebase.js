/*\
title: $:/core/modules/parsers/wikiparser/rules/wikirulebase.js
type: application/javascript
module-type: global

Base class for wiki parser rules

\*/

"use strict";

/**
 * @typedef {import('../base.js').ParseTreeNode} ParseTreeNode
 * @typedef {import('../base.js').ParseTreeAttribute} ParseTreeAttribute
 * @typedef {{ block?: boolean, inline?: boolean, pragma?: boolean }} RuleTypes
 */

/**
 * Individual rule modules supply the name, flags, regexp and parse method.
 * @typedef {Object} WikiRule
 * @property {string} name
 * @property {RuleTypes} types
 * @property {RuleTypes} is
 * @property {string[]} [flags] - Individual parts of the rule that can be switched off
 * @property {string[]} [disabledFlags] - Flags disabled for this rule instance
 * @property {RegExp} matchRegExp
 * @property {RegExpExecArray | null} match
 * @property {any} parser
 * @property {(parser: any) => void} init
 * @property {(startPos: number) => number | undefined} findNextMatch
 * @property {() => ParseTreeNode[]} parse
 * @typedef {WikiRule} WikiRuleBase
 */

/**
 * Base class for all wiki parser rules.
 *
 * Individual rules extend this class by adding properties such as
 * `name`, `types`, `matchRegExp`, `init()`, and `parse()`.
 *
 * This constructor is always overridden with a blank constructor in subclasses
 * and so should not be used directly.
 */
var WikiRuleBase = function() {
};

/**
 * Initialise the rule with the given parser instance.
 * Individual rules override this to set `this.matchRegExp` etc.
 *
 * @param {any} parser - The active WikiParser instance
 */
WikiRuleBase.prototype.init = function(parser) {
	this.parser = parser;
};

/**
 * Find the next position in the source where this rule matches,
 * starting from `startPos`. Returns `undefined` if no match is found.
 *
 * The default implementation uses `this.matchRegExp`. Rules that need
 * more complex look-ahead override this method.
 *
 * @param {number} startPos - Position to start searching from
 * @returns {number | undefined} Index of the next match, or `undefined`
 */
WikiRuleBase.prototype.findNextMatch = function(startPos) {
	this.matchRegExp.lastIndex = startPos;
	this.match = this.matchRegExp.exec(this.parser.source);
	return this.match ? this.match.index : undefined;
};

exports.WikiRuleBase = /** @type {new () => WikiRule} */ (WikiRuleBase);
