import { Renderer } from "@freelensapp/extensions";
import { observer } from "mobx-react";
import { NetBenchmarkPreferencesStore } from "../../common/store";

const {
  Component: { Input },
} = Renderer;

export const CliPathInput = observer(() => {
  const preferences = NetBenchmarkPreferencesStore.getInstanceOrCreate<NetBenchmarkPreferencesStore>();

  return (
    <Input
      theme="round-black"
      placeholder="Found automatically"
      value={preferences.cliPath}
      onChange={(value) => {
        preferences.cliPath = value;
      }}
    />
  );
});

export const CliPathHint = () => (
  <span>
    Full path of the net-benchmark executable. Leave it empty to use the one on PATH, or the one that pipx or Homebrew
    installed. Set it when net-benchmark is in a virtual environment.
  </span>
);
