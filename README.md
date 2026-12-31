# @net-benchmark/freelens-extension

Find what is wrong with the routes of a Kubernetes cluster from
[Freelens](https://freelens.app), with
[net-benchmark](https://github.com/net-benchmark/net-benchmark).

## What it does

- **All Ingresses at a glance.** The **net-benchmark** page in the cluster menu
  checks every route: status, typical latency, TLS version, and the days left
  on each certificate, the first to expire on top.
- **One route in detail.** The details of an Ingress show the latency, the time
  to connect, the certificate, the old TLS versions the server still accepts,
  and the missing security headers.
- **Is the right certificate served?** One click compares the certificate the
  server sends with the one in its Kubernetes Secret.
- **Yours to keep.** Each result has the net-benchmark command behind it, to run
  again in a terminal or in CI, and a report in CSV, Excel and JSON.

The checks are plain GET requests and TLS handshakes, sent from your computer
and not from inside the cluster. Nothing is changed in the cluster. A Secret is
read only when you compare its certificate, and its private key is not used.

## Requirements

- Freelens 2.2 or newer
- net-benchmark 0.6.3 or newer: `pipx install net-benchmark`

The extension finds net-benchmark on `PATH` and where pipx, uv and Homebrew
install it. For a virtual environment, set the full path in **Preferences**.

## Roadmap

Each version answers one question. Everything below uses what the net-benchmark
CLI can already do.

| Version | Question                | Feature                                                                    | Status  |
| ------- | ----------------------- | -------------------------------------------------------------------------- | ------- |
| 0.2.0   | What is wrong?          | All Ingresses, TLS and certificates, commands and reports                  | Done    |
| 0.3.0   | Is it ready?            | Pass or fail limits for status, latency and text in the page               | Planned |
| 0.3.0   | Is it ready?            | Test a new load balancer before the DNS switch                             | Planned |
| 0.3.0   | Is it ready?            | Requests with your own headers, GET or HEAD                                | Planned |
| 0.3.0   | Is it ready?            | Services of type LoadBalancer, for applications without an Ingress         | Planned |
| 0.4.0   | How much can it take?   | Load test with a live chart, safe limits, a confirmation and a Stop button | Planned |
| 0.5.0   | Application or network? | The same test from inside the cluster, next to the one from your computer  | Planned |
| 0.5.0   | Application or network? | Response time of the cluster's own DNS                                     | Planned |

## Contributing

Contributions are welcome, and the planned features above are a good place to
start. Open an issue first, so that two people do not build the same one. A
problem with your ingress controller or your cluster is just as useful to
report.

The extension runs the net-benchmark CLI and reads its JSON export. It has no
measurement code of its own; a new metric belongs in the
[CLI](https://github.com/net-benchmark/net-benchmark) first.

Node.js 24 and pnpm 12 are needed; `mise install` gets both.

```bash
pnpm install
pnpm type:check
pnpm lint:check
pnpm test:unit
pnpm pack:dev   # builds a .tgz to install on the Extensions page of Freelens
```

`src/main` runs in Node and starts the CLI. `src/renderer` has no Node and asks
main over IPC. The build and test setup comes from
[freelens-example-extension](https://github.com/freelensapp/freelens-example-extension),
whose `AGENTS.md` explains it.

## License

MIT
