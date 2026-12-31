import { Main } from "@freelensapp/extensions";
import { app, dialog, shell } from "electron";
import {
  CANCEL_CHECK_CHANNEL,
  COMPARE_CERTIFICATE_CHANNEL,
  RUN_CHECK_CHANNEL,
  SAVE_REPORT_CHANNEL,
} from "../common/benchmark";
import { NetBenchmarkPreferencesStore } from "../common/store";
import { CheckRunner } from "./check-runner";
import { findCli } from "./find-cli";
import { ReportFiles } from "./report-files";

import type { CheckRequest, CompareCertificateRequest, Result } from "../common/benchmark";

class NetBenchmarkIpc extends Main.Ipc {}

/** `null` when the user closes the dialog. */
async function saveReport(files: ReportFiles, id: string): Promise<Result<string | null>> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: "Choose where to save the net-benchmark report",
    buttonLabel: "Save here",
    properties: ["openDirectory", "createDirectory"],
  });

  if (canceled || !filePaths[0]) {
    return { ok: true, value: null };
  }

  try {
    const folder = await files.save(id, filePaths[0]);

    shell.showItemInFolder(folder);

    return { ok: true, value: folder };
  } catch (error) {
    return { ok: false, error: (error as Error).message };
  }
}

export default class NetBenchmarkMain extends Main.LensExtension {
  private runner?: CheckRunner;
  private files?: ReportFiles;
  private readonly onQuit = () => this.onDeactivate();

  async onActivate() {
    const preferences = NetBenchmarkPreferencesStore.getInstanceOrCreate<NetBenchmarkPreferencesStore>();

    await preferences.loadExtension(this);

    const files = new ReportFiles();
    // The path of the executable is read here and never taken from a request,
    // so the renderer cannot choose the program that runs.
    const runner = new CheckRunner({ files, findCli: () => findCli({ configuredPath: preferences.cliPath }) });
    const ipc = NetBenchmarkIpc.createInstance(this);

    this.files = files;
    this.runner = runner;
    // The host does not deactivate its extensions when it quits.
    app.once("will-quit", this.onQuit);
    ipc.handle(RUN_CHECK_CHANNEL, (_event, request: CheckRequest) => runner.run(request));
    ipc.handle(CANCEL_CHECK_CHANNEL, (_event, request: CheckRequest) => runner.cancel(request));
    ipc.handle(COMPARE_CERTIFICATE_CHANNEL, (_event, request: CompareCertificateRequest) =>
      runner.compareCertificate(request),
    );
    ipc.handle(SAVE_REPORT_CHANNEL, (_event, id: string) => saveReport(files, id));
  }

  onDeactivate() {
    app.off("will-quit", this.onQuit);
    this.runner?.dispose();
    this.files?.dispose();
    this.runner = undefined;
    this.files = undefined;
  }
}
