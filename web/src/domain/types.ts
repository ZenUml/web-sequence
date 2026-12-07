export type HtmlMode = 'html' | 'markdown' | 'jade';
export type CssMode = 'css' | 'scss' | 'sass' | 'less' | 'stylus' | 'acss';
export type JsMode = 'js' | 'es6' | 'coffeescript' | 'typescript';

export interface Page {
  id: string;
  title: string;
  js: string;
  css: string;
  isDefault?: boolean;
}

export interface Item {
  id: string;
  title: string;
  // Content (item-level; current page mirror-written here — REQ-DM-1)
  js: string;
  css: string;
  html: string;
  htmlMode: HtmlMode;
  cssMode: CssMode;
  jsMode: JsMode;
  cssSettings?: unknown;            // Atomic-CSS config when cssMode === 'acss'
  // css/cssMode/cssSettings are kept exactly as stored: custom CSS was removed but
  // the data stays so the feature could return. Only bundled template CSS is read.
  // Bundled style template look, stored for diagrams created from a style template.
  theme?: 'theme-ws-blue' | 'theme-ws-black-white' | 'theme-ws-star-uml';
  // Pages (REQ-PG-*)
  pages: Page[];
  currentPageId: string;
  // Layout
  sizes?: number[];                 // code sub-pane split
  mainSizes?: number[];             // editor/preview split
  // Ownership / meta
  createdBy?: string;               // owner uid — stamped on every cloud write
  updatedOn?: number;
  folderId?: string | null;         // null clears the folder via setDoc(merge) → Unfiled
  // Sharing (written by backend create_share only)
  isShared?: boolean;
  shareToken?: string;
  sharedAt?: unknown;
  // Runtime-only (from get_shared_item; never persisted by client)
  isReadOnly?: boolean;
  // Legacy (preserve on round-trip; not surfaced/edited — REQ-DM-3)
  externalLibs?: { js: string; css: string };
}

export interface Folder {
  id: string;                       // "folder-<randomId>"
  name: string;
  createdOn: number;
  updatedOn: number;
}

export type PlanType =
  | 'free' | 'basic-monthly' | 'basic-yearly'
  | 'plus-monthly' | 'plus-yearly' | 'enterprise';

export interface Subscription {
  status: string;                   // 'active' | 'trialing' | 'cancelled' | ...
  passthrough: string;              // JSON {userId, planType} OR legacy plain userId
  subscription_id?: string;
  subscription_plan_id?: string;
  cancel_url?: string;
  update_url?: string;
  next_bill_date?: string;
  cancellation_effective_date?: string;
  [k: string]: unknown;             // other Paddle fields preserved verbatim
}

export interface AppUser {
  uid: string;
  displayName?: string | null;
  photoURL?: string | null;
  email?: string | null;
  items?: Record<string, true>;
  subscription?: Subscription | null;
}

export interface Settings {
  preserveLastCode: boolean;
  replaceNewTab: boolean;           // extension
  htmlMode: HtmlMode;
  jsMode: JsMode;
  cssMode: CssMode;
  editorTheme: string;              // default 'ink' (matches editor DEFAULT_THEME)
  keymap: 'sublime' | 'vim';
  fontSize: number;                 // 12–18, default 15
  editorFont: string;              // 'FiraCode' | 'Inconsolata' | 'Monoid' | 'FixedSys' | 'other'
  editorCustomFont: string;
  indentWith: 'spaces' | 'tabs';
  indentSize: number;
  lineWrap: boolean;
  autoCloseTags: boolean;
  autoComplete: boolean;
  autoPreview: boolean;
  autoSave: boolean;
  preserveConsoleLogs: boolean;
  refreshOnResize: boolean;
  lightVersion: boolean;
  appearance: Appearance;           // global light/dark app chrome, default 'light'
}

export type Appearance = 'light' | 'dark';

export const DEFAULT_SETTINGS: Settings = {
  preserveLastCode: true, replaceNewTab: false,
  htmlMode: 'html', jsMode: 'js', cssMode: 'css',
  editorTheme: 'ink', keymap: 'sublime', fontSize: 15,
  editorFont: 'FiraCode', editorCustomFont: '',
  indentWith: 'spaces', indentSize: 2,
  lineWrap: true, autoCloseTags: true, autoComplete: true,
  // autoSave defaults ON: the redesign retires the explicit Save button for a
  // passive Saved/Saving…/Unsaved indicator, so auto-save must be on by default
  // or the indicator would read "Unsaved" forever. Manual save stays on ⌘S.
  // (Anonymous/read-only saves are still guarded inside save().)
  autoPreview: true, autoSave: true, preserveConsoleLogs: true,
  refreshOnResize: false, lightVersion: false,
  appearance: 'light',
};
