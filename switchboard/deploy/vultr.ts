const API = "https://api.vultr.com/v2";

export class VultrError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface Instance {
  id: string;
  label: string;
  hostname: string;
  main_ip: string;
  status: string;
  power_status: string;
  server_status: string;
  region: string;
  plan: string;
  tags: string[];
}

export interface Vpc {
  id: string;
  region: string;
  description: string;
  v4_subnet: string;
  v4_subnet_mask: number;
}

export interface SshKey {
  id: string;
  name: string;
  ssh_key: string;
}

export function vultr(apiKey: string) {
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(API + path, {
        method,
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(20_000),
      });
      // Vultr rate limits at a few requests per second and answers 503 when busy.
      if ((res.status === 429 || res.status === 503) && attempt < 5) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      const text = await res.text();
      if (!res.ok) throw new VultrError(`${method} ${path}: ${res.status} ${text.slice(0, 300)}`, res.status);
      return (text ? JSON.parse(text) : {}) as T;
    }
  }

  return {
    async instances(tag: string): Promise<Instance[]> {
      const r = await call<{ instances: Instance[] }>("GET", `/instances?per_page=100&tag=${encodeURIComponent(tag)}`);
      return r.instances;
    },
    async instance(id: string): Promise<Instance> {
      return (await call<{ instance: Instance }>("GET", `/instances/${id}`)).instance;
    },
    async createInstance(spec: Record<string, unknown>): Promise<Instance> {
      return (await call<{ instance: Instance }>("POST", "/instances", spec)).instance;
    },
    async deleteInstance(id: string): Promise<void> {
      await call("DELETE", `/instances/${id}`);
    },
    async instanceVpcs(id: string): Promise<{ id: string; ip_address: string; mac_address: string }[]> {
      return (await call<{ vpcs: { id: string; ip_address: string; mac_address: string }[] }>("GET", `/instances/${id}/vpcs`)).vpcs;
    },
    async vpcs(): Promise<Vpc[]> {
      return (await call<{ vpcs: Vpc[] }>("GET", "/vpcs?per_page=100")).vpcs;
    },
    async createVpc(region: string, description: string): Promise<Vpc> {
      return (await call<{ vpc: Vpc }>("POST", "/vpcs", { region, description })).vpc;
    },
    async deleteVpc(id: string): Promise<void> {
      await call("DELETE", `/vpcs/${id}`);
    },
    async sshKeys(): Promise<SshKey[]> {
      return (await call<{ ssh_keys: SshKey[] }>("GET", "/ssh-keys?per_page=100")).ssh_keys;
    },
    async createSshKey(name: string, key: string): Promise<SshKey> {
      return (await call<{ ssh_key: SshKey }>("POST", "/ssh-keys", { name, ssh_key: key })).ssh_key;
    },
    async regionPlans(region: string): Promise<string[]> {
      return (await call<{ available_plans: string[] }>("GET", `/regions/${region}/availability`)).available_plans;
    },
  };
}

export type Vultr = ReturnType<typeof vultr>;

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
