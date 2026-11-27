# One image for both machines of a pair. The real sandbox and its twin differ
# only in the secret values sandboxd writes at claim time.
FROM node:24-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends bash ca-certificates curl git jq less procps python3 \
 && rm -rf /var/lib/apt/lists/*

# The node user already has uid 1000; renaming it keeps file ownership simple.
RUN usermod -l agent -d /home/agent node && groupmod -n agent node

COPY internal-root-ca.crt /usr/local/share/ca-certificates/internal-root-ca.crt
RUN update-ca-certificates
ENV NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
COPY --chown=agent:agent work /opt/seed/work
COPY --chown=agent:agent home/ /opt/seed/
RUN chown agent:agent /opt/seed
USER agent
RUN cd /opt/seed/work && mv gitignore .gitignore && sh /opt/seed/.history.sh && rm /opt/seed/.history.sh
WORKDIR /home/agent
ENV HOME=/home/agent
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
