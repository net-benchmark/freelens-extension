import { reaction, runInAction } from "mobx";
import { describe, expect, it } from "vitest";
import { NetBenchmarkPreferencesStore } from "./preferences-store";

describe("NetBenchmarkPreferencesStore", () => {
  it("starts without a path and accepts a saved model without one", () => {
    const store = new NetBenchmarkPreferencesStore();

    expect(store.toJSON()).toEqual({ cliPath: "" });
    store.fromStore({});
    expect(store.toJSON()).toEqual({ cliPath: "" });
  });

  it("changes toJSON() when the path changes, as the host's reaction needs to save it", () => {
    const store = new NetBenchmarkPreferencesStore();
    const saved: unknown[] = [];
    const dispose = reaction(
      () => store.toJSON(),
      (model) => saved.push(structuredClone(model)),
    );

    runInAction(() => {
      store.cliPath = "/opt/net-benchmark";
    });
    dispose();

    expect(saved).toEqual([{ cliPath: "/opt/net-benchmark" }]);
  });
});
