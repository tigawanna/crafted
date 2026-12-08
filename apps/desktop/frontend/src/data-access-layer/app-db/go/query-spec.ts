/* Translates TanStack DB loadSubset options into a Go store query, so on-demand
   collections read only what a live query needs straight from SQLite. */
import type { LoadSubsetOptions } from "@tanstack/db";
import { parseOrderByExpression, parseWhereExpression } from "@tanstack/db";
import { FilterOp } from "../../../../bindings/github.com/tigawanna/locally-first/packages/event-sourced-go/models";
import type { StoreFilter, StoreQuery } from "./store-client";

class Untranslatable extends Error {}

function field(path: unknown): string {
  if (!Array.isArray(path) || path.length === 0) throw new Untranslatable("not a field");
  return path.map(String).join(".");
}

function compare(op: FilterOp) {
  return (path: unknown, value: unknown): StoreFilter => ({ field: field(path), op, value });
}

const handlers = {
  eq: compare(FilterOp.OpEq),
  gt: compare(FilterOp.OpGt),
  gte: compare(FilterOp.OpGte),
  lt: compare(FilterOp.OpLt),
  lte: compare(FilterOp.OpLte),
  like: compare(FilterOp.OpLike),
  ilike: compare(FilterOp.OpILike),
  in: (path: unknown, values: unknown): StoreFilter => {
    if (!Array.isArray(values)) throw new Untranslatable("in without a list");
    return { field: field(path), op: FilterOp.OpIn, value: values };
  },
  isNull: (path: unknown): StoreFilter => ({
    field: field(path),
    op: FilterOp.OpIsNull,
    value: true,
  }),
  isUndefined: (path: unknown): StoreFilter => ({
    field: field(path),
    op: FilterOp.OpIsNull,
    value: true,
  }),
  and: (...filters: StoreFilter[]): StoreFilter => ({ and: filters }),
  or: (...filters: StoreFilter[]): StoreFilter => ({ or: filters }),
  not: (filter: StoreFilter): StoreFilter => ({ not: filter }),
};

export type TranslatedQuery = {
  query: StoreQuery;
  /** False when part of the request could not be expressed; the Go side then returns a superset. */
  exact: boolean;
};

/**
 * Builds the Go query for a loadSubset request. Anything untranslatable widens
 * the query (drop the filter, or the limit) rather than failing: TanStack DB
 * still filters and sorts in JS, so a superset is always correct.
 */
export function toStoreQuery({ options }: { options: LoadSubsetOptions }): TranslatedQuery {
  let exact = true;
  const query: StoreQuery = {};
  try {
    query.where = parseWhereExpression<StoreFilter>(options.where, {
      handlers,
      onUnknownOperator: () => {
        throw new Untranslatable("unknown operator");
      },
    });
  } catch {
    exact = false;
    query.where = null;
  }

  const order = parseOrderByExpression(options.orderBy);
  const localeSort = order.some((term) => term.stringSort === "locale");
  try {
    query.orderBy = order.map((term) => ({
      field: field(term.field),
      desc: term.direction === "desc",
      nulls: term.nulls,
    }));
  } catch {
    exact = false;
    query.orderBy = [];
  }

  // A limit is only safe when the filter and order are exactly what the query asked for.
  const pageable = exact && !localeSort && !options.cursor;
  if (pageable && options.limit) query.limit = options.limit;
  if (pageable && options.offset) query.offset = options.offset;
  if (!pageable && (options.limit || options.offset)) exact = false;
  return { query, exact };
}
