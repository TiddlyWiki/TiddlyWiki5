/**
 * Base type definitions for TiddlyWiki's parser infrastructure.
 *
 * This file is intentionally NOT marked as a TiddlyWiki module (it has no
 * tiddler-style file header), so it is never loaded into the wiki runtime.
 * It exists solely for TypeScript type inference via JSDoc annotations.
 *
 * Run `npm run build:types` from the project root to generate `.d.ts`
 * files in `types/core/`.
 */

"use strict";

/**
 * Represents a macro call parse tree node (used inside attribute values).
 *
 * @typedef {Object} IMacroCallParseTreeNode
 * @property {"macro"} type
 * @property {string} name - Name of the macro being called
 * @property {Array<{name: string, value: string}>} params - Macro parameters
 * @property {number} start - Start position in source text
 * @property {number} end - End position in source text
 */

/**
 * Represents an attribute in a parse tree node.
 *
 * @typedef {Object} ParseTreeAttribute
 * @property {'string' | 'number' | 'bigint' | 'boolean' | 'macro' | 'macro-parameter' | 'indirect' | 'filtered' | 'substituted'} type - Kind of attribute value
 * @property {string | IMacroCallParseTreeNode} [value] - The attribute value
 * @property {string} [name] - Attribute name
 * @property {number} [start] - Start position in source text
 * @property {number} [end] - End position in source text
 * @property {string} [textReference] - For indirect attributes, the text reference
 * @property {string} [filter] - For filtered attributes, the filter expression
 * @property {string} [rawValue] - For substituted attributes, the original template
 */

/**
 * Base structure shared by all parse tree nodes.
 *
 * @typedef {Object} ParseTreeNode
 * @property {string} type - Widget type that will render this node (e.g. "element", "text", "codeblock")
 * @property {string} [text] - Content of a text node
 * @property {string} [rule] - Parse rule that generated this node
 * @property {number} [start] - Start position in source text
 * @property {number} [end] - End position in source text
 * @property {Record<string, ParseTreeAttribute>} [attributes] - Attributes of the widget
 * @property {ParseTreeNode[]} [children] - Child parse nodes
 */

/**
 * Common shape of a TiddlyWiki parser instance.
 *
 * @typedef {Object} Parser
 * @property {ParseTreeNode[]} tree - Result parse tree
 * @property {string} source - Original source text
 * @property {string} type - Source MIME type
 */
