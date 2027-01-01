/** Shared shape of `$tw` in core source files and installed packages. */
export interface TiddlyWiki<Wiki> {
  /** The active wiki instance exposing all wiki methods. */
  wiki: Wiki;
  /** Whether we are running in a browser environment. */
  browser: boolean | undefined;
  utils: Utilities;
  modules: ModuleRegistry;
  language: Language;
  safeMode: boolean;
  config: Configuration;
  WikiRuleBase: new (...args: any[]) => any;
  [key: string]: any;
}

export interface Utilities {
  [key: string]: (...args: any[]) => any;
}

export interface ModuleRegistry {
  applyMethods(moduleType: string): Record<string, any>;
  createClassesFromModules(moduleType: string, subtype: string, baseClass?: object): Record<string, any>;
  forEachModuleOfType(type: string, callback: (title: string, module: any) => void): void;
  [key: string]: any;
}

export interface Language {
  getRawString(title: string): string;
  [key: string]: any;
}

export interface Configuration {
  htmlVoidElements: string[];
  [key: string]: any;
}
