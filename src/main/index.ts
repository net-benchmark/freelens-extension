import { Main } from "@freelensapp/extensions";
import { RUN_BENCHMARK_CHANNEL } from "../common/benchmark";
import { NetBenchmarkPreferencesStore } from "../common/store";
import { BenchmarkRunner } from "./benchmark-runner";
import { findCli } from "./find-cli";

import type { BenchmarkRequest } from "../common/benchmark";

class NetBenchmarkIpc extends Main.Ipc {}

export default class NetBenchmarkMain extends Main.LensExtension {
  private runner?: BenchmarkRunner;

  async onActivate() {
    const preferences = NetBenchmarkPreferencesStore.getInstanceOrCreate<NetBenchmarkPreferencesStore>();

    await preferences.loadExtension(this);

    // The path of the executable is read here and never taken from the
    // request, so the renderer cannot choose the program that runs.
    const runner = new BenchmarkRunner({ findCli: () => findCli({ configuredPath: preferences.cliPath }) });

    this.runner = runner;
    NetBenchmarkIpc.createInstance(this).handle(RUN_BENCHMARK_CHANNEL, (_event, request: BenchmarkRequest) =>
      runner.run(request),
    );
  }

  onDeactivate() {
    this.runner?.dispose();
    this.runner = undefined;
  }
}
