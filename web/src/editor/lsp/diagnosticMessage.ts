// @zenuml/core 4.17 serves LSP diagnostics from its ANTLR parser (the renderer's
// parser), so the editor and the preview reject the same input. ANTLR's default
// messages list every token the grammar would accept at that point, often 30 or
// more names such as TITLE or STARTER_LXR. This turns them into one short sentence.
// Messages in any other shape pass through unchanged.

const MAX_INPUT = 30;
// Above this many expected tokens, the list says nothing useful to the reader.
const MAX_LISTED = 3;

const TOKEN_NAMES: Record<string, string> = {
  '<EOF>': 'end of file',
  ID: 'a name',
  INT: 'a number',
  FLOAT: 'a number',
  CSTRING: 'a string',
  USTRING: 'a string',
};

// ANTLR prints control characters escaped: '\n' arrives as backslash + n.
function unescape(text: string): string {
  return text.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t');
}

function showInput(raw: string): string {
  if (raw === '<EOF>') return 'end of file';
  const text = unescape(raw).trim();
  if (text === '') return /\n/.test(unescape(raw)) ? 'line break' : 'space';
  const short = text.length > MAX_INPUT ? `${text.slice(0, MAX_INPUT)}…` : text;
  return `\`${short}\``;
}

function showToken(token: string): string {
  const t = token.trim();
  if (TOKEN_NAMES[t]) return TOKEN_NAMES[t];
  if (/^'.*'$/.test(t)) return `\`${t.slice(1, -1)}\``;
  return t.toLowerCase().replace(/_/g, ' ');
}

// "{'}', ')'}" or "'}'" or "<EOF>" -> list of token names
function parseExpected(set: string): string[] {
  const s = set.trim();
  if (!s.startsWith('{')) return [s];
  return s
    .slice(1, -1)
    .split(/,\s*(?=(?:'[^']*'|[^,])+)/)
    .map((t) => t.trim())
    .filter(Boolean);
}

function joinOr(items: string[]): string {
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

export function friendlyDiagnosticMessage(message: string): string {
  let m = /^(mismatched|extraneous) input '([\s\S]*)' expecting ([\s\S]+)$/.exec(message);
  if (m) {
    const expected = parseExpected(m[3]);
    if (m[1] === 'mismatched' && expected.length <= MAX_LISTED) {
      return `Expecting ${joinOr(expected.map(showToken))} but found ${showInput(m[2])}.`;
    }
    return `Unexpected ${showInput(m[2])}.`;
  }
  m = /^no viable alternative at input '([\s\S]*)'$/.exec(message);
  if (m) return `Unexpected ${showInput(m[1])}.`;
  m = /^missing (.+?) at '([\s\S]*)'$/.exec(message);
  if (m) return `Missing ${showToken(m[1])} before ${showInput(m[2])}.`;
  m = /^token recognition error at: '([\s\S]*)'$/.exec(message);
  if (m) return `Unrecognized character ${showInput(m[1])}.`;
  return message;
}
