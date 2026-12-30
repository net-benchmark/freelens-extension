# @net-benchmark/freelens-extension

Benchmark the routes of an Ingress from [Freelens](https://freelens.app), with
[net-benchmark](https://github.com/net-benchmark/net-benchmark).

The extension adds a **net-benchmark** section to the details of an Ingress.
Choose a route and run it: the section shows the responses, the status codes,
the latency, the time to first byte and the DNS, TCP and TLS times.

It sends 10 GET requests, one after the other, from your computer and not from
inside the cluster.

## Requirements

- Freelens 2.2 or newer
- net-benchmark 0.6.1 or newer: `pipx install net-benchmark`

The extension finds net-benchmark on `PATH` and where pipx and Homebrew install
it. For a virtual environment, set the full path in **Preferences**.

## Development

Node.js 24 and pnpm 12 are needed; `mise install` gets both.

```bash
pnpm install
pnpm type:check
pnpm lint:check
pnpm test:unit
pnpm pack:dev   # builds a .tgz to install on the Extensions page of Freelens
```

The extension runs the net-benchmark CLI and reads its JSON export. It has no
measurement code of its own; a new metric belongs in the CLI first.

`src/main` runs in Node and starts the CLI. `src/renderer` has no Node and asks
main over IPC. The build and test setup comes from
[freelens-example-extension](https://github.com/freelensapp/freelens-example-extension),
whose `AGENTS.md` explains it.

## License

MIT
