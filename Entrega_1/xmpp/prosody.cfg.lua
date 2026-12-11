admins = {}
pidfile = "/run/prosody/prosody.pid"
data_path = "/var/lib/prosody"
authentication = "internal_hashed"
allow_registration = false
c2s_require_encryption = true
c2s_ports = { 5222 }
s2s_ports = {}
modules_enabled = { "roster"; "saslauth"; "tls"; "disco"; "ping"; "private"; "posix"; "admin_shell"; }
log = { { levels = { min = "info" }; to = "console"; }; }
VirtualHost "localhost"
    ssl = {
        key = "/var/lib/prosody/certs/localhost.key";
        certificate = "/var/lib/prosody/certs/localhost.crt";
    }
