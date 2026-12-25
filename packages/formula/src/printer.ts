import type { FormulaSyntaxNode } from "./parser";

/**
 * Binding strength of each node, weakest first, as `parseFormula` reads them:
 * comparison < additive < multiplicative < unary < primary.
 */
const COMPARISON = 1;
const ADDITIVE = 2;
const MULTIPLICATIVE = 3;
const UNARY = 4;
const PRIMARY = 5;

function binaryPrecedence(operator: string): number {
  if (operator === "+" || operator === "-") return ADDITIVE;
  if (operator === "*" || operator === "/") return MULTIPLICATIVE;
  return COMPARISON;
}

function precedence(node: FormulaSyntaxNode): number {
  if (node.type === "binary") return binaryPrecedence(node.operator);
  if (node.type === "unary") return UNARY;
  // A negative number has no literal token: it prints, and reads back, as a negation.
  if (node.type === "literal" && typeof node.value === "number" && (node.value < 0 || Object.is(node.value, -0))) {
    return UNARY;
  }
  return PRIMARY;
}

function printNumber(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError(`Formula numbers must be finite, not ${value}.`);
  return value < 0 || Object.is(value, -0) ? `-${String(-value)}` : String(value);
}

function printString(value: string): string {
  return `"${value.replace(/[\\"]/g, (character) => `\\${character}`)}"`;
}

/** The node's text, in parentheses when it binds weaker than `minimum`. */
function printOperand(node: FormulaSyntaxNode, minimum: number): string {
  const text = printNode(node);
  return precedence(node) < minimum ? `(${text})` : text;
}

function printNode(node: FormulaSyntaxNode): string {
  switch (node.type) {
    case "literal":
      if (typeof node.value === "number") return printNumber(node.value);
      if (typeof node.value === "boolean") return node.value ? "TRUE" : "FALSE";
      return printString(node.value);
    case "reference":
      return `[${node.value}]`;
    case "unary":
      return `-${printOperand(node.operand, UNARY)}`;
    case "binary": {
      const strength = binaryPrecedence(node.operator);
      // Operators associate to the left, so a right operand of the same strength keeps its parentheses.
      return `${printOperand(node.left, strength)}${node.operator}${printOperand(node.right, strength + 1)}`;
    }
    case "call":
      return `${node.name.toUpperCase()}(${node.arguments.map(printNode).join(",")})`;
  }
}

/**
 * The canonical source of a formula syntax tree: the one printer behind the
 * formula builder and the text editor (ADR 0004). `parseFormula` reads the
 * result back to the same tree, positions aside (`sameFormulaSyntax`), for any
 * tree `parseFormula` makes. The one tree it cannot make, a negative number
 * literal, prints as `-n` and reads back as a negation of `n`. It keeps
 * only the parentheses precedence needs, prints no spaces, and writes function
 * names, TRUE and FALSE in capitals, as the compiler normalises them.
 */
export function printFormula(node: FormulaSyntaxNode): string {
  return `=${printNode(node)}`;
}

/** Whether two syntax trees are the same formula, ignoring source positions. */
export function sameFormulaSyntax(left: FormulaSyntaxNode, right: FormulaSyntaxNode): boolean {
  switch (left.type) {
    case "literal":
      return right.type === "literal" && Object.is(left.value, right.value);
    case "reference":
      return right.type === "reference" && left.value === right.value;
    case "unary":
      return right.type === "unary" && sameFormulaSyntax(left.operand, right.operand);
    case "binary":
      return (
        right.type === "binary" &&
        left.operator === right.operator &&
        sameFormulaSyntax(left.left, right.left) &&
        sameFormulaSyntax(left.right, right.right)
      );
    case "call":
      return (
        right.type === "call" &&
        left.name.toUpperCase() === right.name.toUpperCase() &&
        left.arguments.length === right.arguments.length &&
        left.arguments.every((argument, index) => sameFormulaSyntax(argument, right.arguments[index]))
      );
  }
}
