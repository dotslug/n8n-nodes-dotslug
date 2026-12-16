# n8n-nodes-dotslug

Official n8n community node for **[Dotslug](https://dotslug.com)** — instant domain and username availability for humans and AI agents.

Check 30 curated TLDs (plus any valid ICANN TLD), neutral annual-renewal / first-year / 3-year quotes from 7 registrars (zero affiliate links), and 30 developer, creator, and social handles inside n8n workflows and AI Agent tool chains. Every result keeps Dotslug's honest 3-state verdict: `available`, `taken`, or `uncertain`.

## Installation

### From GitHub (available now)

```bash
git clone https://github.com/dotslug/n8n-nodes-dotslug.git
cd n8n-nodes-dotslug
npm install
npm run build
```

Link or copy the built package into your n8n custom extensions directory (for example `~/.n8n/custom`) and restart n8n.

### In n8n Community Nodes (pending npm publish)

Once `n8n-nodes-dotslug` is published on npm:

1. Open **Settings → Community Nodes** in your n8n instance.
2. Select **Install a community node**.
3. Enter `n8n-nodes-dotslug` and confirm installation.

## Credentials (optional)

The node works anonymously for Core checks (15 units per 24h per IP, batches of up to 3 names). For larger batches, Extended presets, or Deep Social, create a **Dotslug API** (`dotslugApi`) credential:

1. Sign in at [dotslug.com/account](https://dotslug.com/account) and create a key (`dsl_live_...`). Free keys include 100 non-expiring signup units.
2. Paste the key into the **API Key** field.
3. Click **Test** — n8n runs one cached `.com` lookup with handle checks disabled (at most 1 unit).

## Operations

All operations call `POST https://dotslug.com/api/v1/check` ([OpenAPI 3.1](https://dotslug.com/openapi.json)).

| Operation | What it returns |
| --- | --- |
| **Check Name** | Domains + handles for one candidate name |
| **Check Domains** | Domain availability with registrar quotes (`firstYearUsd`, `renewalUsd`, direct `buyUrl`) |
| **Check Handles** | Handle availability across the selected platforms with `profileUrl` |
| **Check Batch** | Up to 50 names in parallel; optionally one n8n item per name |

Options:

- **TLD Preset**: `core` (10), `brand`, `tech`, `creator`, `all` (30), or a custom TLD list.
- **Handle Preset**: default (`github`, `x`, `npm`, `pypi`), `core`, `dev`, `creator`, `social`, `all` (26 standard platforms, or all 30 when **Deep Social** is enabled), custom, or none.
- **Deep Social**: Instagram, LinkedIn, Reddit, and Product Hunt checks (prepaid credits).
- **Force Refresh**: bypass cache.

Each output item includes a `usage` object (`plan`, `remaining`, `unitsCharged`) read from the `X-Dotslug-*` response headers. HTTP `401` / `402` / `429` errors surface Dotslug's `message`, `agentHint`, and upgrade/account links.

### Unit metering

Core (≤10 TLDs, ≤8 non-deep handles) = 1 unit per name · Extended (>10 TLDs, >8 handles, or Force Refresh) = 2 units · Deep Social = 3 units (4 combined with Extended). Checks where every target returns `uncertain` charge 0 units. See [pricing](https://dotslug.com/pricing).

## Ready-to-import workflows

Import from [`workflows/`](workflows/) via **Workflows → Import from File**:

- [`bulk-domain-brand-screening.json`](workflows/bulk-domain-brand-screening.json) — Screen a list of candidate names, rank them by available domains and free handles, and surface the cheapest 3-year registrar total with a direct buy link.
- [`brand-handle-squatting-monitor.json`](workflows/brand-handle-squatting-monitor.json) — Daily check of your brand and lookalike variants across 26 standard handle platforms (`handlePreset: "all"` without `deepSocial`; enable **Deep Social** in Options for all 30 platforms with prepaid credits) and core TLDs; emits only targets that flipped from `available` to `taken` since the last run.

## Resources

- Dotslug: https://dotslug.com
- API & MCP docs: https://dotslug.com/docs
- Remote MCP server: https://dotslug.com/mcp-server
- CLI, MCP manifest, and Agent Skill: https://github.com/dotslug/dotslug
- Support: support@dotslug.com

## License

[MIT](LICENSE)
