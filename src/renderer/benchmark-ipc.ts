import { Renderer } from "@freelensapp/extensions";
import { RUN_BENCHMARK_CHANNEL } from "../common/benchmark";

import type { BenchmarkRequest, BenchmarkResult } from "../common/benchmark";

export class NetBenchmarkIpc extends Renderer.Ipc {}

export function runBenchmark(request: BenchmarkRequest): Promise<BenchmarkResult> {
  return NetBenchmarkIpc.getInstance().invoke(RUN_BENCHMARK_CHANNEL, request);
}
