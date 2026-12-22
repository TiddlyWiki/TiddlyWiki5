/**
 * Type-level tests for wiki parser AST types.
 */

import type {
  ParseTreeCodeblockNode, ParseTreeHtmlNode, ParseTreeHeadingNode, ParseTreeListNode,
  ParseTreeListItemNode, ParseTreeQuoteBlockNode, ParseTreeAttribute, WikiRuleBase, WikiASTNode
} from '../ast';
import type { init as initCodeblock } from '../core/modules/parsers/wikiparser/rules/codeblock';

type AssertEqual<T, U> = [T] extends [U] ? ([U] extends [T] ? true : never) : never;
declare function assertType<T>(_val: AssertEqual<T, true>): void;

assertType<AssertEqual<ParseTreeCodeblockNode['type'], 'codeblock'>>(true);
assertType<AssertEqual<ParseTreeCodeblockNode['rule'], 'codeblock'>>(true);
assertType<AssertEqual<ParseTreeCodeblockNode['start'], number>>(true);

// @ts-expect-error paragraph is not assignable to codeblock literal type
const _badCodeType: ParseTreeCodeblockNode['type'] = 'paragraph';
// @ts-expect-error html is not assignable to codeblock rule literal
const _badCodeRule: ParseTreeCodeblockNode['rule'] = 'html';
// @ts-expect-error start must be number
const _badCodeStart: ParseTreeCodeblockNode['start'] = '0';

const codeNode: ParseTreeCodeblockNode = {
  type: 'codeblock',
  rule: 'codeblock',
  start: 1,
  end: 2,
  attributes: {
    code: { type: 'string', value: 'x', start: 1, end: 2 },
    language: { type: 'string', value: 'js', start: 1, end: 2 }
  }
};
void codeNode;

// The parser type must survive declaration emit through the rule's import.
type RuleParser = Parameters<typeof initCodeblock>[0];
const parser: RuleParser = { type: 'text/vnd.tiddlywiki', source: 'x', tree: [codeNode] };
// @ts-expect-error — the parser source is text
parser.source = 123;
// @ts-expect-error — a parse tree cannot contain a bare string
parser.tree.push('text');

assertType<AssertEqual<ParseTreeHtmlNode['type'], 'element'>>(true);
assertType<AssertEqual<ParseTreeHtmlNode['rule'], 'html'>>(true);
// @ts-expect-error codeblock is not assignable to element literal
const _badHtmlType: ParseTreeHtmlNode['type'] = 'codeblock';

const htmlNode: ParseTreeHtmlNode = {
  type: 'element',
  rule: 'html',
  tag: 'div',
  start: 1,
  end: 2,
  attributes: {},
  orderedAttributes: [],
  children: [{ type: 'text', text: 'Hello' }]
};
void htmlNode;

// Non-self-closing tags have no isSelfClosing property.
// @ts-expect-error — consumers must handle an absent flag
const _alwaysSelfClosing: boolean = htmlNode.isSelfClosing;

assertType<AssertEqual<ParseTreeHeadingNode['tag'], 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'>>(true);
// @ts-expect-error div is not valid heading tag
const _badHeadingTag: ParseTreeHeadingNode['tag'] = 'div';

assertType<AssertEqual<ParseTreeListNode['tag'], 'ul' | 'ol' | 'dl' | 'blockquote'>>(true);
assertType<AssertEqual<ParseTreeListItemNode['tag'], 'li' | 'dt' | 'dd' | 'div'>>(true);
// @ts-expect-error div is not valid list container
const _badListTag: ParseTreeListNode['tag'] = 'div';
// @ts-expect-error ul is not valid list item tag
const _badListItemTag: ParseTreeListItemNode['tag'] = 'ul';

// Only the root list receives a rule; an unstyled item has no attributes.
const plainListItem: ParseTreeListItemNode = {
  type: 'element', tag: 'li', start: 0, end: 5, children: [{ type: 'text', text: 'One' }]
};
void plainListItem;

assertType<AssertEqual<ParseTreeQuoteBlockNode['tag'], 'blockquote'>>(true);
// @ts-expect-error div is not valid quote tag
const _badQuoteTag: ParseTreeQuoteBlockNode['tag'] = 'div';

function narrow(node: WikiASTNode) {
  if (node.type === 'codeblock') {
    const v: string = node.attributes.code.value;
    void v;
  }
  if (node.type === 'element' && node.rule === 'heading') {
    const h: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' = node.tag;
    void h;
  }
}
void narrow;

const attr: ParseTreeAttribute = { type: 'string', value: 'x' };
void attr;

const dynamicAttributes: ParseTreeAttribute[] = [
  { type: 'filtered', filter: '[all[]]' },
  { type: 'substituted', rawValue: 'text' }
];
void dynamicAttributes;

// @ts-expect-error bad-type is not valid ParseTreeAttribute type
const _badAttrType: ParseTreeAttribute['type'] = 'bad-type';

declare const ruleBase: WikiRuleBase;
const _ruleName: string = ruleBase.name;
void _ruleName;
const _disabledFlags: string[] | undefined = ruleBase.disabledFlags;
// @ts-expect-error — flags are named, not numbered
const _badFlags: WikiRuleBase["flags"] = [1];

void _badCodeType;
void _badCodeRule;
void _badCodeStart;
void _badHtmlType;
void _badHeadingTag;
void _badListTag;
void _badListItemTag;
void _badQuoteTag;
void _badAttrType;
