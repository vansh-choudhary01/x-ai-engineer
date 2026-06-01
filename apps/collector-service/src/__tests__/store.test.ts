import { storeAndEnqueue } from "../store";
import type { RawContent } from "@xai/types";

// Mock dependencies
jest.mock("@xai/shared", () => ({
  prisma: {
    rawContent: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  },
}));

jest.mock("@xai/utils", () => ({
  enqueue: jest.fn(),
  QUEUE_NAMES: { CLASSIFY: "classify" },
  createLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn() }),
}));

import { prisma } from "@xai/shared";
import { enqueue } from "@xai/utils";

const mockPrisma = prisma as jest.Mocked<typeof prisma>;
const mockEnqueue = enqueue as jest.MockedFunction<typeof enqueue>;

describe("storeAndEnqueue", () => {
  beforeEach(() => jest.clearAllMocks());

  const item: RawContent = {
    source: "github",
    externalId: "github_123",
    author: "testuser",
    content: "Test content about LLMs",
    url: "https://github.com/test/repo",
    timestamp: new Date().toISOString(),
  };

  it("stores new content and enqueues classify job", async () => {
    (mockPrisma.rawContent.findUnique as jest.Mock).mockResolvedValue(null);
    (mockPrisma.rawContent.create as jest.Mock).mockResolvedValue({ id: "uuid-1", ...item });

    const stored = await storeAndEnqueue([item]);

    expect(stored).toBe(1);
    expect(mockPrisma.rawContent.create).toHaveBeenCalledTimes(1);
    expect(mockEnqueue).toHaveBeenCalledWith("classify", "classify", { rawContentId: "uuid-1" });
  });

  it("skips duplicate content", async () => {
    (mockPrisma.rawContent.findUnique as jest.Mock).mockResolvedValue({ id: "existing" });

    const stored = await storeAndEnqueue([item]);

    expect(stored).toBe(0);
    expect(mockPrisma.rawContent.create).not.toHaveBeenCalled();
  });

  it("handles multiple items and counts correctly", async () => {
    (mockPrisma.rawContent.findUnique as jest.Mock)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: "existing" });
    (mockPrisma.rawContent.create as jest.Mock).mockResolvedValue({ id: "uuid-2", ...item });

    const items = [item, { ...item, externalId: "github_456" }];
    const stored = await storeAndEnqueue(items);

    expect(stored).toBe(1);
  });
});
