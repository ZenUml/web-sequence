import type { Item } from './types';

// Curated "Create New" templates. Content PORTED VERBATIM from legacy
// src/templates/template-{basic,black-white,blue,starUMLTheme}.json — copying
// title/mainSizes/htmlMode/cssMode/jsMode/js/css/html. The legacy style sheets are
// kept only to recognise saved diagrams; new diagrams store a theme. The legacy `layoutMode`
// field is intentionally DROPPED (not part of the rewrite's Item model).
//
// NOTE on titles: legacy black-white.json and blue.json BOTH carry the
// item title "Advanced" (distinguished only by id). We keep item.title verbatim
// and use the top-level `title` for the card's display name so the inventory
// reads clearly.
export interface Template {
  id: 'basic' | 'black-white' | 'blue' | 'starUMLTheme';
  title: string;
  // Picker grouping (REQ §04): 'start' = example starters, 'styles' = themed
  // looks. ADDITIVE optional field — does NOT affect template content/ids or the
  // onSelect(item) contract; only drives the CreateNewModal section a card lands
  // in. Defaults to 'styles' when absent.
  group?: 'start' | 'styles';
  item: Partial<Item>;
}

const LEGACY_TEMPLATES: Template[] = [
  {
    id: 'basic',
    title: 'Basic',
    group: 'start',
    item: {
      title: 'Basic',
      mainSizes: [30, 70],
      htmlMode: 'html',
      cssMode: 'css',
      jsMode: 'js',
      js: '// This is a sample\nA.method() {\n  if(condition) {\n    B.method()\n  }\n}',
      html: '',
    },
  },
  {
    id: 'black-white',
    title: 'Black & White',
    group: 'styles',
    item: {
      title: 'Advanced',
      mainSizes: [30, 70],
      htmlMode: 'html',
      cssMode: 'less',
      jsMode: 'js',
      js: 'Client->SGW."Get order by id" {\n  svc.Get(id) {\n    new X()\n    rep."load order" {\n      =="Start Here"==\n      MF."load order from mainframe"\n      =="End Here"==\n      if(order == null) {\n        @return \n        SGW->Client:404\n      } else {\n        return order\n      }\n      \n      while(true) {\n        svc.refresh(data)\n      }\n      processOrder()\n    }\n    return order\n  }\n  return response\n}',
      css: '@fragmentBorderColor: rgba(0, 0, 0, 0.30);\n@nameBackgroundColor: rgba(0, 0, 0, 0.07);\n@messageLineColor: #000;\n@occuranceBorderColor: #000;\n@occuranceBackgroundColor: #F5F5F5;\n@participantLineColor: rgba(0, 0, 0, 0.40);\n@participantBorderColor: #000;\n@participantBackgroundColor: #fff;\n@dividerBackgroundColor: #000;\n@dividerBorderColor: #000;\n\n#diagram {\n  .sequence-diagram {\n    .divider {\n      .name {\n        padding: 2px 6px 2px 6px;\n        border-radius: 0px;\n        margin: 0px;\n        border-color: @dividerBorderColor;\n        box-shadow: 2px 2px 0px @dividerBorderColor;\n      }\n      .left {\n        background: @dividerBackgroundColor;\n      }\n      .right {\n        background: @dividerBackgroundColor;\n      }\n    }\n    .lifeline {\n      .participant {\n        font-weight: 400;\n        border: 2px solid @participantBorderColor;\n        background: @participantBackgroundColor;  \n        box-shadow: 2px 2px 0px @participantBorderColor;\n        label {\n          text-decoration: underline;\n        }\n      }\n      .line {\n        border-left-color: @participantLineColor;\n      }\n    }\n    .message {\n      .name {\n        padding-bottom: 1px;\n      }\n      border-bottom-color: @messageLineColor;\n      svg {\n        polyline {\n          fill: @messageLineColor;\n          stroke: @messageLineColor;\n        }\n      }\n    }\n    .message.self {\n      svg>polyline:not(.head) {\n        fill: none;\n      }\n    }\n    .occurrence {\n      background-color: white;\n      border: 2px solid @occuranceBorderColor;\n      background-color: @occuranceBackgroundColor;\n    }\n    .fragment {\n      margin-top: 8px;\n      margin-bottom: 8px;\n      border-radius: 0px;\n      border: 1px solid @fragmentBorderColor;\n      .fragment.par>.block>.statement-container:not(:first-child), .segment:not(:first-child) {\n        border-top: 1px solid @fragmentBorderColor;\n      }\n      .header {\n        .name {\n          padding: 4px 4px 4px 6px;\n          background: @nameBackgroundColor;\n          label { /* name label */\n            background: transparent;\n            padding: 0px;\n          }\n        }\n      }\n    }\n    .statement-container {\n      margin-bottom: 8px;\n    }\n  }\n}',
      html: '',
    },
  },
  {
    id: 'blue',
    title: 'Blue',
    group: 'styles',
    item: {
      title: 'Advanced',
      mainSizes: [30, 70],
      htmlMode: 'html',
      cssMode: 'less',
      jsMode: 'js',
      js: 'Client->SGW."Get order by id" {\n  svc.Get(id) {\n    new X()\n    rep."load order" {\n      =="Start Here"==\n      MF."load order from mainframe"\n      =="End Here"==\n      if(order == null) {\n        @return \n        SGW->Client:404\n      } else {\n        return order\n      }\n      \n      while(true) {\n        svc.refresh(data)\n      }\n      processOrder()\n    }\n    return order\n  }\n  return response\n}',
      css: '@fragmentBorderColor: rgba(4, 46, 110, 0.30);\n@nameBackgroundColor: rgba(4, 46, 110, 0.10);\n@labelTextColor: #032C72;\n@messageLineColor: #032C72;\n@occuranceBorderColor: #032C72;\n@occuranceBackgroundColor: #fff;\n@participantLineColor: #032C72;\n@participantBorderColor: #032C72;\n@participantTextColor: #032C72;\n@participantBackgroundColor: rgba(146, 192, 240, 0.30);\n@dividerBackgroundColor: #E28553;\n@dividerBorderColor: #E28553;\n@dividerTextColor: #E28553;\n\n#diagram {\n  .sequence-diagram {\n    .divider {\n      .name {\n        padding: 2px 6px 2px 6px;\n        border-radius: 4px;\n        margin: 0px;\n        border-color: @dividerBorderColor;\n        color: @dividerTextColor;\n      }\n      .left {\n        background: @dividerBackgroundColor;\n      }\n      .right {\n        background: @dividerBackgroundColor;\n      }\n    }\n    .lifeline {\n      .participant {\n        font-weight: 400;\n        border: 2px solid @participantBorderColor;\n        background: @participantBackgroundColor;      \n        label {\n          text-decoration: underline;\n          color: @participantTextColor;\n        }\n      }\n      .line {\n        border-left-color: @participantLineColor;\n      }\n    }\n    .message {\n      .name {\n        padding-bottom: 1px;\n        color: @messageLineColor;\n      }\n      border-bottom-color: @messageLineColor;\n      svg {\n        polyline {\n          fill: @messageLineColor;\n          stroke: @messageLineColor;\n        }\n      }\n    }\n    .message.self {\n      svg>polyline:not(.head) {\n        fill: none;\n      }\n    }\n    .occurrence {\n      background-color: white;\n      border: 2px solid @occuranceBorderColor;\n      background-color: @occuranceBackgroundColor;\n    }\n    .fragment {\n      margin-top: 8px;\n      margin-bottom: 8px;\n      border-radius: 4px;\n      border: 1px solid @fragmentBorderColor;\n      .fragment.par>.block>.statement-container:not(:first-child), .segment:not(:first-child) {\n        border-top: 1px solid @fragmentBorderColor;\n      }\n      .header {\n        .name {\n          padding: 4px 4px 4px 6px;\n          background: @nameBackgroundColor;\n          label { /* name label */\n            background: transparent;\n            padding: 0px;\n            color: @labelTextColor;\n          }\n        }\n      }\n    }\n    .statement-container {\n      margin-bottom: 8px;\n    }\n  }\n}',
      html: '',
    },
  },
  {
    id: 'starUMLTheme',
    title: 'starUML Theme',
    group: 'styles',
    item: {
      title: 'starUML Theme',
      mainSizes: [30, 70],
      htmlMode: 'html',
      cssMode: 'less',
      jsMode: 'js',
      js: '// This is a sample\nA.do() {\n  if (condition1) {\n    X.doSomething()\n  } else if (condition2) {\n    Y.doSomethingElse\n  } else {\n    doNothing()\n  }\n}',
      css: '// This is a sample\n@borderColor: #b94065;\n    #diagram {\n      .sequence-diagram {\n        .lifeline {\n          .participant {\n            font-weight: 400;\n            border: 2px solid @borderColor;\n            background: #fffec8;\n      \n            label {\n              text-decoration: underline;\n            }\n          }\n          .line {\n            border-left-color: @borderColor;\n          }\n         }\n        .message {\n          border-bottom-color: @borderColor;\n          svg {\n            polyline {\n              fill: @borderColor;\n              stroke: @borderColor;\n            }\n          }\n        }\n        .message.self {\n          svg>polyline:not(.head) {\n            fill: none;\n          }\n        }\n        .occurrence {\n          background-color: white;\n          border: 2px solid @borderColor;\n        }\n      }\n    }',
      html: '',
    },
  },
];

