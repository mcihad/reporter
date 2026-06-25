import type { Node } from './ast';
import { tokenize, type Token } from './lexer';

export class ParseError extends Error {
  pos: number;
  constructor(message: string, pos: number) {
    super(message);
    this.pos = pos;
  }
}

/**
 * Pratt (precedence-climbing) parser for the expression language.
 * Grammar (loosely): ternary > || > && > ?? > equality > comparison >
 * additive > multiplicative > power > unary > postfix(call/member/index) > primary
 */
const BINARY_PRECEDENCE: Record<string, number> = {
  '||': 1,
  '&&': 2,
  '??': 3,
  '==': 4,
  '!=': 4,
  '<': 5,
  '<=': 5,
  '>': 5,
  '>=': 5,
  '&': 6, // string concatenation
  '+': 7,
  '-': 7,
  '*': 8,
  '/': 8,
  '%': 8,
  '^': 9, // power (right-assoc)
};

const RIGHT_ASSOC = new Set(['^']);
const LOGICAL = new Set(['&&', '||', '??']);

export class Parser {
  private tokens: Token[];
  private i = 0;

  constructor(src: string) {
    this.tokens = tokenize(src);
  }

  private peek(): Token {
    return this.tokens[this.i];
  }

  private next(): Token {
    return this.tokens[this.i++];
  }

  private expect(value: string): Token {
    const t = this.peek();
    if (t.value !== value) throw new ParseError(`Expected '${value}' but found '${t.value || 'end'}'`, t.pos);
    return this.next();
  }

  parse(): Node {
    const node = this.parseExpression();
    if (this.peek().type !== 'eof') {
      const t = this.peek();
      throw new ParseError(`Unexpected '${t.value}'`, t.pos);
    }
    return node;
  }

  private parseExpression(): Node {
    return this.parseConditional();
  }

  private parseConditional(): Node {
    const test = this.parseBinary(0);
    if (this.peek().value === '?') {
      this.next();
      const consequent = this.parseExpression();
      this.expect(':');
      const alternate = this.parseExpression();
      return { kind: 'conditional', test, consequent, alternate };
    }
    return test;
  }

  private parseBinary(minPrec: number): Node {
    let left = this.parseUnary();
    for (;;) {
      const t = this.peek();
      if (t.type !== 'op') break;
      const prec = BINARY_PRECEDENCE[t.value];
      if (prec == null || prec < minPrec) break;
      this.next();
      const nextMin = RIGHT_ASSOC.has(t.value) ? prec : prec + 1;
      const right = this.parseBinary(nextMin);
      left = LOGICAL.has(t.value)
        ? { kind: 'logical', op: t.value, left, right }
        : { kind: 'binary', op: t.value, left, right };
    }
    return left;
  }

  private parseUnary(): Node {
    const t = this.peek();
    if (t.type === 'op' && (t.value === '-' || t.value === '+' || t.value === '!')) {
      this.next();
      return { kind: 'unary', op: t.value, operand: this.parseUnary() };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Node {
    let node = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t.value === '.') {
        this.next();
        const prop = this.next();
        if (prop.type !== 'ident') throw new ParseError('Expected property name', prop.pos);
        node = { kind: 'member', object: node, property: prop.value };
      } else if (t.value === '[') {
        this.next();
        const index = this.parseExpression();
        this.expect(']');
        node = { kind: 'index', object: node, index };
      } else if (t.value === '(') {
        this.next();
        const args = this.parseArgs();
        this.expect(')');
        node = { kind: 'call', callee: node, args };
      } else {
        break;
      }
    }
    return node;
  }

  private parseArgs(): Node[] {
    const args: Node[] = [];
    if (this.peek().value === ')') return args;
    args.push(this.parseExpression());
    while (this.peek().value === ',') {
      this.next();
      args.push(this.parseExpression());
    }
    return args;
  }

  private parsePrimary(): Node {
    const t = this.peek();

    if (t.type === 'number') {
      this.next();
      return { kind: 'num', value: parseFloat(t.value) };
    }
    if (t.type === 'string') {
      this.next();
      return { kind: 'str', value: t.value };
    }
    if (t.type === 'ident') {
      this.next();
      // true/false/null are resolved as keyword identifiers by the evaluator.
      return { kind: 'ident', name: t.value };
    }
    if (t.value === '(') {
      this.next();
      const node = this.parseExpression();
      this.expect(')');
      return node;
    }
    if (t.value === '[') {
      this.next();
      const elements: Node[] = [];
      if (this.peek().value !== ']') {
        elements.push(this.parseExpression());
        while (this.peek().value === ',') {
          this.next();
          elements.push(this.parseExpression());
        }
      }
      this.expect(']');
      return { kind: 'array', elements };
    }
    if (t.value === '{') {
      this.next();
      const entries: Array<{ key: string; value: Node }> = [];
      if (this.peek().value !== '}') {
        do {
          const keyTok = this.next();
          const key = keyTok.type === 'string' ? keyTok.value : keyTok.value;
          this.expect(':');
          entries.push({ key, value: this.parseExpression() });
        } while (this.peek().value === ',' && this.next());
      }
      this.expect('}');
      return { kind: 'object', entries };
    }

    throw new ParseError(`Unexpected token '${t.value || 'end of input'}'`, t.pos);
  }
}

const cache = new Map<string, Node>();

/** Parse an expression with a small memoization cache. */
export function parseExpression(src: string): Node {
  const cached = cache.get(src);
  if (cached) return cached;
  const node = new Parser(src).parse();
  if (cache.size > 1000) cache.clear();
  cache.set(src, node);
  return node;
}
