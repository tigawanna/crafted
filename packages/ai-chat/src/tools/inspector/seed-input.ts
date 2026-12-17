/**
 * A starting JSON value for the inspector's run form, from a tool's input
 * JSON Schema: required fields only, each filled with its default, first
 * enum value or a type-shaped placeholder.
 */
import type { ToolJsonSchema } from "./tool-info.ts";

const MAX_DEPTH = 4;

function firstType({ schema }: { schema: ToolJsonSchema }) {
  const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
  if (type) return type;
  if (schema.properties) return "object";
  return undefined;
}

function seedValue({ schema, depth }: { schema: ToolJsonSchema; depth: number }): unknown {
  if (schema.default !== undefined) return schema.default;
  if (schema.const !== undefined) return schema.const;
  if (schema.enum?.length) return schema.enum[0];
  const variant = schema.anyOf?.[0] ?? schema.oneOf?.[0];
  if (variant) return seedValue({ schema: variant, depth });
  switch (firstType({ schema })) {
    case "string":
      return "";
    case "number":
    case "integer":
      return schema.minimum ?? 0;
    case "boolean":
      return false;
    case "array":
      return [];
    case "null":
      return null;
    case "object": {
      if (depth >= MAX_DEPTH) return {};
      const out: Record<string, unknown> = {};
      const required = new Set(schema.required ?? []);
      for (const [key, property] of Object.entries(schema.properties ?? {})) {
        if (required.has(key)) out[key] = seedValue({ schema: property, depth: depth + 1 });
      }
      return out;
    }
    default:
      return null;
  }
}

export function seedToolInput({ schema }: { schema: ToolJsonSchema | null }) {
  const value = schema ? seedValue({ schema, depth: 0 }) : {};
  return JSON.stringify(value ?? {}, null, 2);
}
