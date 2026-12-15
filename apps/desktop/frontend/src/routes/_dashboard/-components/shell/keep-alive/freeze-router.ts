/* A view of the router whose state stores stop updating while a tab is hidden.
   Relies on TanStack Router internals (`router.stores`: `matches`,
   `getMatchStore`, `byRoute`), checked against router-core 1.171. */
import type { AnyRouter } from "@tanstack/react-router";

type Readable = { get: () => unknown };

const UNSEEN = Symbol("unseen");

/** A store that reads through while `isLive()` and repeats its last value otherwise. */
function freezeStore<T extends Readable>({ store, isLive }: { store: T; isLive: () => boolean }) {
  let last: unknown = UNSEEN;
  const get = () => {
    if (isLive() || last === UNSEEN) last = store.get();
    return last;
  };
  return new Proxy(store, {
    get(target, prop) {
      if (prop === "get") return get;
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

function isReadable(value: unknown): value is Readable {
  return (
    typeof value === "object" &&
    value !== null &&
    "get" in value &&
    typeof (value as { get: unknown }).get === "function"
  );
}

/**
 * `router` with its state stores frozen while `isLive()` is false. Everything
 * else (navigate, options, history) is the real router.
 */
export function freezeRouter({ router, isLive }: { router: AnyRouter; isLive: () => boolean }) {
  const stores = router.stores;
  const frozen = new Map<PropertyKey, unknown>();
  const matchStores = new Map<string, Readable>();
  const matchStore = (routeId: string) => {
    let store = matchStores.get(routeId);
    if (!store) {
      store = freezeStore({ store: stores.getMatchStore(routeId), isLive });
      matchStores.set(routeId, store);
    }
    return store;
  };
  const byRoute = new Proxy(stores.byRoute, {
    get(target, prop) {
      if (prop === "get") {
        return (routeId: string) => (target.has(routeId) ? matchStore(routeId) : undefined);
      }
      const value: unknown = Reflect.get(target, prop, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const storesView = new Proxy(stores, {
    get(target, prop) {
      if (prop === "getMatchStore") return matchStore;
      if (prop === "byRoute") return byRoute;
      if (frozen.has(prop)) return frozen.get(prop);
      const value: unknown = Reflect.get(target, prop, target);
      if (isReadable(value)) {
        const store = freezeStore({ store: value, isLive });
        frozen.set(prop, store);
        return store;
      }
      if (typeof value === "function") {
        const bound: unknown = value.bind(target);
        frozen.set(prop, bound);
        return bound;
      }
      return value;
    },
  });
  // Methods are bound once so their identity is stable across renders.
  const bound = new Map<PropertyKey, unknown>();
  return new Proxy(router, {
    get(target, prop) {
      if (prop === "stores") return storesView;
      const value: unknown = Reflect.get(target, prop, target);
      if (typeof value !== "function") return value;
      if (!bound.has(prop)) bound.set(prop, value.bind(target));
      return bound.get(prop);
    },
  });
}
