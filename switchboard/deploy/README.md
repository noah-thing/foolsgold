# Deploy

Two Vultr machines on one VPC, both Ubuntu 24.04, created from code:

- **control VM**: will run the switchboard, the agent service and Caddy. Nothing is installed on it yet.
- **sandbox host**: runs Docker with gVisor (`runsc`), sandboxd and fakenet.

## Create the machines

```sh
FG_SSH_PUBKEY=<path to the public key the machines should trust> node switchboard/deploy/provision.ts
```

It reads `VULTR_API_KEY` and `VULTR_REGION` from `.env`, then finds or creates an SSH key, a VPC and the two instances, all tagged `fools-gold`. If the region lacks a plan it falls back to `ams`. It refuses to go past three tagged instances. Running it again only adds what's missing. The result, with public and private addresses, goes to `switchboard/deploy/data/hosts.json`, which git ignores.

## Deploy the sandbox host

```sh
FG_SSH_KEY=<path to the matching private key> switchboard/deploy/sandbox-host.sh [git ref, default HEAD]
```

This ships the committed `switchboard/` folder over SSH (`git archive`, so the machine needs no GitHub access) and installs Docker, gVisor, Node 24 and ufw. It sets up fakenet, builds `fg-sandbox:latest` from `switchboard/images/base`, writes `/etc/fools-gold/sandboxd.env` from `SANDBOXD_TOKEN` in `.env`, and restarts `sandboxd` and `fakenet`. Every step is safe to run twice.

The firewall allows SSH from anywhere and sandboxd's port only from the VPC range.

## Not done yet

- The control VM setup: Node, Caddy with automatic HTTPS on an sslip.io name, systemd units for the switchboard and the agent, and a `deploy.sh` that pulls main, builds and restarts.
- Caddy's planned layout: `/api/*` goes to the switchboard on 127.0.0.1:8787 with the prefix stripped, `flush_interval -1` for SSE and `X-Forwarded-For` passed through. Every other path serves `web/dist` as an SPA.