// Compatibility blocks that earlier releases appended to the three bundled style
// sheets. Kept only so saved diagrams that carry them are still recognised.
export const TEMPLATE_LIGHT_BASE_MARKER = '/* ZenUML bundled template: light canvas */';

// Exact output from an earlier Blue compatibility block (recognition only).
export const PREVIOUS_BUNDLED_BLUE_CSS = `${LEGACY_TEMPLATES.find(template => template.id === 'blue')!.item.css}
${TEMPLATE_LIGHT_BASE_MARKER}
#diagram .bg-skin-canvas { background: #fff !important; }
#diagram .sequence-diagram { color: @labelTextColor; }
#diagram .sequence-diagram .message svg { color: @messageLineColor; }
#diagram .sequence-diagram .lifeline .line { --color-border-base: @participantLineColor; }
#diagram .sequence-diagram .participant-name { color: @participantTextColor; text-decoration: underline; }
#diagram .sequence-diagram .message .name { color: @messageLineColor; }
#diagram .sequence-diagram .fragment .header .name,
#diagram .sequence-diagram .fragment .header .condition { color: @labelTextColor; }
#diagram .sequence-diagram .divider .name { padding: 2px 6px !important; border-radius: 4px !important; margin: 0 !important; border-color: @dividerBorderColor !important; color: @dividerTextColor !important; }
#diagram .sequence-diagram .divider .left,
#diagram .sequence-diagram .divider .right { background: @dividerBackgroundColor !important; }
`;

