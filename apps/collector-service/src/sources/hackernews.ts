import axios from "axios";
import type { RawContent } from "@xai/types";

interface HNItem {
  id: number;
  title: string;
  url?: string;
  by: string;
  time: number;
  score: number;
  text?: string;
}

export async function fetchHackerNews(): Promise<RawContent[]> {
  const { data: topIds } = await axios.get<number[]>(
    "https://hacker-news.firebaseio.com/v0/topstories.json"
  );

  const ids = topIds.slice(0, 30);
  const items = await Promise.allSettled(
    ids.map((id) =>
      axios
        .get<HNItem>(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)
        .then((r) => r.data)
    )
  );

  return items
    .filter(
      (r): r is PromiseFulfilledResult<HNItem> =>
        r.status === "fulfilled" && !!r.value?.url
    )
    .map((r) => ({
      source: "hackernews" as const,
      externalId: `hn_${r.value.id}`,
      author: r.value.by,
      content: r.value.title,
      url: r.value.url!,
      timestamp: new Date(r.value.time * 1000).toISOString(),
      metadata: { score: r.value.score },
    }));
}
