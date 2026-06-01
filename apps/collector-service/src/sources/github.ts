import axios from "axios";
import type { RawContent } from "@xai/types";
import { createLogger } from "@xai/utils";

const log = createLogger("collector:github");

export async function fetchGithubTrending(): Promise<RawContent[]> {
  const { data } = await axios.get("https://api.github.com/search/repositories", {
    params: {
      q: "topic:llm topic:ai-agents stars:>100",
      sort: "stars",
      order: "desc",
      per_page: 20,
    },
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github.v3+json",
    },
  });

  return data.items.map((repo: Record<string, unknown>) => ({
    source: "github" as const,
    externalId: `github_${repo.id}`,
    author: (repo.full_name as string).split("/")[0],
    content: `${repo.full_name}: ${(repo.description as string) ?? "No description"}`,
    url: repo.html_url as string,
    timestamp: repo.created_at as string,
    metadata: {
      stars: repo.stargazers_count,
      language: repo.language,
      topics: repo.topics,
    },
  }));
}

export async function fetchGithubReadme(repoFullName: string): Promise<string> {
  try {
    const { data } = await axios.get(
      `https://api.github.com/repos/${repoFullName}/readme`,
      {
        headers: {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
          Accept: "application/vnd.github.v3.raw",
        },
      }
    );
    return typeof data === "string" ? data.slice(0, 5000) : "";
  } catch {
    log.warn({ repo: repoFullName }, "Could not fetch README");
    return "";
  }
}
