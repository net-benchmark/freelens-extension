import { Renderer } from "@freelensapp/extensions";
import { NetBenchmarkPreferencesStore } from "../common/store";
import { NetBenchmarkIpc } from "./benchmark-ipc";
import { IngressBenchmark } from "./details/ingress-benchmark";
import { CliPathHint, CliPathInput } from "./preferences/cli-path-preference";

export default class NetBenchmarkRenderer extends Renderer.LensExtension {
  async onActivate() {
    NetBenchmarkIpc.createInstance(this);
    await NetBenchmarkPreferencesStore.getInstanceOrCreate<NetBenchmarkPreferencesStore>().loadExtension(this);
  }

  appPreferences = [
    {
      title: "net-benchmark executable",
      components: {
        Input: () => <CliPathInput />,
        Hint: () => <CliPathHint />,
      },
    },
  ];

  kubeObjectDetailItems = [
    Renderer.K8sApi.detailsFor(Renderer.K8sApi.Ingress, {
      priority: 10,
      Details: IngressBenchmark,
    }),
  ];
}
