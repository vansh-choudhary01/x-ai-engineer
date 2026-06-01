import { Queue, Worker, type Job, type Processor } from "bullmq";
import { getRedisClient } from "./redis";

export const QUEUE_NAMES = {
  COLLECT: "collect",
  CLASSIFY: "classify",
  KNOWLEDGE: "knowledge",
  MEMORY: "memory",
  REPLY: "reply",
  THREAD: "thread",
  APPROVAL: "approval",
  PUBLISH: "publish",
  METRICS: "metrics",
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

const queues = new Map<string, Queue>();

export function getQueue(name: QueueName): Queue {
  if (!queues.has(name)) {
    queues.set(
      name,
      new Queue(name, {
        connection: getRedisClient(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 2000 },
          removeOnComplete: { count: 1000 },
          removeOnFail: { count: 500 },
        },
      })
    );
  }
  return queues.get(name)!;
}

export function createWorker<T>(
  name: QueueName,
  processor: Processor<T>,
  concurrency = 5
): Worker<T> {
  return new Worker<T>(name, processor, {
    connection: getRedisClient(),
    concurrency,
  });
}

export async function enqueue<T>(
  queueName: QueueName,
  jobName: string,
  data: T,
  opts?: { delay?: number; priority?: number }
): Promise<void> {
  const queue = getQueue(queueName);
  await queue.add(jobName, data, opts);
}
