import { createWorker, QUEUE_NAMES, createLogger } from "@xai/utils";
import type { CollectJob } from "@xai/types";
import { fetchGithubTrending } from "./sources/github";
import { fetchHackerNews } from "./sources/hackernews";
import { fetchReddit } from "./sources/reddit";
import { fetchArxivPapers } from "./sources/arxiv";
import { fetchXTimeline } from "./sources/twitter";
import { storeAndEnqueue } from "./store";

const log = createLogger("collector:worker");

export function startCollectorWorker() {
  const worker = createWorker<CollectJob>(
    QUEUE_NAMES.COLLECT,
    async (job) => {
      const { source } = job.data;
      log.info({ source }, "Collecting content");

      let items = [];

      switch (source) {
        case "github":
          items = await fetchGithubTrending();
          break;
        case "hackernews":
          items = await fetchHackerNews();
          break;
        case "reddit":
          items = await fetchReddit();
          break;
        case "arxiv":
          items = await fetchArxivPapers();
          break;
        case "twitter":
          items = await fetchXTimeline();
          break;
        default:
          log.warn({ source }, "Unknown source");
          return;
      }

      const stored = await storeAndEnqueue(items);
      log.info({ source, stored }, "Collection complete");
    },
    2
  );

  worker.on("failed", (job, err) =>
    log.error({ jobId: job?.id, err }, "Collect job failed")
  );

  return worker;
}