export const TEMPLATE_STYLE_COMPAT: Readonly<Record<string, string>> = {
  'black-white': `
${TEMPLATE_LIGHT_BASE_MARKER}
#diagram .bg-skin-canvas { background: #fff !important; }
#diagram .sequence-diagram { color: #000; }
#diagram .sequence-diagram .message svg { color: @messageLineColor; }
#diagram .sequence-diagram .lifeline .line { --color-border-base: @participantLineColor; }
#diagram .sequence-diagram .participant-name { color: #000; text-decoration: underline; }
#diagram .sequence-diagram .message .name { color: @messageLineColor; }
#diagram .sequence-diagram .fragment .header .name,
#diagram .sequence-diagram .fragment .header .condition { color: #000; }
#diagram .sequence-diagram .divider .name { padding: 2px 6px !important; border-radius: 0 !important; margin: 0 !important; border-color: @dividerBorderColor !important; box-shadow: 2px 2px 0 @dividerBorderColor; }
#diagram .sequence-diagram .divider .left,
#diagram .sequence-diagram .divider .right { background: @dividerBackgroundColor !important; }
`,
  blue: `
${TEMPLATE_LIGHT_BASE_MARKER}
#diagram .bg-skin-canvas { background: transparent !important; --color-bg-frame: #fff; }
#diagram .sequence-diagram { color: @labelTextColor; --blue-participant-height: 2.5rem; }
#diagram .sequence-diagram .message svg { color: @messageLineColor; }
#diagram .sequence-diagram .lifeline .participant { height: var(--blue-participant-height); }
#diagram .sequence-diagram .lifeline .line { --color-border-base: @participantLineColor; margin-top: var(--blue-participant-height); }
#diagram .sequence-diagram .participant-name { color: @participantTextColor; text-decoration: underline; }
#diagram .sequence-diagram .message .name { color: @messageLineColor; }
#diagram .sequence-diagram .fragment .header .name,
#diagram .sequence-diagram .fragment .header .condition { color: @labelTextColor; }
#diagram .sequence-diagram .divider .name { padding: 2px 6px !important; border-radius: 4px !important; margin: 0 !important; border-color: @dividerBorderColor !important; color: @dividerTextColor !important; }
#diagram .sequence-diagram .divider .left,
#diagram .sequence-diagram .divider .right { background: @dividerBackgroundColor !important; }
// The Blue occurrence has a 2px border; one less pixel of left padding keeps
// each nested occurrence centered instead of accumulating a 1px offset.
#diagram .sequence-diagram .occurrence { padding-left: 6px; }
// Keep creation arrows at the participant's 2px border, independent of name width.
// The core calculates the message width from that name, so only trim its line and arrow.
#diagram .sequence-diagram .creation:not(.right-to-left) > .message-container > .message { top: -4px; }
#diagram .sequence-diagram .creation:not(.right-to-left) > .message-container > .message > svg:first-of-type { width: calc(100% - 1px); }
#diagram .sequence-diagram .creation:not(.right-to-left) > .message-container > .message > svg:nth-of-type(2) { right: 1px; }
#diagram .sequence-diagram .creation:not(.right-to-left) > .occurrence { transform: translateY(-4px); }
`,
  starUMLTheme: `
${TEMPLATE_LIGHT_BASE_MARKER}
#diagram .bg-skin-canvas { background: #fff !important; }
#diagram .sequence-diagram { color: #000; }
#diagram .sequence-diagram .message svg { color: @borderColor; }
#diagram .sequence-diagram .lifeline .line { --color-border-base: @borderColor; }
#diagram .sequence-diagram .participant-name { color: #000; text-decoration: underline; }
#diagram .sequence-diagram .message .name,
#diagram .sequence-diagram .fragment .header .name,
#diagram .sequence-diagram .fragment .header .condition { color: #000; }
`,
};

