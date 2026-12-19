// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { useLocalToolDb } from "../local-tool-fixtures";
import { fuse } from "./fuse";
import { queryWords } from "./keyword";
import { setSemanticSearchProvider } from "./provider";
import { semanticSearch } from "./semantic-search-tool";

const { context, insertJob } = useLocalToolDb();

function seed() {
  insertJob("acme", {
    company: "Acme",
    title: "Backend Engineer",
    description: "Build Go services. Remote.",
  });
  insertJob("globex", {
    company: "Globex",
    title: "Frontend Engineer",
    description: "React and TypeScript.",
  });
}

afterEach(() => setSemanticSearchProvider({ provider: undefined }));

describe("semantic_search", () => {
  it("answers from words when there is no meaning provider, and says so", async () => {
    seed();
    const result = await semanticSearch({
      context: context(),
      input: { query: "remote go services" },
    });
    expect(result.mode).toBe("keyword");
    expect(result.note).toMatch(/words only/);
    expect(result.hits[0]).toMatchObject({ collection: "job", id: "acme", matchedBy: "words" });
    expect(result.hits.map((hit) => hit.id)).not.toContain("globex");
  });

  it("fuses meaning hits with word hits and ranks rows both found first", async () => {
    seed();
    setSemanticSearchProvider({
      provider: {
        ready: async () => true,
        search: async () => [
          { collection: "job", key: "globex", title: "Frontend Engineer" },
          { collection: "job", key: "acme", title: "Backend Engineer", subtitle: "Acme" },
          { collection: "coverLetter", key: "cl1", title: "Letter" },
        ],
      },
    });
    const result = await semanticSearch({
      context: context(),
      input: { query: "go services", collections: ["job"] },
    });
    expect(result.mode).toBe("hybrid");
    expect(result.note).toBeUndefined();
    expect(result.hits[0]).toMatchObject({ id: "acme", matchedBy: "both", detail: "Acme" });
    expect(result.hits.map((hit) => hit.collection)).not.toContain("coverLetter");
  });

  it("needs every word for a words hit when fusing with meaning", async () => {
    seed();
    setSemanticSearchProvider({ provider: { ready: async () => true, search: async () => [] } });
    // "remote" is in Acme's row and "react" in Globex's, but no row has both.
    const fused = await semanticSearch({ context: context(), input: { query: "remote react" } });
    expect(fused.hits).toEqual([]);
    setSemanticSearchProvider({ provider: undefined });
    // Words alone: any word counts.
    const alone = await semanticSearch({ context: context(), input: { query: "remote react" } });
    expect(alone.hits.map((hit) => hit.id).sort()).toEqual(["acme", "globex"]);
  });

  it("asks the provider for the requested collections only", async () => {
    seed();
    const asked: Array<readonly string[]> = [];
    setSemanticSearchProvider({
      provider: {
        ready: async () => true,
        search: async ({ collections }) => {
          asked.push(collections);
          return [];
        },
      },
    });
    await semanticSearch({
      context: context(),
      input: { query: "letters", collections: ["coverLetter"] },
    });
    expect(asked).toEqual([["coverLetter"]]);
  });

  it("falls back to words while the model is not ready", async () => {
    seed();
    setSemanticSearchProvider({
      provider: { ready: async () => false, search: async () => [] },
    });
    const result = await semanticSearch({ context: context(), input: { query: "react" } });
    expect(result.mode).toBe("keyword");
    expect(result.note).toMatch(/Settings → Embeddings/);
  });
});

describe("semantic_search helpers", () => {
  it("drops stop words and keeps tech tokens", () => {
    expect(queryWords({ query: "Where I used C# and Node.js in a team" })).toEqual([
      "used",
      "c#",
      "node.js",
      "team",
    ]);
  });

  it("caps the fused list", () => {
    const hits = Array.from({ length: 5 }, (_, i) => ({
      collection: "job",
      id: String(i),
      title: "t",
    }));
    expect(fuse({ words: hits, meaning: [], limit: 3 })).toHaveLength(3);
  });
});
