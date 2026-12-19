/* The collection and model selects, plus Purge for the chosen model. The
   model list comes from Go with counts; the active model is marked. */
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  embeddingCountsQueryOptions,
  storedVectorModelsQueryOptions,
} from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { PurgeModelButton } from "./PurgeModelButton";

/** Radix Select can't hold "", so "all" stands for "no filter". */
const ALL = "all";

export function VectorFilters({
  collection,
  model,
  onCollectionChange,
  onModelChange,
}: {
  collection: string;
  model: string;
  onCollectionChange: (next: { value: string }) => void;
  onModelChange: (next: { value: string }) => void;
}) {
  const collections = useQuery(embeddingCountsQueryOptions).data ?? [];
  const models = useQuery(storedVectorModelsQueryOptions).data ?? [];
  const chosen = models.find((item) => item.model === model);
  return (
    <>
      <Select
        value={collection || ALL}
        onValueChange={(value) => onCollectionChange({ value: value === ALL ? "" : value })}
      >
        <SelectTrigger className="w-48" data-test="embeddings-filter-collection">
          <SelectValue placeholder="All collections" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All collections</SelectItem>
          {collections.map((item) => (
            <SelectItem key={item.collection} value={item.collection}>
              {item.label} ({item.embedded})
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={model || ALL}
        onValueChange={(value) => onModelChange({ value: value === ALL ? "" : value })}
      >
        <SelectTrigger className="w-64" data-test="embeddings-filter-model">
          <SelectValue placeholder="All models" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All models</SelectItem>
          {models.map((item) => (
            <SelectItem key={item.model} value={item.model}>
              {item.model} ({item.rows}){item.active ? " · active" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {chosen ? (
        <PurgeModelButton model={chosen} onPurged={() => onModelChange({ value: "" })} />
      ) : null}
    </>
  );
}