export const LEGACY_STYLE_TEMPLATE_CSS = Object.fromEntries(
  LEGACY_TEMPLATES.filter(t => t.item.css).map(t => [t.id, t.item.css!]),
) as Readonly<Record<string, string>>;

// Custom CSS was removed. Saved diagrams keep their `css` exactly as stored, but
// only the bundled style templates still change how a diagram looks: their CSS is
// recognised here and drawn with the matching @zenuml/core SVG theme. Any other
// CSS (author-written, edited, or only comments) is ignored.
export type TemplateTheme = 'theme-ws-blue' | 'theme-ws-black-white' | 'theme-ws-star-uml';

export const TEMPLATE_THEME_BY_ID: Readonly<Record<string, TemplateTheme>> = {
  blue: 'theme-ws-blue',
  'black-white': 'theme-ws-black-white',
  starUMLTheme: 'theme-ws-star-uml',
};

const TEMPLATE_THEMES = new Set<string>(Object.values(TEMPLATE_THEME_BY_ID));

export function isTemplateTheme(value: unknown): value is TemplateTheme {
  return typeof value === 'string' && TEMPLATE_THEMES.has(value);
}

// Every CSS variant the app has ever written for a bundled template: the legacy
// original, the original plus its compatibility block, and the earlier Blue
// compatibility blocks.
const BLUE_CANVAS_TRANSPARENT = 'background: transparent !important; --color-bg-frame: #fff;';
const BLUE_CANVAS_OPAQUE = 'background: #fff !important;';
const blueBeforeHeaderFix = TEMPLATE_STYLE_COMPAT.blue
  .replace(' color: @labelTextColor; --blue-participant-height: 2.5rem; ', ' color: @labelTextColor; ')
  .replace('#diagram .sequence-diagram .lifeline .participant { height: var(--blue-participant-height); }\n', '')
  .replace(' --color-border-base: @participantLineColor; margin-top: var(--blue-participant-height); ', ' --color-border-base: @participantLineColor; ');
