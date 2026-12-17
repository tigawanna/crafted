/**
 * Flattens a tool's input JSON Schema into its fields (`a`, `a.b`, `list[]`)
 * so the hint rules can look at each one.
 */
import type { ToolJsonSchema } from "./tool-info.ts";

export type SchemaField = {
  path: string;
  schema: ToolJsonSchema;
  required: boolean;
};

const MAX_DEPTH = 4;

function typeOf({ schema }: { schema: ToolJsonSchema }) {
  return Array.isArray(schema.type) ? schema.type.find((type) => type !== "null") : schema.type;
}

function walk({
  schema,
  prefix,
  depth,
  out,
}: {
  schema: ToolJsonSchema;
  prefix: string;
  depth: number;
  out: SchemaField[];
}) {
  if (depth > MAX_DEPTH) return;
  const required = new Set(schema.required ?? []);
  for (const [key, property] of Object.entries(schema.properties ?? {})) {
    const path = prefix ? `${prefix}.${key}` : key;
    const variant = property.anyOf?.find((option) => typeOf({ schema: option }) !== "null");
    const field = variant ? { ...variant, description: property.description } : property;
    out.push({ path, schema: field, required: required.has(key) });
    if (typeOf({ schema: field }) === "object") {
      walk({ schema: field, prefix: path, depth: depth + 1, out });
    }
    const items = Array.isArray(field.items) ? field.items[0] : field.items;
    if (items && typeOf({ schema: items }) === "object") {
      walk({ schema: items, prefix: `${path}[]`, depth: depth + 1, out });
    }
  }
}

export function schemaFields({ schema }: { schema: ToolJsonSchema | null }): SchemaField[] {
  const out: SchemaField[] = [];
  if (schema) walk({ schema, prefix: "", depth: 0, out });
  return out;
}

export function fieldType({ field }: { field: SchemaField }) {
  return typeOf({ schema: field.schema });
}
