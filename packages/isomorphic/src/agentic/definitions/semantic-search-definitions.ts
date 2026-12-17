import { toolDefinition } from "@tanstack/ai";
import {
  semanticSearchToolInputSchema,
  semanticSearchToolOutputSchema,
} from "../tool-schemas/semantic-search.ts";

export const semanticSearchToolDefinition = toolDefinition({
  name: "semantic_search",
  description:
    'Find rows in the user\'s library by meaning and by words at once: résumés, jobs, experiences and their bullets, projects, education, skill groups, summaries, talks, notes, cover letters and application answers. Write the query in plain language ("times I led a migration"). Returns ids and titles, best first; read a row in full with query_collection.',
  inputSchema: semanticSearchToolInputSchema,
  outputSchema: semanticSearchToolOutputSchema,
  metadata: { title: "Search library", annotations: { readOnlyHint: true } },
});
