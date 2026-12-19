/**
 * Type-level tests for the wiki module method signatures.
 *
 * These tests validate that JSDoc annotations on `core/modules/wiki.js`
 * produce useful TypeScript types for `$tw.wiki`.
 *
 * Run:
 *   npm run typecheck
 */

// Load the package's public global declaration without source path aliases.
import '../tw';

// ---------------------------------------------------------------------------
// getTiddlerText return type
// ---------------------------------------------------------------------------

// The consumer must distinguish an empty string, a pending load and a missing tiddler.
type GetTiddlerTextReturn = ReturnType<typeof $tw.wiki.getTiddlerText>;

// Check both directions and reject an accidental `any`.
declare const textResult: GetTiddlerTextReturn;
const _assigned: string | null | undefined = textResult;
const _validResults: GetTiddlerTextReturn[] = ["", null, undefined];
// @ts-expect-error — the return type must exclude numbers
const _invalidResult: GetTiddlerTextReturn = 42;

// ---------------------------------------------------------------------------
// getTiddlerText parameter types
// ---------------------------------------------------------------------------

const wikiLike = $tw.wiki;

// @ts-expect-error — cannot call without arguments; title is required
wikiLike.getTiddlerText();

// @ts-expect-error — title must be a string, not a number
wikiLike.getTiddlerText(42);

// A valid title works with or without a default.
const _result1 = wikiLike.getTiddlerText("MyTiddler");
const _result2 = wikiLike.getTiddlerText("MyTiddler", "default text");

// @ts-expect-error — defaultText must be a string, not a number
const _result3 = wikiLike.getTiddlerText("MyTiddler", 42);

void _result1; void _result2; void _result3;

