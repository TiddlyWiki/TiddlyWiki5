/** Package entry point. Resolve the published declarations without project aliases. */
import type { TiddlyWiki } from './runtime';
import type * as WikiMethods from './core/modules/wiki';

declare global {
  var $tw: TiddlyWiki<typeof WikiMethods>;
}
