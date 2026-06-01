import { checkRateLimit } from "../rate-limiter";

jest.mock("@xai/shared", () => ({
  prisma: {
    rateLimit: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock("@xai/utils", () => ({
  createLogger: () => ({ warn: jest.fn(), info: jest.fn() }),
}));

import { prisma } from "@xai/shared";

describe("checkRateLimit", () => {
  beforeEach(() => jest.clearAllMocks());

  it("allows action when no window exists", async () => {
    (prisma.rateLimit.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.rateLimit.create as jest.Mock).mockResolvedValue({});

    const allowed = await checkRateLimit("reply");
    expect(allowed).toBe(true);
    expect(prisma.rateLimit.create).toHaveBeenCalled();
  });

  it("allows action when under limit", async () => {
    (prisma.rateLimit.findFirst as jest.Mock).mockResolvedValue({
      id: "1",
      count: 5,
      windowEnd: new Date(Date.now() + 3600000),
    });
    (prisma.rateLimit.update as jest.Mock).mockResolvedValue({});

    const allowed = await checkRateLimit("reply");
    expect(allowed).toBe(true);
  });

  it("blocks action when at limit", async () => {
    (prisma.rateLimit.findFirst as jest.Mock).mockResolvedValue({
      id: "1",
      count: 10, // MAX_REPLIES_PER_HOUR default
      windowEnd: new Date(Date.now() + 3600000),
    });

    const allowed = await checkRateLimit("reply");
    expect(allowed).toBe(false);
  });
});
