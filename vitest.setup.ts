import "@testing-library/jest-dom/vitest";
import { configure } from "@testing-library/dom";

// A whole sheet takes longer than the default second to appear on a busy computer.
configure({ asyncUtilTimeout: 5000 });
