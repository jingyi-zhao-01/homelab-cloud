# Repository Overview

This repository is the control plane for a personal experimental cloud. It
grew from a k3s homelab into a reusable service onboarding path for workloads
that need real deployment, secrets, observability, and runtime feedback.

## Why This Exists

I use AI to generate and iterate on a lot of service code, but local success is
not enough once a service needs external integrations, private cluster access,
runtime secrets, worker capacity, or post-deploy checks.

This platform gives those services a shared runtime layer. App repositories can
stay focused on service behavior, while `homelab-cloud` owns the repeatable
parts of getting a workload live:

- expose the service through the right private or public entrypoint
- deploy a Helm release into the correct k3s namespace
- provision cloud resources and dashboards through Terraform
- distribute runtime secrets through AWS SSM and External Secrets
- attach low-cost worker capacity when experiments need it
- feed workflow, runtime, and incident signals back into the operator loop

## Onboarding Contract

Each onboarded workload follows the same rough contract:

| Surface | Purpose |
|---|---|
| Helm chart | Runtime shape, services, probes, scheduling, and ExternalSecret wiring |
| Terraform entrypoint | Managed databases, queues, dashboards, SSM parameters, and other cloud resources |
| Secret map | Explicit handoff from provisioned resources to Kubernetes runtime configuration |
| Deploy workflow | GitHub Actions entrypoint for build, private cluster access, Helm deploy, and rollout checks |
| Observability surface | Dashboards, logs, metrics, notifications, or incident notes that close the feedback loop |

## Onboarded Workloads

| Project | Runtime shape | What it proves |
|---|---|---|
| `flashsales` | k3s namespace with user, product, order, order-worker, and optional database proxy services | Experimental load-test playground for onboarding, autoscaling, async terminalization, Redis admission control, Kafka terminalization, and Grafana-backed runtime analysis. It is not intended to serve a real business use case. |
| `strategy-tester` | Scheduled ingestion workload driven by CronJobs | Options-data ingestion can reuse the same deploy, External Secrets, worker placement, and dashboard provisioning path as larger services. |
| `leetcode-intelligence` | k3s intelligence API and background workers, plus Vercel client deployment | A stateful personal AI workflow can keep core services on the private cluster while exposing the client through Vercel. |
| `chatgpt-mcp-hello` | Public remote MCP service exposed through Cloudflare Tunnel | Selected in-cluster MCP tools can be reached through public HTTPS without opening the k3s control plane or worker nodes directly. |
| `control-plane-triage-agent` | Long-running k3s control-plane agent | Failed workflows can feed logs, Kubernetes diagnostics, OpenHands analysis, and Discord summaries back into the operator loop. |
| `node-disk-janitor` | Privileged DaemonSet on cluster nodes | Node disk pressure, stale jobs, empty namespaces, and Tailscale/k3s health can be handled as a reusable cluster utility. |
| `control-plane-status` | Vercel-only read-only status UI | Operational state can be published outside the k3s runtime boundary. |

## Shared Shape

- Helm charts live under `charts/` and are deployed independently per workload.
- Workload-owned app source lives in `application/` submodules when the service is developed outside the platform repo.
- Terraform in `terraform/` provisions managed state, cloud dependencies, dashboards, secret handoff paths, and AWS Spot worker capacity.
- AWS SSM Parameter Store is the handoff point between Terraform and Kubernetes; External Secrets materializes namespace-local runtime secrets.
- Tailscale is the private path for k3s API access, node registration, operator devices, and GitHub Actions deploy jobs.
- Cloudflare Tunnel is used only for selected public HTTPS entrypoints.

## Conventions

| Area | Convention |
|---|---|
| Image tags | `values.yaml` is the source of truth for deployed image references |
| Chart versioning | Helm chart version changes should stay separate from image tag changes unless both are intentional |
| Deploy scope | Workloads deploy independently and should not trigger unrelated releases |
| Runtime boundary | Public HTTPS entrypoints should not become the cluster admin path |
| Secret handoff | Runtime credentials should flow through SSM and External Secrets instead of chart values |
| State boundary | Durable state should live in managed services or remote Terraform state, not disposable nodes |

## Related Pages

- [Infrastructure](infrastructure.md)
- [Strategy tester workload](strategy-tester.md)
- [Operations and tooling](operations.md)

Back to [README](../README.md).
