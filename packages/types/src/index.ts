import { z } from "zod";

// ─── Content Sources ───────────────────────────────────────────────────────────

export const ContentSourceSchema = z.enum([
  "twitter",
  "github",
  "hackernews",
  "reddit",
  "arxiv",
  "blog",
]);
export type ContentSource = z.infer<typeof ContentSourceSchema>;

// ─── Raw Collected Content ─────────────────────────────────────────────────────

export const RawContentSchema = z.object({
  id: z.string().uuid().optional(),
  source: ContentSourceSchema,
  externalId: z.string(),
  author: z.string(),
  content: z.string(),
  url: z.string().url(),
  timestamp: z.string().datetime(),
  metadata: z.record(z.unknown()).optional(),
});
export type RawContent = z.infer<typeof RawContentSchema>;

// ─── Classified Content ────────────────────────────────────────────────────────

export const ClassifiedContentSchema = RawContentSchema.extend({
  relevanceScore: z.number().min(0).max(1),
  topics: z.array(z.string()),
  embeddingId: z.string().optional(),
});
export type ClassifiedContent = z.infer<typeof ClassifiedContentSchema>;

// ─── Knowledge Item ────────────────────────────────────────────────────────────

export const KnowledgeItemSchema = z.object({
  id: z.string().uuid().optional(),
  sourceUrl: z.string().url(),
  summary: z.string(),
  keyInsights: z.array(z.string()),
  topics: z.array(z.string()),
  embeddingId: z.string().optional(),
  createdAt: z.string().datetime().optional(),
});
export type KnowledgeItem = z.infer<typeof KnowledgeItemSchema>;

// ─── Memory ────────────────────────────────────────────────────────────────────

export const MemoryTypeSchema = z.enum([
  "tweet",
  "reply",
  "thread",
  "knowledge",
  "opinion",
]);
export type MemoryType = z.infer<typeof MemoryTypeSchema>;

export const MemorySchema = z.object({
  id: z.string().uuid().optional(),
  type: MemoryTypeSchema,
  content: z.string(),
  topics: z.array(z.string()),
  embeddingId: z.string().optional(),
  createdAt: z.string().datetime().optional(),
});
export type Memory = z.infer<typeof MemorySchema>;

// ─── Style Mode ────────────────────────────────────────────────────────────────

export const StyleModeSchema = z.enum([
  "technical",
  "founder",
  "educational",
  "opinionated",
]);
export type StyleMode = z.infer<typeof StyleModeSchema>;

// ─── Generated Content ─────────────────────────────────────────────────────────

export const GeneratedReplySchema = z.object({
  reply: z.string().max(280),
  styleMode: StyleModeSchema,
  confidence: z.number().min(0).max(1),
  sourceTweetId: z.string(),
});
export type GeneratedReply = z.infer<typeof GeneratedReplySchema>;

export const ThreadTweetSchema = z.object({
  position: z.number().int().min(1),
  content: z.string().max(280),
});
export type ThreadTweet = z.infer<typeof ThreadTweetSchema>;

export const GeneratedThreadSchema = z.object({
  tweets: z.array(ThreadTweetSchema).min(8).max(15),
  topic: z.string(),
  sourceUrl: z.string().url().optional(),
  styleMode: StyleModeSchema,
});
export type GeneratedThread = z.infer<typeof GeneratedThreadSchema>;

// ─── Approval Queue ────────────────────────────────────────────────────────────

export const ApprovalStatusSchema = z.enum([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "POSTED",
]);
export type ApprovalStatus = z.infer<typeof ApprovalStatusSchema>;

export const ContentTypeSchema = z.enum(["reply", "thread", "post"]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const ApprovalItemSchema = z.object({
  id: z.string().uuid().optional(),
  contentType: ContentTypeSchema,
  content: z.unknown(),
  status: ApprovalStatusSchema.default("PENDING"),
  safetyScore: z.number().min(0).max(1).optional(),
  createdAt: z.string().datetime().optional(),
  reviewedAt: z.string().datetime().optional(),
  reviewNote: z.string().optional(),
});
export type ApprovalItem = z.infer<typeof ApprovalItemSchema>;

// ─── Published Post ────────────────────────────────────────────────────────────

export const PublishedPostSchema = z.object({
  id: z.string().uuid().optional(),
  tweetId: z.string(),
  contentType: ContentTypeSchema,
  content: z.string(),
  impressions: z.number().int().default(0),
  likes: z.number().int().default(0),
  replies: z.number().int().default(0),
  bookmarks: z.number().int().default(0),
  postedAt: z.string().datetime(),
});
export type PublishedPost = z.infer<typeof PublishedPostSchema>;

// ─── Queue Job Payloads ────────────────────────────────────────────────────────

export const CollectJobSchema = z.object({
  source: ContentSourceSchema,
  cursor: z.string().optional(),
});
export type CollectJob = z.infer<typeof CollectJobSchema>;

export const ClassifyJobSchema = z.object({
  rawContentId: z.string().uuid(),
});
export type ClassifyJob = z.infer<typeof ClassifyJobSchema>;

export const KnowledgeJobSchema = z.object({
  classifiedContentId: z.string().uuid(),
});
export type KnowledgeJob = z.infer<typeof KnowledgeJobSchema>;

export const ReplyJobSchema = z.object({
  tweetId: z.string(),
  tweetContent: z.string(),
  tweetAuthor: z.string(),
  tweetUrl: z.string(),
});
export type ReplyJob = z.infer<typeof ReplyJobSchema>;

export const ThreadJobSchema = z.object({
  sourceUrl: z.string().url(),
  sourceType: z.enum(["paper", "repo", "post"]),
  title: z.string(),
  summary: z.string(),
});
export type ThreadJob = z.infer<typeof ThreadJobSchema>;

export const PublishJobSchema = z.object({
  approvalItemId: z.string().uuid(),
});
export type PublishJob = z.infer<typeof PublishJobSchema>;

export const MetricsJobSchema = z.object({
  publishedPostId: z.string().uuid(),
  tweetId: z.string(),
});
export type MetricsJob = z.infer<typeof MetricsJobSchema>;
