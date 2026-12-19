/** Editor and build entry point. The generated declarations may not exist yet. */
import type { TiddlyWiki } from './runtime';
import type * as WikiMethods from '../core/modules/wiki';

declare global {
  var $tw: TiddlyWiki<typeof WikiMethods>;
}
