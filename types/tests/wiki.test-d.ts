// Load the package's public global declaration without source path aliases.
import '../tw';

// The consumer must distinguish an empty string, a pending load and a missing tiddler.
const textResult = $tw.wiki.getTiddlerText("MyTiddler");
const _assigned: string | null | undefined = textResult;
const _validResults: (typeof textResult)[] = ["", null, undefined];
// @ts-expect-error — also catches a return type widened to any
const _invalidResult: typeof textResult = 42;

$tw.wiki.getTiddlerText("MyTiddler", "default text");
// @ts-expect-error — cannot call without arguments; title is required
$tw.wiki.getTiddlerText();
// @ts-expect-error — title must be a string, not a number
$tw.wiki.getTiddlerText(42);
// @ts-expect-error — defaultText must be a string, not a number
$tw.wiki.getTiddlerText("MyTiddler", 42);

// makeWidget accepts a parse tree or null and returns a typed widget instance.
const rootWidget = $tw.wiki.makeWidget(null);
const childWidget = $tw.wiki.makeWidget({tree: [{type: 'widget'}]}, {parentWidget: rootWidget});
childWidget.render(document.body, null);
const _widgetType: string = childWidget.parseTreeNode.type;
const _refreshed: boolean = rootWidget.refresh({});
// @ts-expect-error — parse tree nodes require a string type
$tw.wiki.makeWidget({tree: [{type: 123}]});
// @ts-expect-error — the widget must not be inferred as any
childWidget.render(123, null);

