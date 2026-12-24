# iSunCloud Official

iSunCloud is a decentralized cloud infrastructure visualization platform. It provides a real-time, 3D interactive dashboard to view the global distribution of iSunCloud nodes, their resource contributions (FLOPS, Storage, RAM), and operational status.

## Network explorer

Open [the explorer](https://isuncloud.com/explorer) to compare compute, storage and memory by region. Select a card to center its location and hold the view. Drag or use the arrow keys to rotate, pinch or press `+` and `-` to zoom, and press `Home` to reset the view. The dashboard labels simulated and unlocated records. Check resource availability separately before scheduling work.

The homepage and explorer each request a single regional summary every five seconds while visible. Updates pause in background tabs. A shared WebGL 2 renderer draws the graticule and 59,443 land points in two calls per frame. Rotation stops when the user requests reduced motion. The Canvas 2D fallback supports manual navigation if WebGL is unavailable.

## Technical white paper

The downloads page (`/downloads#whitepaper`) offers the current interface language first. All editions are also available directly.

[English](public/whitepapers/iSunCloud-Technical-Whitepaper-en.pdf) · [繁體中文](public/whitepapers/iSunCloud-Technical-Whitepaper-zh-TW.pdf) · [简体中文](public/whitepapers/iSunCloud-Technical-Whitepaper-zh-CN.pdf) · [日本語](public/whitepapers/iSunCloud-Technical-Whitepaper-ja.pdf) · [한국어](public/whitepapers/iSunCloud-Technical-Whitepaper-ko.pdf)

To verify the five download links, response types, PDF contents and cover files against a running local build, run `node scripts/check_whitepapers.mjs http://127.0.0.1:3000`. The matching sources live under `tools/whitepaper` in the iSunCloud documentation repository.

## Build and verify

Use Node.js 24 and npm for the following commands. The tests run TypeScript directly with Node's built-in module hooks. The committed npm lockfile pins both application and development dependencies.

```sh
npm ci --ignore-scripts
npm test
npm audit
npm audit --omit=dev
npm run build
npm exec -- next start -H 127.0.0.1 -p 3000
```

In another terminal, run the browser checks against that local build. They use the installed Chrome browser, or the executable selected by `CHROME_PATH`.

```sh
npm run test:globe -- http://127.0.0.1:3000
node scripts/check_whitepapers.mjs http://127.0.0.1:3000
```

The API tests use a temporary directory, generated credentials and a local model stub. The browser checks inject synthetic regional totals and verify WebGL output, selection, zoom, reduced motion, hidden tabs, navigation and the Canvas fallback. If the land artwork changes, regenerate `src/data/world_mask.json` with `node scripts/extract_dots.mjs` and review the dot count. The source is `public/world_dots.svg`.

## Deployment and upgrades

Run the application as an unprivileged service behind a TLS reverse proxy. Forward the original `Host` and keep the request-specific content security policy together with its HTML response. Do not cache nonce-bearing HTML across requests. The deployment helper in `shell/auto_redeploy.sh` uses a fast-forward update and installs the locked dependencies.

Keep secrets in the service's runtime environment. Never expose them through `NEXT_PUBLIC_` variables or put a shared registration token in a distributed client.

| Server setting | Purpose |
| --- | --- |
| `ISUNCLOUD_NODE_TOKEN` | Required to write heartbeats. Use a random secret of at least 32 characters shared only with the trusted registration service. Configure both sides before upgrading. |
| `ISUNCLOUD_SIMULATE_NODES` | Set to `false` to exclude simulated records. The default preserves the existing demonstration mode. |
| `GOOGLE_API_KEY` | Enables AI reports. With no key configured, the rest of the website remains available. |
| `GOOGLE_MODEL_NAME` | Optional Gemini model identifier. The default is `gemini-3.6-flash`. Check provider access and usage limits before enabling reports. |

The file store uses a single application process and a persistent, private `data/` directory. Back it up before upgrading. Multiple replicas need shared transactional storage and shared rate limits. At the proxy, limit body sizes, request timeouts and per-client request rates. Configure provider spending limits separately.

### Node API

- `GET /api/v1/nodes?view=summary` returns `total_nodes`, `stats`, `countries`, `simulated` and `unlocated`. Each region includes its center, node count and resource totals. Global totals include unlocated nodes.
- `GET /api/v1/nodes` adds per-node timestamps, coarse positions, resources and simulation flags. Consumers should migrate away from private network addresses, node IDs and client metadata.
- `POST /api/v1/nodes` accepts a JSON heartbeat up to 4 KiB from a trusted service using `Authorization: Bearer <ISUNCLOUD_NODE_TOKEN>`. Unconfigured registration returns 503 and invalid credentials return 401. Network ID 8017 and a valid enode address are required. A repeat heartbeat updates the same record. It expires after one hour.

A heartbeat uses this structure. Replace the placeholder with a 128-digit hexadecimal public key and a real node endpoint. The optional `country` must match a region name in `src/constants/countries.ts`. A newly registered node without a known region contributes only to global totals.

```json
{
  "country": "Taiwan",
  "nodeInfo": {
    "enode": "enode://<public-key>@192.0.2.1:30303",
    "networkId": 8017,
    "client": "iSunCloud/v1.12.3"
  },
  "resources": { "flops": 1.5, "storage": 2, "ram": 16 }
}
```

Report compute in TFLOPS, storage in TB and RAM in GB. Values must be finite numbers between 0 and 1,000,000,000. Omitted metrics retain previous values. Zero explicitly clears a metric.

### AI reports

`POST /api/v1/ask` sends a question of up to 2,000 characters to the configured model. Supported languages are `en`, `zh-TW`, `zh-CN`, `ja` and `ko`. The server allows up to four concurrent requests and twelve starts per minute per process. The provider timeout is 30 seconds.

By default the site returns the answer without saving it. Explicitly setting `publish` to `true` makes both the question and the answer public. Existing public reports remain subject to the technical content filter. `GET /api/v1/recent_reports` lists recent titles and `GET /api/v1/reports/{id}` serves a published report by UUID.
