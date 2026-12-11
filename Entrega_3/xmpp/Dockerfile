FROM debian:bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends prosody openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o prosody -g prosody /var/lib/prosody /run/prosody
COPY prosody.cfg.lua /etc/prosody/prosody.cfg.lua
COPY iniciar.sh /usr/local/bin/iniciar-xmpp
USER prosody
EXPOSE 5222
ENTRYPOINT ["/bin/sh", "/usr/local/bin/iniciar-xmpp"]
