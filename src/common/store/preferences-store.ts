import { Common } from "@freelensapp/extensions";
import { observable } from "mobx";

export interface NetBenchmarkPreferencesModel {
  /** Full path of the net-benchmark executable. Empty means: look for it. */
  cliPath: string;
}

export class NetBenchmarkPreferencesStore extends Common.Store.ExtensionStore<NetBenchmarkPreferencesModel> {
  @observable accessor cliPath = "";

  constructor() {
    super({
      configName: "net-benchmark-preferences-store",
      defaults: { cliPath: "" },
    });
  }

  fromStore({ cliPath }: Partial<NetBenchmarkPreferencesModel>): void {
    this.cliPath = cliPath ?? "";
  }

  toJSON(): NetBenchmarkPreferencesModel {
    return { cliPath: this.cliPath };
  }
}
