import { Renderer } from "@freelensapp/extensions";
import { NetBenchmarkPreferencesStore } from "../common/store";
import { NetBenchmarkIpc } from "./check-ipc";
import { IngressBenchmark } from "./details/ingress-benchmark";
import { RoutesPage } from "./pages/routes-page";
import { CliPathHint, CliPathInput } from "./preferences/cli-path-preference";

const {
  Component: { Icon },
} = Renderer;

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

  clusterPages = [{ id: "routes", components: { Page: () => <RoutesPage /> } }];

  clusterPageMenus = [
    {
      id: "routes",
      title: "net-benchmark",
      target: { pageId: "routes" },
      components: {
        Icon: (props: Renderer.Component.IconProps) => <Icon {...props} material="speed" />,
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
