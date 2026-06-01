import { classifyContent } from "../classifier";

jest.mock("@xai/utils", () => ({
  embed: jest.fn().mockResolvedValue(new Array(1536).fill(0.1)),
  chat: jest.fn(),
  upsertVector: jest.fn(),
  QDRANT_COLLECTIONS: { KNOWLEDGE: "knowledge" },
  createLogger: () => ({ debug: jest.fn(), info: jest.fn(), error: jest.fn() }),
}));

jest.mock("uuid", () => ({ v4: () => "test-uuid" }));

import { chat, embed, upsertVector } from "@xai/utils";

describe("classifyContent", () => {
  beforeEach(() => jest.clearAllMocks());

  it("returns null for low relevance content", async () => {
    (chat as jest.Mock).mockResolvedValue(
      JSON.stringify({ relevanceScore: 0.2, topics: ["sports"] })
    );

    const result = await classifyContent("id-1", "Football match results", "https://example.com");
    expect(result).toBeNull();
    expect(embed).not.toHaveBeenCalled();
  });

  it("classifies relevant AI content", async () => {
    (chat as jest.Mock).mockResolvedValue(
      JSON.stringify({ relevanceScore: 0.92, topics: ["LLM", "inference"] })
    );

    const result = await classifyContent(
      "id-2",
      "Flash Attention reduces memory usage by 10x",
      "https://arxiv.org/abs/test"
    );

    expect(result).not.toBeNull();
    expect(result?.relevanceScore).toBe(0.92);
    expect(result?.topics).toContain("LLM");
    expect(embed).toHaveBeenCalled();
    expect(upsertVector).toHaveBeenCalled();
  });
});
