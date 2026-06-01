import axios from "axios";
import type { RawContent } from "@xai/types";

interface ArxivEntry {
  id: string[];
  title: string[];
  summary: string[];
  author: Array<{ name: string[] }>;
  published: string[];
  link: Array<{ $: { href: string; type?: string } }>;
}

export async function fetchArxivPapers(): Promise<RawContent[]> {
  const queries = [
    "cat:cs.AI+AND+ti:agent",
    "cat:cs.LG+AND+ti:LLM",
    "cat:cs.AI+AND+ti:inference",
  ];

  const results: RawContent[] = [];

  for (const query of queries) {
    try {
      const { data } = await axios.get("https://export.arxiv.org/api/query", {
        params: { search_query: query, max_results: 5, sortBy: "submittedDate" },
      });

      // Simple XML parse — extract entries between <entry> tags
      const entries = (data as string).match(/<entry>([\s\S]*?)<\/entry>/g) ?? [];

      for (const entry of entries) {
        const id = entry.match(/<id>(.*?)<\/id>/)?.[1] ?? "";
        const title = entry.match(/<title>([\s\S]*?)<\/title>/)?.[1]?.trim() ?? "";
        const summary = entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1]?.trim() ?? "";
        const author = entry.match(/<name>(.*?)<\/name>/)?.[1] ?? "arxiv";
        const published = entry.match(/<published>(.*?)<\/published>/)?.[1] ?? new Date().toISOString();

        if (!id || !title) continue;

        results.push({
          source: "arxiv" as const,
          externalId: `arxiv_${id.split("/abs/")[1] ?? id}`,
          author,
          content: `${title}\n\n${summary.slice(0, 800)}`,
          url: id,
          timestamp: published,
          metadata: { query },
        });
      }
    } catch {
      // skip failed query
    }
  }

  return results;
}
