/*! `tiddlywiki` (git: 25dd767) for Highlight.js 11.12.0 | (c) 2026 cdruan | MIT License */

(function () {
var hljsGrammar = (function (exports) {
	'use strict';

	const IDENT_RE = '[a-zA-Z-][a-zA-Z0-9_.-]*';

	const DQUOTE_STRING = {
		scope: 'string',
		begin: '"',
		end: '"',
		relevance: 0,
	};

	const SQUOTE_STRING = {
		scope: 'string',
		begin: "'",
		end: "'",
		relevance: 0,
	};

	const TQUOTE_STRING = {
		scope: 'string',
		begin: '"""',
		end: '"""',
		relevance: 0,
	};

	const DBRACKET_STRING = {
		scope: 'string',
		begin: '\\[\\[',
		end: '\\]\\]',
		relevance: 0,
	};

	/**
	 * @param {string} terminator - either '>' or '>>'
	 * @returns {Mode []}
	 */
	function staticValues(terminator) {
		const expr1 = '[^\\s>"\']';
		const expr2 = '(?:>(?!>))';

		const unquotedRe = terminator === '>' ? `${expr1}+` : `(?:${expr1}|${expr2})+`;
		const tquote = Object.assign({}, TQUOTE_STRING, { label: 'tquote' });
		const dquote = Object.assign({}, DQUOTE_STRING, { label: 'dquote' });
		const squote = Object.assign({}, SQUOTE_STRING, { label: 'squote' });
		const dbracket = Object.assign({}, DBRACKET_STRING, { label: 'dbracket' });

		return [
			tquote,
			dquote,
			squote,
			dbracket,
			{
				// unquoted string literal
				scope: 'string',
				label: 'unquoted',
				begin: unquotedRe,
			},
		];
	}

	/**
	 * @param {Mode[]} values - array of static values
	 * @returns {Mode}
	 */
	function staticNamedArg(values) {
		return {
			begin: [
				/\s+/,
				IDENT_RE,
				/\s*:\s*/,
			],
			beginScope: {
				2: 'attr',
			},
			relevance: 0,
			contains: [
				{
					endsParent: true,
					variants: values,
				},
			],
		};
	}

	/*
	Language: TiddlyWiki
	Requires: css.js, javascript.js, tiddlywiki-filter.js
	Author: cdruan <80615570+cdruan@users.noreply.github.com>
	Category: markup
	*/


	/** @type {LanguageFn} */
	function tiddlywiki (hljs) {
		const regex = hljs.regex;

		// Must set subLanguage to exact language name registered in highlight.js, not aliases.
		// So set up a map to lookup registered name
		const LANGUAGE_MAP = new Map();

		for (const lang of hljs.listLanguages()) {
			const dfn = hljs.getLanguage(lang);

			if (dfn) {
				LANGUAGE_MAP.set(lang, lang);

				if (!dfn.aliases) {
					continue;
				}

				for (const alias of dfn.aliases) {
					LANGUAGE_MAP.set(alias, lang);
				}
			}
		}

		const TAG_NAME_RE = /[$a-zA-Z0-9.-]+/;
		const ATTR_NAME_RE = /[^/\s>"'`=:)]+/;
		const UNQUOTED_ATTR_RE = /[^/\s<>"'`=]+/;

		const MACRO_IDENT_RE = '[^\\s(>]+'; /* /[^\s(>]+/; */

		const MACRO_SUBST = {
			scope: 'subst',
			variants: [
				{
					match: `\\$\\(${IDENT_RE}\\)\\$`,
					relevance: 5,
				},
				{
					match: `\\$${IDENT_RE}\\$`,
					relevance: 5,
				},
				{
					match: `<<__${IDENT_RE}__>>`,
					relevance: 5,
				},
			],
		};

		const TICK_STRING = hljs.inherit(DQUOTE_STRING, {
			begin: '`',
			end: '`',
		});
		const TTICK_STRING = hljs.inherit(DQUOTE_STRING, {
			begin: '```',
			end: '```',
		});
		const MVV_STRING = hljs.inherit(DQUOTE_STRING, {
			scope: 'variable',
			begin: '\\(\\(',
			end: '\\)\\)',
		});

		const PARAM_DEFAULT = {
			endsParent: true,
			variants: [
				DBRACKET_STRING,
				MVV_STRING,
				TQUOTE_STRING,
				DQUOTE_STRING,
				SQUOTE_STRING,
				TTICK_STRING,
				TICK_STRING,
				{
					// unquoted string literal
					scope: 'string',
					begin: /[^,"'\s)]+/,
					relevance: 0,
				},
			],
		};

		const DECLARE_PARAMETERS = {
			scope: 'params',
			begin: /\(/,
			end: /\)/,
			relevance: 1,
			contains: [
				{
					begin: IDENT_RE,
					contains: [
						{
							begin: /\s*:\s*/,
							endsParent: true,
							contains: [
								PARAM_DEFAULT,
							],
						},
					],
				},
			],
		};

		const TQUOTE_STRING_HIGHLIGHTED = {
			scope: 'string',
			begin: '"""',
			returnBegin: true,
			contains: [
				{
					begin: '"""',
					end: '"""',
					excludeBegin: true,
					excludeEnd: true,
					subLanguage: [
						'tiddlywiki',
					], // plaintext if zero-relevance
				},
			],
		};

		const DQUOTE_STRING_HIGHLIGHTED = {
			scope: 'string',
			begin: '"',
			returnBegin: true,
			contains: [
				{
					begin: '"',
					end: '"',
					excludeBegin: true,
					excludeEnd: true,
					subLanguage: [
						'tiddlywiki-filter',
					], // plaintext if zero-relevance
				},
			],
		};

		const SQUOTE_STRING_HIGHLIGHTED = {
			scope: 'string',
			begin: "'",
			returnBegin: true,
			contains: [
				{
					begin: "'",
					end: "'",
					excludeBegin: true,
					excludeEnd: true,
					subLanguage: [
						'tiddlywiki-filter',
					], // plaintext if zero-relevance
				},
			],
		};

		/**
		 * @param {Mode[]} modes
		 * @param {string} label
		 * @param {Mode} replacement
		 */
		function swapMode(modes, label, replacement) {
			const indx = modes.findIndex((m) => m.label === label);
			if (indx === -1) {
				throw new Error('can not find mode to replace');
			}

			modes.splice(indx, 1, replacement);
		}

		const STATIC_VALUES = staticValues('>>');

		swapMode(STATIC_VALUES, 'tquote', TQUOTE_STRING_HIGHLIGHTED);

		const STATIC_NAMED_ARG = staticNamedArg(STATIC_VALUES);

		// ==========================================================================
		// TRANSCLUSION
		// ==========================================================================

		const TRANSCLUSION_PARAMETER = {
			begin: /(?=\|)/,
			end: /\}\}/,
			endScope: 'punctuation',
			endsParent: true,
			contains: [
				{
					begin: [
						/\|/,
						/[^|{}]*/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'string',
					},
				},
			],
		};

		/** @type {Mode} */
		const TRANSCLUSION = {
			begin: /\{\{(?=[\s\S]+?\}\})/,
			beginScope: 'punctuation',
			end: /\}\}/,
			endScope: 'punctuation',
			relevance: 5,
			contains: [
				{
					begin: /!!|##/,
					scope: 'punctuation',
				},
				{
					begin: [
						/\|\|/,
						/[^|{}]+/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'title.tiddler',
					},
					// ensure future '||' are parsed as params (with one empty parameter)
					starts: TRANSCLUSION_PARAMETER,
				},
				TRANSCLUSION_PARAMETER,
			],
		};

		// ==========================================================================
		// Filtered Transclusion
		// ==========================================================================

		const FILTERED_TRANSCLUSION = {
			begin: /\{\{\{(?=[\s\S]+?\}\}\})/,
			beginScope: 'punctuation',
			starts: {
				end: [
					/\}\}\}|\|\|(?=[^|{}]+\}\}\})/,
					/(?:[^|{}]+(?=\}\}\}))?/,
					/(?:\}\}\})?/,
				],
				endScope: {
					1: 'punctuation',
					2: 'title.tiddler',
					3: 'punctuation',
				},
				subLanguage: 'tiddlywiki-filter',
			},
			relevance: 5,
		};

		// ==========================================================================
		// Multi-Valued Variable/Filter Display
		// ==========================================================================

		const MULTIVAL_FILTER_DISPLAY = {
			begin: /\(\(\((?=[\s\S]+?\)\)\))/,
			beginScope: 'punctuation',
			starts: {
				end: [
					/\)\)\)|\|\|(?=.*?\)\)\))/,
					/(?:.*?(?=\)\)\)))?/,
					/(?:\)\)\))?/,
				],
				endScope: {
					1: 'punctuation',
					2: 'string.separator',
					3: 'punctuation',
				},
				subLanguage: 'tiddlywiki-filter',
			},
			relevance: 5,
		};

		const MULTIVAL_VARIABLE_DISPLAY = {
			begin: /\(\((?=[\s\S]+?\)\))/,
			beginScope: 'punctuation',
			end: /\)\)/,
			endScope: 'punctuation',
			relevance: 5,
			contains: [
				{
					begin: [
						/[^\s()|]+?/,
						/(\s+[^()|]*?)?/, // invalid content
						/\|\|/,
						/.*?(?=\)\))/,
					],
					beginScope: {
						1: 'variable',
						2: 'meta.error',
						3: 'punctuation',
						4: 'string.separator',
					},
				},
			],
		};

		// ==========================================================================
		// Conditional
		// ==========================================================================

		const CONDITIONAL = {
			beginScope: {
				1: 'punctuation',
				2: 'keyword',
			},
			relevance: 5,
			variants: [
				{
					begin: [
						/<%\s*/,
						/if|elseif/,
						/\s+/,
					],
					starts: {
						end: '%>',
						endScope: 'punctuation',
						subLanguage: 'tiddlywiki-filter',
					},
				},
				{
					begin: [
						/<%\s*/,
						/else\b|endif\b/,
					],
					end: '%>',
					endScope: 'punctuation',
				},
			],
		};

		// ==========================================================================
		// Calls
		// ==========================================================================

		const VAR_SUBST = {
			scope: 'subst',
			begin: /\$\(/,
			end: /\)\$/,
			relevance: 5,
		};

		const FILTER_SUBST = {
			scope: 'subst',
			begin: /\$\{/,
			returnBegin: true,
			contains: [
				{
					begin: /\$\{/,
					end: /\}\$/,
					excludeBegin: true,
					excludeEnd: true,
					subLanguage: 'tiddlywiki-filter',
				},
			],
			relevance: 5,
		};

		// name of the invocation cannot contain '<' to avoid interfering with nested blockquote
		// parsing (e.g. <<< cannot be interpreted as a call with a call-name starting with '<')
		const INVOCATION_NO_PARAMS = {
			scope: 'subst',
			begin: /<<[^\s<>"'=:]+\s*>>/,
			relevance: 10,
		};

		const INVOCATION = {
			begin: [
				/<</,
				/[^\s<>"'=:]+/,
			],
			beginScope: {
				1: 'punctuation',
				2: 'title.call',
			},
			end: />>/,
			endScope: 'punctuation',
			relevance: 10,
			/** @type {Mode[]} */
			contains: [],
		};

		const TEMPLATE_STRING1 = {
			scope: 'string',
			begin: '```',
			end: '```',
			contains: [
				VAR_SUBST,
				FILTER_SUBST,
			],
			relevance: 2,
		};

		const TEMPLATE_STRING2 = {
			scope: 'string',
			begin: '`',
			end: '`',
			contains: [
				VAR_SUBST,
				FILTER_SUBST,
			],
			relevance: 2,
		};

		const FILTERED_VALUE = {
			begin: /\{\{\{(?=[\s\S]+?\}\}\})/,
			beginScope: 'punctuation',
			endsParent: false,
			starts: {
				end: /\}\}\}/,
				endScope: 'punctuation',
				endsParent: true,
				subLanguage: 'tiddlywiki-filter',
			},
			relevance: 2,
		};

		const INDIRECT_VALUE = {
			begin: /\{\{(?=[\s\S]+?\}\})/,
			beginScope: 'punctuation',
			end: /\}\}/,
			endScope: 'punctuation',
			contains: [
				{
					scope: 'punctuation',
					match: /!!|##/,
					relevance: 0,
				},
			],
			relevance: 2,
		};

		const MVVREF_VALUE = {
			begin: [
				/\(\(/,
				/[^\s>"'=:)]+/,
				/(\s+[^()|]*?)?/, // invalid content
				/\)\)/,
			],
			beginScope: {
				1: 'punctuation',
				2: 'variable',
				4: 'punctuation',
			},
			relevance: 2,
		};

		/** @type {Mode[]} */
		const DYNAMIC_VALUES = [
			TEMPLATE_STRING1,
			TEMPLATE_STRING2,
			FILTERED_VALUE,
			INDIRECT_VALUE,
			MVVREF_VALUE,
			INVOCATION_NO_PARAMS,
			hljs.inherit(INVOCATION, {
				beginScope: {
					1: 'punctuation.param',
					2: 'title.call',
				},
				endScope: 'punctuation.param',
			}),
		];

		/** @type {Mode[]} */
		INVOCATION.contains.push(
			STATIC_NAMED_ARG,
			{
				begin: [
					/\b/,
					IDENT_RE,
					/\s*=\s*/,
				],
				beginScope: {
					2: 'attr',
				},
				contains: [
					{
						endsParent: true,
						variants: [
							...DYNAMIC_VALUES,
							...STATIC_VALUES,
						],
					},
				],
				relevance: 0,
			},
			{
				relevance: 0,
				variants: STATIC_VALUES,
			},
		);

		// ==========================================================================
		// HTML / Widget
		// ==========================================================================

		const HTML_COMMENT = {
			scope: 'comment',
			begin: /<!--/,
			end: /-->/,
			relevance: 10, // matching xml relevance
		};

		/** @type {Mode[]} */
		const WIKITEXT_MODES = [];

		const ATTR_VALUE = {
			endsParent: true,
			variants: [
				TQUOTE_STRING_HIGHLIGHTED,
				DQUOTE_STRING_HIGHLIGHTED,
				SQUOTE_STRING_HIGHLIGHTED,
				DBRACKET_STRING,

				...DYNAMIC_VALUES,

				{
					// unquoted string literal
					scope: 'string',
					begin: UNQUOTED_ATTR_RE,
				},
			],
		};

		const TAG_INTERNALS = {
			end: hljs.MATCH_NOTHING_RE,
			endsWithParent: true,
			relevance: 0,
			contains: [
				{
					begin: [
						/\s+/,
						ATTR_NAME_RE,
					],
					beginScope: {
						2: 'attr',
					},
					relevance: 0,
				},
				{
					begin: /=\s*/,
					relevance: 0,
					contains: [
						ATTR_VALUE,
					],
				},
			],
		};

		// since tiddlywiki tags are case sensitive, at least match either all-uppercase or all-lowercase
		// HTML tag names; ignore mixed cases
		const HTML_STYLE_TAG = {
			scope: 'tag',
			begin: /<(?:style|STYLE)(?=\s|>)/,
			end: />/,
			keywords: {
				name: 'style STYLE',
			},
			contains: [
				TAG_INTERNALS,
			],
			starts: {
				end: /<\/(?:style|STYLE)\s*>/,
				returnEnd: true,
				subLanguage: 'css',
			},
		};

		const HTML_SCRIPT_TAG = {
			scope: 'tag',
			begin: /<(?:script|SCRIPT)(?=\s|>)/,
			end: />/,
			keywords: {
				name: 'script',
			},
			contains: [
				TAG_INTERNALS,
			],
			starts: {
				end: /<\/(?:script|SCRIPT)\s*>/,
				returnEnd: true,
				subLanguage: 'javascript',
			},
		};

		// give higher relevance if name starts with '$'
		const HTML_TAG_NAME = {
			scope: 'name',
			variants: [
				{
					begin: regex.concat('\\$', TAG_NAME_RE),
					relevance: 10,
				},
				{
					begin: TAG_NAME_RE,
					relevance: 1,
				},
			],
		};

		const HTML_OPEN_TAG = {
			scope: 'tag',
			begin: regex.concat(
				/</,
				regex.lookahead(regex.concat(TAG_NAME_RE, regex.either(/\/>/, />/, /\s/))),
			),
			end: /\/?>/,
			relevance: 0,
			contains: [
				hljs.inherit(HTML_TAG_NAME, {
					starts: TAG_INTERNALS,
				}),
			],
		};

		const HTML_CLOSE_TAG = {
			scope: 'tag',
			begin: regex.concat(/<\//, regex.lookahead(regex.concat(TAG_NAME_RE, /\s*>/))),
			relevance: 0,
			contains: [
				HTML_TAG_NAME,
				{
					begin: /\s*>/,
					relevance: 0,
					endsParent: true,
				},
			],
		};

		// ==========================================================================
		// Text Markup
		// ==========================================================================

		/** @type {ModeCallback} */
		function isInline(m, resp) {
			if (/\r?\n\r?\n/.test(m[1])) {
				resp.ignoreMatch();
			}
		}

		const BOLD = {
			scope: 'strong',
			begin: /''(?=([\s\S]*?)'')/,
			end: "'{2}",
			'on:begin': isInline,
			/** @type {Mode[]} */
			contains: [], // defined later
			relevance: 5,
		};

		const ITALIC = {
			scope: 'emphasis',
			begin: /\/{2}(?=([\s\S]*?)\/{2})/,
			end: /\/{2}/,
			'on:begin': isInline,
			/** @type {Mode[]} */
			contains: [], // defined later
			relevance: 5,
		};

		const SUPERSCRIPT = {
			scope: 'superscript',
			begin: /\^{2}(?=([\s\S]*?)\^{2})/,
			end: /\^{2}/,
			'on:begin': isInline,
			/** @type {Mode[]} */
			contains: [], // defined later
			relevance: 5,
		};

		const SUBSCRIPT = {
			scope: 'subscript',
			begin: /,{2}(?=([\s\S]*?),{2})/,
			end: /,{2}/,
			'on:begin': isInline,
			/** @type {Mode[]} */
			contains: [], // defined later
			relevance: 5,
		};

		const UNDERLINE = {
			scope: 'underline',
			begin: /_{2}(?=([\s\S]*?)_{2})/,
			end: /_{2}/,
			'on:begin': isInline,
			/** @type {Mode[]} */
			contains: [], // defined later
			relevance: 5,
		};

		const STRIKETHROUGH = {
			scope: 'strikethrough',
			begin: /~{2}(?=([\s\S]*?)~{2})/,
			end: /~{2}/,
			'on:begin': isInline,
			/** @type {Mode[]} */
			contains: [], // defined later
			relevance: 5,
		};

		const DASH = {
			scope: 'literal',
			match: /-{2,3}(?!-)/,
		};

		const ENTITY = {
			scope: 'literal',
			match: /&([a-zA-Z0-9]+|#[0-9]{1,7}|#[Xx][0-9a-fA-F]{1,6});/,
		};

		const IMAGE = {
			begin: [
				/\[/,
				/img\b/,
				/(?=.*?\[[^\]]+\]\])/,
			],
			beginScope: {
				1: 'punctuation',
				2: 'keyword',
			},
			end: /\]/,
			endScope: 'punctuation',
			relevance: 5,
			/** @type {Mode[]} */
			contains: [
				{
					begin: [
						/\s*\[/,
						/[^|\]]+/,
						/\|/,
						/[^\]]+/, // spaces will be part of the link
						/\]/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'string',
						3: 'punctuation',
						4: 'link',
						5: 'punctuation',
					},
					keywords: 'ext',
					relevance: 0,
				},
				{
					begin: [
						/\s*\[/,
						/[^\]]+/, // spaces will be part of the link
						/\s*\]/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'link',
						3: 'punctuation',
					},
					relevance: 0,
				},
				{
					begin: [
						/\s+/,
						ATTR_NAME_RE,
					],
					beginScope: {
						2: 'attr',
					},
					contains: [
						{
							begin: /=\s*/,
							relevance: 0,
							contains: [
								ATTR_VALUE,
							],
						},
					],
				},
			],
		};

		const LINK = {
			/** @type {Mode[]} */
			variants: [
				{
					begin: [
						/~?/,
						/(?:file|http|https|mailto|tel|ftp|irc|news|data):[^\s<>{}[\]`|"\\^]+(?:\/|\b)/,
					],
					beginScope: {
						1: 'operator',
						2: 'link',
					},
					relevance: 1,
				},
				{
					begin: [
						/~?/,
						/\$:\/[A-Za-z0-9\u00c0-\u00d6\u00d8-\u00de\u00df-\u00f6\u00f8-\u00ff\u0150\u0170\u0151\u0171/._-]+/,
					],
					beginScope: {
						1: 'operator',
						2: 'link',
					},
					relevance: 1,
				},
				{
					begin: [
						/\[/,
						/ext/,
						/\[/,
						/([^|\]]+(?=\|))?/,
						/\|?/,
						/[^\]]+/, // spaces will be part of the link
						/\]\]/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'keyword',
						3: 'punctuation',
						4: 'string',
						5: 'punctuation',
						6: 'link',
						7: 'punctuation',
					},
					relevance: 10,
				},
				{
					begin: [
						/\[\[/,
						/[^|\]]+/,
						/\|/,
						/[^\]]+/, // spaces will be part of the link
						/\]\]/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'string',
						3: 'punctuation',
						4: 'link',
						5: 'punctuation',
					},
					relevance: 10,
				},
				{
					begin: [
						/\[\[/,
						/[^\]]+/, // spaces will be part of the link
						/\]\]/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'link',
						3: 'punctuation',
					},
					relevance: 2, // ambiguous, could be a filter expr
				},
			],
		};

		const CODE_INLINE = {
			scope: 'code',
			variants: [
				{
					begin: '``',
					end: '``',
				},
				{
					begin: '`',
					end: '`',
				},
			],
		};

		// modes that can be contained inside other inline modes, more added later
		/** @type {Mode[]} */
		const CONTAINABLE = [
			HTML_COMMENT,
			HTML_OPEN_TAG,
			HTML_CLOSE_TAG,
			LINK,
			FILTERED_TRANSCLUSION,
			TRANSCLUSION,
			INVOCATION_NO_PARAMS,
			INVOCATION,
			CODE_INLINE,
		];

		const CSS_ATTRIBUTE_NAME_RE = '[^\\.\\s:;]+';
		const CSS_ATTRIBUTE_DECL_RE = `${CSS_ATTRIBUTE_NAME_RE}:[^\\r\\n;]+;`;
		const CSS_CLASS_SELECTOR_RE = '\\.[^.\\s]+';

		// https://spec.commonmark.org/0.31.2/#thematic-breaks
		// three or more `-`, `*` or `_`, all the same character, optionally
		// separated and followed by spaces or tabs, and nothing else on the line
		const HORIZONTAL_RULE = {
			scope: 'section',
			match: /^[ \t]*-{3,}\s*$/,
			relevance: 5,
		};

		const LIST = {
			begin: [
				'^\\s*[*#;:>]+',
				regex.anyNumberOfTimes(CSS_CLASS_SELECTOR_RE),
			],
			beginScope: {
				1: 'bullet',
				2: 'selector-class',
			},
			relevance: 5,
		};

		const HEADING = {
			scope: 'section',
			begin: [
				'^!{1,6}',
				regex.anyNumberOfTimes(CSS_CLASS_SELECTOR_RE),
			],
			beginScope: {
				2: 'selector-class',
			},
			end: '$',
			contains: CONTAINABLE,
			relevance: 5,
		};

		const CSS_ATTRIBUTE = {
			begin: [
				CSS_ATTRIBUTE_NAME_RE,
				/:/,
				/[^\r\n;]+/,
				/;/,
			],
			beginScope: {
				1: 'attribute',
				2: 'punctuation',
				4: 'punctuation',
			},
		};

		const CSS_CLASS_SELECTOR = {
			scope: 'selector-class',
			match: /\.[^.\s]+/,
		};

		const STYLING_INLINE = {
			begin: /@@(?=([\s\S]*?)@@)/,
			beginScope: 'punctuation',
			'on:begin': (match, response) => {
				isInline(match, response);
				if (response.isMatchIgnored) {
					return;
				}

				const re = RegExp(regex.either(CSS_ATTRIBUTE_DECL_RE, CSS_CLASS_SELECTOR_RE), 'g');
				re.lastIndex = match.index + 2;
				const m = RegExp(re).exec(match.input);
				if (!m || m.index !== match.index + 2) {
					match.rule.scope = 'highlight';
				} else {
					match.rule.scope = 'inline-style';
				}
			},
			end: /@@/,
			endScope: 'punctuation',
			contains: [
				// optional styling + classes declarations
				{
					begin: regex.concat(regex.anyNumberOfTimes(CSS_ATTRIBUTE_DECL_RE), CSS_CLASS_SELECTOR_RE),
					returnBegin: true,
					end: /\s+|$/,
					contains: [
						CSS_ATTRIBUTE,
						CSS_CLASS_SELECTOR,
					],
				},
				// styling only declarations
				{
					begin: CSS_ATTRIBUTE_DECL_RE,
					returnBegin: true,
					contains: [
						CSS_ATTRIBUTE,
					],
				},
				// contents added later
			],
			relevance: 5,
		};

		// limitation: end marker may not get matched
		const STYLING_BLOCK = {
			variants: [
				{
					begin: [
						/^@@/,
						/(?=((?:[^.\r\n\s:]+:[^\r\n;]+;)+)?(?:\.([^\r\n\s]+))[ \t]*$)/,
					],
					beginScope: {
						1: 'punctuation',
					},
					contains: [
						CSS_ATTRIBUTE,
						CSS_CLASS_SELECTOR,
					],
				},
				{
					begin: /^@@[ \t]*$/,
					beginScope: 'punctuation',
				},
			],
			relevance: 5,
		};

		// language name should be contained in match[2]
		/** @type {ModeCallback} */
		function subLangCallback(match, _response) {
			/** @ts-expect-error */
			const rule = match.rule;

			if (!rule.starts) {
				return;
			}

			let spec = match[2].toLowerCase(); // language specified by the user

			if (!spec) {
				return;
			}

			if (spec[0] === '.') {
				spec = spec.substring(1);
			} else {
				// parse through MIME type, only interested in the last part
				const re = /\w+\/(?:(?:\w+\+)+|x-|vnd.)?([\w-]+)/;
				const m = re.exec(spec);
				if (m) {
					spec = m[1];
				}
			}
			spec = LANGUAGE_MAP.get(spec) || 'plaintext';
			rule.starts.subLanguage = spec;
		}

		const TYPED_BLOCK = {
			begin: [
				'^[ \\t]*\\$\\$\\$',
				'[^\\s>]+',
			],
			beginScope: {
				1: 'punctuation',
				2: 'attr',
			},
			'on:begin': subLangCallback,
			end: /$/,
			contains: [
				{
					begin: [
						/[ \t]*>[ \t]*/,
						/\S+/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'attr',
					},
				},
			],
			starts: {
				end: '^\\$\\$\\$[ \\t]*$',
				endScope: 'punctuation',
				subLanguage: 'plaintext',
			},
			relevance: 5,
		};

		const CODE_BLOCK = {
			scope: 'code',
			begin: [
				'^[ \\t]*(`{3,})',
				'\\S*',
				'[ \t]*$',
			],
			beginScope: {
				1: 'punctuation',
				2: 'attr',
			},
			/** @type {ModeCallback} */
			'on:begin': (m, resp) => {
				resp.data.ticks = m[2].length;
			},
			end: '^(`{3,})[ \\t]*$',
			endScope: 'punctuation',
			/** @type {ModeCallback} */
			'on:end': (m, resp) => {
				if (m[1].length < resp.data.ticks) resp.ignoreMatch();
			},
			relevance: 5,
		};

		const BLOCKQUOTE = {
			scope: 'quote',
			begin: [
				/^[ \t]*(<{3,})/,
				/(\.\S+)?/,
				/(.*)?$/,
			],
			beginScope: {
				3: 'title',
			},
			end: [
				/^[ \t]*(<{3,})/,
				/(.*)$/,
			],
			endScope: {
				2: 'meta',
			},
			/** @type {Mode[]} */
			contains: [],
			/** @type {ModeCallback} */
			'on:begin': (m, resp) => {
				resp.data._beginMatch = m[2];
			},
			/** @type {ModeCallback} */
			'on:end': (m, resp) => {
				if (resp.data._beginMatch !== m[2]) resp.ignoreMatch();
			},
			relevance: 5,
		};

		const HARDBREAK = {
			scope: 'quote',
			begin: /^\s*"""[ \t]*$/,
			end: /^\s*"""[ \t]*$/,
			/** @type {Mode[]} */
			contains: [],
			relevance: 5,
		};

		// ==========================================================================
		// containable additions
		// ==========================================================================

		const INLINE_MODES = [
			BOLD,
			ITALIC,
			UNDERLINE,
			SUPERSCRIPT,
			SUBSCRIPT,
			STRIKETHROUGH,
			STYLING_INLINE,
		];

		INLINE_MODES.forEach((el, id, array) => {
			const other = [];

			for (let i = 0; i < array.length; i++) {
				if (i !== id) {
					other.push(array[i]);
				}
			}

			// each inline mode 'el' should contain all other inline modes
			if (el !== STYLING_INLINE) {
				el.contains = el.contains.concat(CONTAINABLE, other);
			} else {
				const /** @type {Mode} */ mode = {
						endsWithParent: true,
						endScope: 'punctuation',
						contains: [
							...CONTAINABLE,
							...other,
						],
					};
				/** @type {Mode[]} */ (el.contains).push(mode);
			}
		});

		CONTAINABLE.push(...INLINE_MODES);

		// ==========================================================================
		// TABLE
		// ==========================================================================

		const TABLE = {
			begin: /^\s*\|[^\r\n]*\|[kchf]?[ \t]*$/,
			returnBegin: true,
			end: hljs.MATCH_NOTHING_RE,
			relevance: 0,
			contains: [
				{
					begin: [
						/\|/,
						/[kchf]?/,
						/[ \t]*$/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'operator',
					},
					endsParent: true,
					relevance: 5,
				},
				{
					begin: [
						/\|/,
						/[><~](?=\|)/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'operator',
					},
				},
				{
					begin: [
						/\|/,
						/[ ]*[!,^]?/,
					],
					beginScope: {
						1: 'punctuation',
						2: 'operator',
					},
					end: /\|/,
					returnEnd: true,
					contains: CONTAINABLE,
				},
			],
		};

		// ==========================================================================
		// Pragmas
		// ==========================================================================

		const PRAGMA_RULES = {
			begin: /^\s*\\rules(?=[ \t]+)/,
			keywords: {
				$pattern: '\\\\?\\w+',
				keyword: '\\rules|10 only except',
			},
			end: /$/,
			relevance: 0,
		};
		const PRAGMA_WHITESPACE = {
			begin: /^\s*\\whitespace(?=[ \t]+)/,
			keywords: {
				$pattern: '\\\\?\\w+',
				keyword: '\\whitespace|10 trim notrim',
			},
			end: /$/,
			relevance: 0,
		};
		const PRAGMA_PARSEMODE = {
			begin: /^\s*\\parsemode(?=[ \t]+)/,
			keywords: {
				$pattern: '\\\\?\\w+',
				keyword: '\\parsemode|10 block inline',
			},
			end: /$/,
			relevance: 0,
		};

		const PRAGMA_IMPORT = {
			begin: /^\s*\\import(?=[ \t]+)/,
			keywords: {
				$pattern: '\\\\?\\w+',
				keyword: '\\import|10',
			},
			starts: {
				end: /$/,
				subLanguage: 'tiddlywiki-filter',
			},
			relevance: 0,
		};

		const PRAGMA_PARAMETERS = {
			begin: /^\s*\\parameters\s*(?=\()/,
			keywords: {
				$pattern: '\\\\?\\w+',
				keyword: '\\parameters|10',
			},
			relevance: 0,
			contains: [
				DECLARE_PARAMETERS,
			],
		};

		const CALLABLE_BLOCK_MODE = {
			begin: /[ \t]*\r?\n/,
			end: [
				/^[ \t]*\\end\b/,
				/[ \t]*/,
				`(\\b${MACRO_IDENT_RE})?`,
				/\s*$/,
			],
			endScope: {
				1: 'keyword',
				3: 'title.function',
			},
			endsParent: true,
			relevance: 10, // '\end' keyword
		};

		const CALLABLE_LINE_MODE = {
			begin: /.+$/,
			returnBegin: true,
			end: /\r?\n|$/,
			endsParent: true,
		};

		/** @type {Mode[]} */
		const LINE_MODES = [
			HEADING,
			LIST,
			HORIZONTAL_RULE,
			STYLING_INLINE,
			FILTERED_TRANSCLUSION,
			TRANSCLUSION,
			MULTIVAL_FILTER_DISPLAY,
			MULTIVAL_VARIABLE_DISPLAY,
			INVOCATION_NO_PARAMS,
			INVOCATION,
			CONDITIONAL,
			LINK,
			IMAGE,
			HTML_COMMENT,
			HTML_OPEN_TAG,
			HTML_CLOSE_TAG,
			CODE_INLINE,
			BOLD,
			ITALIC,
			UNDERLINE,
			SUPERSCRIPT,
			SUBSCRIPT,
			STRIKETHROUGH,
			ENTITY,
			DASH,
		];

		const PRAGMA_DEFINE = callableDefinition('define');
		const PRAGMA_PROCEDURE = callableDefinition('procedure');
		const PRAGMA_WIDGET = callableDefinition('widget');
		const PRAGMA_FUNCTION = callableDefinition('function');

		WIKITEXT_MODES.push(
			PRAGMA_DEFINE,
			PRAGMA_PROCEDURE,
			PRAGMA_WIDGET,
			PRAGMA_FUNCTION,
			PRAGMA_RULES,
			PRAGMA_IMPORT,
			PRAGMA_WHITESPACE,
			PRAGMA_PARSEMODE,
			PRAGMA_PARAMETERS,
			STYLING_BLOCK,
			BLOCKQUOTE,
			HARDBREAK,
			CODE_BLOCK,
			TYPED_BLOCK,
			HTML_STYLE_TAG,
			HTML_SCRIPT_TAG,
			TABLE,
			...LINE_MODES,
		);

		BLOCKQUOTE.contains = WIKITEXT_MODES.filter((mode) => mode !== BLOCKQUOTE);
		HARDBREAK.contains = WIKITEXT_MODES.filter((mode) => mode !== HARDBREAK);

		/**
		 * @param {string} type
		 * @returns {{ mode: Mode, blockBody: Mode, lineBody: Mode }}
		 */
		function newCallableMode(type) {
			const result = Object.create(null);

			result.blockBody = hljs.inherit(CALLABLE_BLOCK_MODE);
			result.lineBody = hljs.inherit(CALLABLE_LINE_MODE);

			result.mode = {
				begin: [
					/^[ \t]*/,
					`\\\\${type}`,
					/[ \t]+/,
					MACRO_IDENT_RE,
					/[ \t]*(?=\()/,
				],
				beginScope: {
					2: 'keyword',
					4: 'title.function',
				},
				relevance: 10,
				contains: [
					hljs.inherit(DECLARE_PARAMETERS, {
						starts: {
							contains: [
								result.blockBody,
								result.lineBody,
							],
							relevance: 0,
						},
					}),
				],
			};
			return result;
		}

		/**
		 *
		 * @param {string} type
		 * @returns Mode
		 */
		function callableDefinition(type) {
			const { mode, blockBody, lineBody } = newCallableMode(type);

			// if (type != 'function') {
			// 	blockBody.contains = blockBody.contains.concat(mode);
			// }
			switch (type) {
				case 'procedure':
				case 'widget':
					blockBody.contains = WIKITEXT_MODES;
					lineBody.contains = LINE_MODES;
					break;
				case 'define': {
					blockBody.contains = /** @type {Mode[]} */ ([]);
					lineBody.contains = /** @type {Mode[]} */ ([]);
					blockBody.contains.push(mode, MACRO_SUBST);
					lineBody.contains.push(MACRO_SUBST);
					const PUNCTUATIONS = {
						scope: 'punctuation',
						match: /\$:|<\/?|[{}[\]!#<>():+@~/|'"`^,]+/,
					};
					blockBody.contains.push(PUNCTUATIONS);
					lineBody.contains.push(PUNCTUATIONS);
					break;
				}
				case 'function':
					blockBody.starts = hljs.inherit(blockBody, {
						subLanguage: 'tiddlywiki-filter',
					});
					delete (/** @type {Mode} */ (blockBody.starts).begin);

					for (const key in blockBody) {
						if (
							![
								'begin',
								'starts',
								'relevance',
							].includes(key)
						) {
							delete blockBody[key];
						}
					}

					lineBody.subLanguage = 'tiddlywiki-filter';
					delete lineBody.returnBegin;
					break;
			}

			return mode;
		}

		// ==========================================================================
		//  Language Declaration
		// ==========================================================================

		return {
			name: 'TiddlyWiki',
			aliases: [
				'tw',
				'tid',
			],
			contains: WIKITEXT_MODES,
		};
	}

	/*
	Language: TiddlyWiki Filter
	Author: cdruan <80615570+cdruan@users.noreply.github.com>
	Category: markup
	*/


	/** @type {LanguageFn} */
	function tiddlywikiFilter (hljs) {
		const regex = hljs.regex;

		const STATIC_VALUES = staticValues('>');

		const STATIC_NAMED_ARG = staticNamedArg(STATIC_VALUES);

		const FILTER_RUN_PREFIXES = [
			':all',
			':and',
			':cascade',
			':else',
			':except',
			':filter',
			':intersection',
			':map',
			':or',
			':reduce',
			':sort',
			':let',
			':then',
		];

		// ==========================================================================
		// Filter Expression
		// ==========================================================================

		const FILTER_SHORT_PREFIX_RE = '\\+|-|~|=>?';
		const FILTER_RUN_PREFIX_RE = '((?:\\+|-|~|(?:=>?)|:(\\w+)(?::([\\w:,]*))?)?)';
		const FILTER_RUN_RE = '(?:(\\[)|(?:"([^"]*)")|(?:\'([^\']*)\')|([^\\s\\[\\]]+))';
		const FILTER_BLOCK_BEGIN_RE = FILTER_RUN_PREFIX_RE + FILTER_RUN_RE;

		const FILTER_OPERATOR = {
			begin: [
				'!?',
				IDENT_RE,
				'(?=\\[|\\{|<|\\(|:)',
			],
			beginScope: {
				1: 'operator',
				2: 'title.filter-op',
			},
			relevance: 5,
		};

		const FILTER_OP_SUFFIXES = {
			scope: 'property.filter-op-suffix',
			begin: regex.concat('(?:(?::|,)', IDENT_RE, ')+'),
		};

		const FILTER_OP_PARAMS = {
			scope: 'params',
			begin: /\[|\{|<|\(/,
			returnBegin: true,
			relevance: 2,
			contains: [
				{
					scope: 'string',
					begin: /\[/,
					end: /\]/,
					relevance: 0,
				},
				{
					scope: 'string.indirect',
					begin: /\{/,
					end: /\}/,
					contains: [
						{
							scope: 'punctuation',
							match: /!!|##/,
						},
					],
				},
				{
					// treat invocations w/o params as variable substitution
					scope: 'subst',
					begin: /<[^\s"'>]+\s*>/,
				},
				{
					scope: 'variable',
					begin: [
						/</,
						/([^\s"'>]+)/,
					],
					beginScope: {
						2: 'title.call',
					},
					contains: [
						STATIC_NAMED_ARG,
						...STATIC_VALUES,
					],
					end: />/,
				},
				{
					scope: 'variable',
					begin: /\(/,
					end: /\)/,
				},
			],
		};

		const FILTER_RUN = {
			endsParent: true,
			relevance: 0,
			contains: [
				{
					// the outer-most [ ... ]
					begin: /\[/,
					beginScope: 'punctuation.filter-run',
					end: /\]/,
					endScope: 'punctuation.filter-run',
					endsParent: true,
					contains: [
						FILTER_OPERATOR,
						FILTER_OP_SUFFIXES,
						FILTER_OP_PARAMS,
						{
							// no spaces allowed, create a visual mark
							scope: 'meta.error',
							begin: /\s+/,
						},
					],
					relevance: 0,
				},
				{
					scope: 'string',
					begin: /"/,
					end: /"/,
					endsParent: true,
					relevance: 0,
				},
				{
					scope: 'string',
					begin: /'/,
					end: /'/,
					endsParent: true,
					relevance: 0,
				},
				{
					// unquoted string literal
					scope: 'string',
					begin: /[^\s[\]]+/,
					endsParent: true,
					relevance: 0,
				},
			],
		};

		// consists of a filter-run and its prefix
		const FILTER_BLOCK = {
			begin: FILTER_BLOCK_BEGIN_RE,
			returnBegin: true,
			endsWithParent: true,
			relevance: 0,
			contains: [
				{
					// shortcut prefix
					begin: FILTER_SHORT_PREFIX_RE,
					beginScope: 'operator',
					starts: FILTER_RUN,
				},
				{
					// named prefix
					begin: regex.concat(/:/, IDENT_RE),
					keywords: {
						$pattern: /:\w+/,
						'built_in.filter': FILTER_RUN_PREFIXES,
					},
					contains: [
						{
							// filter run suffixes
							scope: 'property.filter-suffix',
							begin: regex.concat('(?:(?::|,)', IDENT_RE, ')+'),
						},
					],
				},
				FILTER_RUN,
			],
		};

		// ==========================================================================
		//  Language Declaration
		// ==========================================================================

		return {
			name: 'TiddlyWiki Filter',
			aliases: [
				'tw-filter',
			],
			contains: [
				FILTER_BLOCK,
			],
		};
	}

	exports.filter = tiddlywikiFilter;
	exports.wikitext = tiddlywiki;

	return exports;

})({});
hljs.registerLanguage("tiddlywiki", hljsGrammar.wikitext);
hljs.registerLanguage("tiddlywiki-filter", hljsGrammar.filter);})();
