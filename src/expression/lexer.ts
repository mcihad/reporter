export type TokenType =
  | 'number'
  | 'string'
  | 'ident'
  | 'op'
  | 'punct'
  | 'eof';

export interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export class LexError extends Error {
  pos: number;
  constructor(message: string, pos: number) {
    super(message);
    this.pos = pos;
  }
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||', '??']);
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '<', '>', '!', '&', '|', '=', '?', ':', '^']);
const PUNCT = new Set(['(', ')', ',', '.', '[', ']', '{', '}']);

/** Tokenize an expression string. Identifiers may contain dots-as-members
 *  separately; here `.` is emitted as punctuation so the parser builds member
 *  access nodes. */
export function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = src.length;

  const isIdentStart = (c: string) => /[A-Za-z_$]/.test(c);
  const isIdentPart = (c: string) => /[A-Za-z0-9_$]/.test(c);

  while (i < n) {
    const c = src[i];

    if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
      i++;
      continue;
    }

    // String literals: single or double quotes, with backslash escapes.
    if (c === '"' || c === "'") {
      const quote = c;
      const start = i;
      i++;
      let str = '';
      while (i < n && src[i] !== quote) {
        if (src[i] === '\\' && i + 1 < n) {
          const next = src[i + 1];
          str += next === 'n' ? '\n' : next === 't' ? '\t' : next === 'r' ? '\r' : next;
          i += 2;
        } else {
          str += src[i];
          i++;
        }
      }
      if (i >= n) throw new LexError('Unterminated string', start);
      i++; // closing quote
      tokens.push({ type: 'string', value: str, pos: start });
      continue;
    }

    // Numbers (integers, decimals, scientific).
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const start = i;
      while (i < n && /[0-9]/.test(src[i])) i++;
      if (src[i] === '.') {
        i++;
        while (i < n && /[0-9]/.test(src[i])) i++;
      }
      if (src[i] === 'e' || src[i] === 'E') {
        i++;
        if (src[i] === '+' || src[i] === '-') i++;
        while (i < n && /[0-9]/.test(src[i])) i++;
      }
      tokens.push({ type: 'number', value: src.slice(start, i), pos: start });
      continue;
    }

    // Identifiers / keywords.
    if (isIdentStart(c)) {
      const start = i;
      while (i < n && isIdentPart(src[i])) i++;
      tokens.push({ type: 'ident', value: src.slice(start, i), pos: start });
      continue;
    }

    // Two-char operators.
    const two = src.slice(i, i + 2);
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ type: 'op', value: two, pos: i });
      i += 2;
      continue;
    }

    if (ONE_CHAR_OPS.has(c)) {
      tokens.push({ type: 'op', value: c, pos: i });
      i++;
      continue;
    }

    if (PUNCT.has(c)) {
      tokens.push({ type: 'punct', value: c, pos: i });
      i++;
      continue;
    }

    throw new LexError(`Unexpected character '${c}'`, i);
  }

  tokens.push({ type: 'eof', value: '', pos: n });
  return tokens;
}
