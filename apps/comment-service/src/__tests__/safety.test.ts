import { isDuplicate } from "../safety";

describe("isDuplicate", () => {
  it("detects near-identical content", () => {
    const existing = ["The attention mechanism in transformers is O(n²) in memory"];
    const newContent = "The attention mechanism in transformers is O(n²) in memory.";
    expect(isDuplicate(newContent, existing)).toBe(true);
  });

  it("allows distinct content", () => {
    const existing = ["Flash Attention uses tiling to reduce memory usage"];
    const newContent = "KV cache quantization gives 2x throughput with minimal quality loss";
    expect(isDuplicate(newContent, existing)).toBe(false);
  });

  it("returns false for empty existing list", () => {
    expect(isDuplicate("any content", [])).toBe(false);
  });
});
