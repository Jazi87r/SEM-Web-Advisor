#!/bin/sh
set -eu
umask 077
certs=/var/lib/prosody/certs
mkdir -p "$certs"
if [ ! -s "$certs/localhost.crt" ] || [ ! -s "$certs/localhost.key" ]; then
    openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj /CN=localhost \
        -addext subjectAltName=DNS:localhost -keyout "$certs/localhost.key" -out "$certs/localhost.crt"
fi
# Credenciales de práctica. El volumen conserva las cuentas entre arranques.
for cuenta in coordinador semantico diseno; do
    if [ ! -s "/var/lib/prosody/localhost/accounts/$cuenta.dat" ]; then
        prosodyctl register "$cuenta" localhost "$XMPP_PASSWORD"
    fi
done
exec prosody -F
