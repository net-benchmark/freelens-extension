// Minimal stub of `@freelensapp/extensions` for unit tests.
//
// The published package reads `Common`, `Main` and `Renderer` off
// `globalThis.FreelensExtensionApi`, which only the Freelens host sets, so
// importing it in a Vitest process throws. `vitest.config.ts` aliases the
// import to this file. The tests are still type-checked against the real
// declaration. Extend the stub as the tests need more of the host API.
import { createElement, type ReactNode } from "react";

class ExtensionStore<M extends object> {
  constructor(_params: { configName: string; defaults: M }) {}
}

type ButtonProps = { label: string; disabled?: boolean; onClick?: () => void };

export const Renderer = {
  Component: {
    Button: ({ label, disabled, onClick }: ButtonProps) => createElement("button", { disabled, onClick }, label),
    Checkbox: ({ label }: { label: string }) => createElement("label", null, label),
    CopyToClipboardIcon: () => null,
    DrawerItem: ({ name, children }: { name: string; children: ReactNode }) =>
      createElement("div", null, name, " ", children),
    DrawerTitle: ({ children }: { children: ReactNode }) => createElement("h2", null, children),
    Select: ({ value }: { value: string }) => createElement("output", null, value),
  },
  K8sApi: {
    computeRouteDeclarations: ({ routes }: { routes: unknown[] }) => routes,
    secretsApi: { get: async () => null },
  },
};

export const Common = {
  Store: { ExtensionStore },
};
