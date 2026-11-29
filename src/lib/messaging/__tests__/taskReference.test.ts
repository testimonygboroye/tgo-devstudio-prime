import { hasTaskReference } from "../taskReference";

describe("AI task-reference message detection", () => {
  it("recognizes a task reference with ordinary spacing", () => {
    expect(hasTaskReference("Task reference: 0123456789abcdef01234567")).toBe(true);
  });

  it("recognizes whitespace including newlines and tabs", () => {
    expect(hasTaskReference("Task reference:\n\t0123456789abcdef01234567")).toBe(true);
  });

  it("does not mistake a literal backslash-s sequence for whitespace", () => {
    expect(hasTaskReference("Task reference:\\s*0123456789abcdef01234567")).toBe(false);
  });

  it("rejects incomplete and overlong hexadecimal identifiers", () => {
    expect(hasTaskReference("Task reference: 0123456789abcdef0123456")).toBe(false);
    expect(hasTaskReference("Task reference: 0123456789abcdef012345678")).toBe(false);
  });
});
