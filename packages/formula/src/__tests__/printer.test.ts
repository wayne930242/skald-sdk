import { describe, expect, it } from "bun:test";
import {
  parseFormula,
  printFormula,
  sameFormulaSyntax,
  type FormulaSyntaxNode,
} from "../index";

function parsed(source: string): FormulaSyntaxNode {
  const result = parseFormula("test", source);
  if (!result.success) throw new Error(`${source}: ${result.issues[0]?.message}`);
  return result.expression;
}

const at = { start: 0, end: 0 };
const num = (value: number): FormulaSyntaxNode => ({ type: "literal", value, ...at });
const ref = (value: string): FormulaSyntaxNode => ({ type: "reference", value, ...at });
const bin = (operator: string, left: FormulaSyntaxNode, right: FormulaSyntaxNode): FormulaSyntaxNode => ({ type: "binary", operator, left, right, ...at });

describe("printFormula", () => {
  it("prints the canonical text of a parsed formula", () => {
    expect(printFormula(parsed("= [a] +  if([b] , 1,0 )"))).toBe("=[a]+IF([b],1,0)");
    expect(printFormula(parsed('=LOOKUP([edu], "age-edu")'))).toBe('=LOOKUP([edu],"age-edu")');
    expect(printFormula(parsed("=true"))).toBe("=TRUE");
  });

  it("keeps the parentheses precedence and left associativity need, and drops the others", () => {
    for (const [source, printed] of [
      ["=([a]+[b])*[c]", "=([a]+[b])*[c]"],
      ["=[a]-([b]-[c])", "=[a]-([b]-[c])"],
      ["=([a]-[b])-[c]", "=[a]-[b]-[c]"],
      ["=[a]/([b]*[c])", "=[a]/([b]*[c])"],
      ["=-([a]+1)", "=-([a]+1)"],
      ["=-(-[a])", "=--[a]"],
      ["=[a]*-[b]", "=[a]*-[b]"],
      ["=([a]=[b])=FALSE", "=[a]=[b]=FALSE"],
      ["=[a]=([b]=FALSE)", "=[a]=([b]=FALSE)"],
      ["=[a]<-1", "=[a]<-1"],
      ["=(((1)))", "=1"],
    ] as const) {
      expect(printFormula(parsed(source))).toBe(printed);
    }
  });

  it("escapes strings and keeps every reference form", () => {
    const source = '=IF([@hp]>[Character.max],"say \\"hi\\" \\\\ ok",[List.items.weight])';
    const printed = printFormula(parsed(source));
    expect(printed).toBe(source);
    expect(sameFormulaSyntax(parsed(printed), parsed(source))).toBe(true);
  });

  it("prints numbers so they read back as the same value", () => {
    for (const value of [0, 1.5, 0.25, 1e21, 1e-7, 123456789]) {
      expect(sameFormulaSyntax(parsed(printFormula(num(value))), num(value))).toBe(true);
    }
  });

  it("prints a negative number literal as a negation, parenthesised where it binds", () => {
    expect(printFormula(num(-3))).toBe("=-3");
    expect(printFormula(bin("-", ref("a"), num(-3)))).toBe("=[a]--3");
    expect(printFormula(bin("*", bin("+", ref("a"), num(1)), num(-2)))).toBe("=([a]+1)*-2");
  });

  it("prints trees the builder makes, whatever their positions, so they parse back to the same tree", () => {
    const tree = bin("-", ref("a"), bin("-", ref("b"), bin("*", num(2), bin("+", ref("c"), num(1)))));
    const printed = printFormula(tree);
    expect(printed).toBe("=[a]-([b]-2*([c]+1))");
    expect(sameFormulaSyntax(parsed(printed), tree)).toBe(true);
  });
});

describe("sameFormulaSyntax", () => {
  it("ignores positions and spacing but not structure", () => {
    expect(sameFormulaSyntax(parsed("=[a] + 1"), parsed("=[a]+1"))).toBe(true);
    expect(sameFormulaSyntax(parsed("=[a]+1"), parsed("=[a]+2"))).toBe(false);
    expect(sameFormulaSyntax(parsed("=[a]+1"), parsed("=1+[a]"))).toBe(false);
    expect(sameFormulaSyntax(parsed("=MAX(1,2)"), parsed("=MAX(1,2,3)"))).toBe(false);
  });
});
