import { readFile, mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { COUNTRIES } from '@/constants/countries';
import { isObject } from '@/lib/api';
import type { INetworkSummary, IResources } from '@/lib/network';
import { generateNodeData } from '@/lib/node_simulator';

const DIRECTORY = path.join(process.cwd(), 'data');
const FILE = path.join(DIRECTORY, 'nodes.json');
const EXPIRY = 60 * 60 * 1000;
const CAPACITY = 10_000;
const LOCATIONS = new Map(COUNTRIES.map(country => [country.name, country]));
const RESOURCE_KEYS = ['flops', 'storage', 'ram'] as const;
const simulate = process.env.ISUNCLOUD_SIMULATE_NODES !== 'false';

interface INode {
  id: string;
  timestamp: string;
  country: string | null;
  nodeInfo: { enode: string; networkId: number; client: string };
  resources: IResources;
}

function validResource(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1_000_000_000;
}

export function parseHeartbeat(body: Record<string, unknown>) {
  const info = body.nodeInfo;
  if (!isObject(info) || info.networkId !== 8017 || typeof info.enode !== 'string') return null;
  const address = /^enode:\/\/([0-9a-f]{128})@([a-z0-9.-]{1,253}|\[[a-f0-9:]{2,45}\]):(\d{1,5})(?:\?discport=\d{1,5})?$/i.exec(info.enode);
  if (!address || Number(address[3]) < 1 || Number(address[3]) > 65535) return null;
  const { client } = info;
  if (client !== undefined && (typeof client !== 'string' || !/^[\x20-\x7e]{1,128}$/.test(client))) return null;
  if (body.country !== undefined && (typeof body.country !== 'string' || !LOCATIONS.has(body.country))) return null;
  const resources: Partial<IResources> = {};
  if (body.resources !== undefined) {
    if (!isObject(body.resources)) return null;
    for (const key of RESOURCE_KEYS) {
      if (!(key in body.resources)) continue;
      const value = body.resources[key];
      if (!validResource(value)) return null;
      resources[key] = value;
    }
  }
  return { enode: info.enode, client, country: body.country, resources };
}

function validRecord(node: INode) {
  return typeof node?.id === 'string' && Number.isFinite(Date.parse(node.timestamp)) &&
    typeof node.nodeInfo?.enode === 'string' && [1, 8017].includes(node.nodeInfo.networkId) &&
    (node.country === null || LOCATIONS.has(node.country)) &&
    RESOURCE_KEYS.every(key => validResource(node.resources?.[key]));
}

async function load(): Promise<INode[]> {
  const data = await readFile(FILE, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return '[]';
    throw error;
  });
  const records = JSON.parse(data);
  // Never silently replace an incompatible or damaged snapshot.
  if (!Array.isArray(records) || !records.every(validRecord)) throw Error('Invalid node data');
  return records;
}

let pending: Promise<INode[]> | undefined;
let lastTick = Date.now() - 1000;
let cached: INetworkSummary | undefined;

async function currentNodes() {
  const nodes = await (pending ??= load());
  const now = Date.now();
  if (now - lastTick < 1000) return nodes;
  // Simulate only when the dashboard is read. Real heartbeats never randomly disappear.
  const elapsed = Math.min(30, Math.max(1, Math.floor((now - lastTick) / 1000)));
  lastTick = now;
  cached = undefined;
  let kept = 0;
  for (const node of nodes) {
    const age = now - Date.parse(node.timestamp);
    if (age >= EXPIRY || age < -60_000) continue;
    if (node.nodeInfo.networkId === 1 && (!simulate || Math.random() < elapsed * 0.00005)) continue;
    nodes[kept++] = node;
  }
  nodes.length = kept;
  if (simulate) {
    for (let second = 0; second < elapsed; second++) {
      for (const country of COUNTRIES) {
        if (nodes.length >= CAPACITY) break;
        if (Math.random() < (country.name === 'Taiwan' ? 0.20 : 0.001)) {
          nodes.push({ ...generateNodeData(), country: country.name });
        }
      }
    }
  }
  return nodes;
}

function summarize(nodes: INode[]): INetworkSummary {
  const stats = { flops: 0, storage: 0, ram: 0 };
  const countries = COUNTRIES.map(c => ({ ...c, ...stats, count: 0 }));
  const lookup = new Map(countries.map(region => [region.name, region]));
  let simulated = 0;
  let unlocated = 0;
  for (const node of nodes) {
    if (node.nodeInfo.networkId === 1) simulated++;
    const region = node.country && lookup.get(node.country);
    if (region) region.count++;
    else unlocated++;
    for (const key of RESOURCE_KEYS) {
      stats[key] += node.resources[key];
      if (region) region[key] += node.resources[key];
    }
  }
  for (const row of [...countries, stats]) {
    for (const key of RESOURCE_KEYS) row[key] = Number(row[key].toFixed(4));
  }
  return { total_nodes: nodes.length, stats, countries, simulated, unlocated };
}

function publicNode(node: INode) {
  const location = node.country && LOCATIONS.get(node.country);
  const { flops, storage, ram } = node.resources;
  return {
    timestamp: new Date(node.timestamp).toISOString(),
    country: node.country,
    position: location ? { lat: location.lat, lng: location.lng } : null,
    resources: { flops, storage, ram },
    simulated: node.nodeInfo.networkId === 1,
  };
}

export async function networkView(summaryOnly: boolean) {
  const nodes = await currentNodes();
  const summary = cached ??= summarize(nodes);
  return summaryOnly ? summary : { ...summary, nodes: nodes.map(publicNode) };
}

type Heartbeat = NonNullable<ReturnType<typeof parseHeartbeat>>;

async function commitHeartbeat(heartbeat: Heartbeat) {
  const nodes = await currentNodes();
  const existing = nodes.find(n => n.nodeInfo.enode === heartbeat.enode && n.nodeInfo.networkId === 8017);
  if (!existing && nodes.length >= CAPACITY) return null;
  const node: INode = {
    id: existing?.id ?? crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    country: heartbeat.country ?? existing?.country ?? null,
    nodeInfo: {
      enode: heartbeat.enode, networkId: 8017,
      client: heartbeat.client ?? existing?.nodeInfo.client ?? 'iSunCloud',
    },
    resources: { flops: 0, storage: 0, ram: 0, ...existing?.resources, ...heartbeat.resources },
  };
  const next = nodes.filter(n => n !== existing);
  next.push(node);
  await mkdir(DIRECTORY, { recursive: true, mode: 0o700 });
  const temp = path.join(DIRECTORY, `nodes-${crypto.randomUUID()}.tmp`);
  try {
    await writeFile(temp, JSON.stringify(next), { flag: 'wx', mode: 0o600 });
    await rename(temp, FILE);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
  pending = Promise.resolve(next);
  cached = undefined;
  return { success: true, updated: !!existing, detected_country: node.country, node: publicNode(node) };
}

// Serialize writes in this single-process file store. Never acknowledge a dropped write.
let tail = Promise.resolve();
let queued = 0;
export async function registerNode(heartbeat: Heartbeat) {
  if (queued >= 16) return null;
  queued++;
  const operation = tail.then(() => commitHeartbeat(heartbeat));
  tail = operation.then(() => undefined, () => undefined);
  try {
    return await operation;
  } finally {
    queued--;
  }
}
