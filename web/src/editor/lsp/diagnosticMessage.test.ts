import { describe, expect, it } from 'vitest';
import { friendlyDiagnosticMessage } from './diagnosticMessage';

// @zenuml/core 4.17 serves LSP diagnostics from its ANTLR parser. The raw messages
// list every token the grammar would accept; the editor shows a short sentence.

const BIG_SET =
  "{<EOF>, TITLE, '<<', '[', '<', '{', 'true', 'false', NIL, 'if', WHILE, 'return', 'new', 'par', 'group', 'opt', 'critical', SECTION, 'ref', 'try', STARTER_LXR, ANNOTATION_RET, ANNOTATION, ID, INT, FLOAT, MONEY, NUMBER_UNIT, DIGIT_LEADING_NAME, CSTRING, USTRING, DIVIDER, EMOJI_SHORTCODE}";

describe('friendlyDiagnosticMessage', () => {
  it.each([
    ["mismatched input '!' expecting <EOF>", 'Expecting end of file but found `!`.'],
    [`mismatched input '!' expecting ${BIG_SET}`, 'Unexpected `!`.'],
    [`extraneous input '!' expecting ${BIG_SET}`, 'Unexpected `!`.'],
    ["extraneous input ' \"label\"' expecting {'[', '{', '}'}", 'Unexpected `"label"`.'],
    ["mismatched input ':' expecting '}'", 'Expecting `}` but found `:`.'],
    ["mismatched input 'x' expecting {'}', ')'}", 'Expecting `}` or `)` but found `x`.'],
    ["mismatched input 'x' expecting {'}', ')', ']'}", 'Expecting `}`, `)` or `]` but found `x`.'],
    ["mismatched input '<EOF>' expecting '}'", 'Expecting `}` but found end of file.'],
    ["extraneous input '\\n' expecting {'[', '{'}", 'Unexpected line break.'],
    ["no viable alternative at input '@@@#'", 'Unexpected `@@@#`.'],
    ["no viable alternative at input '@Actor \ud83d'", 'Unexpected `@Actor \ud83d`.'],
    ["missing '}' at '<EOF>'", 'Missing `}` before end of file.'],
    ["missing ID at ':'", 'Missing a name before `:`.'],
    ["token recognition error at: '$'", 'Unrecognized character `$`.'],
  ])('%s', (raw, friendly) => {
    expect(friendlyDiagnosticMessage(raw)).toBe(friendly);
  });

  it('never shows a token set to the user', () => {
    const out = friendlyDiagnosticMessage(`mismatched input 'A' expecting ${BIG_SET}`);
    expect(out).not.toMatch(/[{}]|TITLE|<EOF>/);
  });

  it('shortens a long offending input', () => {
    const out = friendlyDiagnosticMessage(`no viable alternative at input '${'a'.repeat(80)}'`);
    expect(out).toBe(`Unexpected \`${'a'.repeat(30)}…\`.`);
  });

  it('keeps messages it does not recognise', () => {
    expect(friendlyDiagnosticMessage('Unknown participant `Foo`.')).toBe('Unknown participant `Foo`.');
    expect(friendlyDiagnosticMessage('Expecting end of file but found `!`.')).toBe('Expecting end of file but found `!`.');
  });
});