const blueBeforeGeometryFix = blueBeforeHeaderFix.slice(
  0, blueBeforeHeaderFix.indexOf('// The Blue occurrence has a 2px border;'),
);
const KNOWN_TEMPLATE_CSS: [string, string][] = [
  ...Object.entries(LEGACY_STYLE_TEMPLATE_CSS).flatMap(([id, css]): [string, string][] => [
    [id, css],
    [id, css + TEMPLATE_STYLE_COMPAT[id]],
  ]),
  ['blue', PREVIOUS_BUNDLED_BLUE_CSS],
  ['blue', PREVIOUS_BUNDLED_BLUE_CSS.replace(BLUE_CANVAS_OPAQUE, BLUE_CANVAS_TRANSPARENT)],
  ['blue', LEGACY_STYLE_TEMPLATE_CSS.blue + blueBeforeGeometryFix],
  ['blue', LEGACY_STYLE_TEMPLATE_CSS.blue + blueBeforeGeometryFix.replace(BLUE_CANVAS_TRANSPARENT, BLUE_CANVAS_OPAQUE)],
  ['blue', LEGACY_STYLE_TEMPLATE_CSS.blue + blueBeforeHeaderFix],
  ['blue', LEGACY_STYLE_TEMPLATE_CSS.blue + blueBeforeHeaderFix.replace(BLUE_CANVAS_TRANSPARENT, BLUE_CANVAS_OPAQUE)],
  ['blue', LEGACY_STYLE_TEMPLATE_CSS.blue + TEMPLATE_STYLE_COMPAT.blue.replace(BLUE_CANVAS_TRANSPARENT, BLUE_CANVAS_OPAQUE)],
];

const stripWhitespace = (css: string) => css.replace(/\s+/g, '');
const THEME_BY_STRIPPED_CSS = new Map<string, TemplateTheme>(
  KNOWN_TEMPLATE_CSS.map(([id, css]) => [stripWhitespace(css), TEMPLATE_THEME_BY_ID[id]]),
);

/** The SVG theme for CSS that a bundled template wrote, or null for any other CSS. */
export function templateThemeForCss(css: string | undefined | null): TemplateTheme | null {
  if (!css) return null;
  const stripped = stripWhitespace(css);
  if (!stripped) return null;
  return THEME_BY_STRIPPED_CSS.get(stripped) ?? null;
}

/** A stored template theme wins; otherwise the saved CSS is recognised. */
export function documentThemeFor(item: { theme?: unknown; css?: string | null }): TemplateTheme | null {
  if (isTemplateTheme(item.theme)) return item.theme;
  return templateThemeForCss(item.css);
}

// A new diagram from a style template stores the theme and no CSS.
export const TEMPLATES: Template[] = LEGACY_TEMPLATES.map(template => {
  const theme = TEMPLATE_THEME_BY_ID[template.id];
  if (!theme) return template;
  return { ...template, item: { ...template.item, css: '', cssMode: 'css', theme } };
});

// Empty starter for a brand-new blank diagram. No fabricated DSL — genuinely
// empty content with the default editor modes.
export function blankTemplate(): Partial<Item> {
  return {
    js: '',
    css: '',
    html: '',
    htmlMode: 'html',
    cssMode: 'css',
    jsMode: 'js',
  };
}
