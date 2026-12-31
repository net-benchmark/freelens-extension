import { Renderer } from "@freelensapp/extensions";
import {
  CANCEL_CHECK_CHANNEL,
  COMPARE_CERTIFICATE_CHANNEL,
  RUN_CHECK_CHANNEL,
  SAVE_REPORT_CHANNEL,
} from "../common/benchmark";

import type {
  CertificateComparison,
  CheckReport,
  CheckRequest,
  CompareCertificateRequest,
  Result,
} from "../common/benchmark";

export class NetBenchmarkIpc extends Renderer.Ipc {}

/** Main answers with a `Result`; a rejection is a failure of IPC itself. */
async function invoke<T>(channel: string, argument: unknown): Promise<Result<T>> {
  try {
    return await NetBenchmarkIpc.getInstance().invoke(channel, argument);
  } catch (error) {
    return { ok: false, error: String(error) };
  }
}

export const runCheck = (request: CheckRequest) => invoke<CheckReport>(RUN_CHECK_CHANNEL, request);

export async function cancelCheck(request: CheckRequest): Promise<void> {
  await invoke(CANCEL_CHECK_CHANNEL, request);
}

export const compareCertificate = (request: CompareCertificateRequest) =>
  invoke<CertificateComparison>(COMPARE_CERTIFICATE_CHANNEL, request);

/** The folder of the report, or `null` when the user closed the dialog. */
export const saveReport = (id: string) => invoke<string | null>(SAVE_REPORT_CHANNEL, id);
