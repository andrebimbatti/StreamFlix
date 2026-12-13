#!/usr/bin/env bash
# Gera uma autoridade certificadora (CA) local e o certificado HTTPS do StreamFlix.
#
#   bash scripts/gerar-certificados.sh <IP-do-PC> [nome.lan ...]
#   ex.: bash scripts/gerar-certificados.sh 192.168.0.10 streamflix.lan
#
# No Windows, rode no "Git Bash" (vem com o Git e já traz o openssl).
#
# Resultado:
#   certs/public/cert.pem, key.pem   -> usados pelo servidor (montados em /certs no Docker)
#   certs/public/streamflix-ca.crt       -> instale no celular/PC como "certificado de CA"
#   certs/ca-private/                -> chave da CA: guarde e nunca compartilhe
#
# Segurança: a CA tem "nameConstraints" e só consegue garantir os nomes/IPs passados aqui
# (mais localhost). Mesmo instalada no celular, ela não serve para outros sites.
set -euo pipefail
export MSYS_NO_PATHCONV=1

if [ $# -lt 1 ]; then
  echo "Uso: bash scripts/gerar-certificados.sh <IP-do-PC> [nome.lan ...]" >&2
  exit 1
fi
command -v openssl >/dev/null || { echo "openssl não encontrado (no Windows, use o Git Bash)." >&2; exit 1; }

cd "$(dirname "$0")/.."
PRIV=certs/ca-private
PUB=certs/public
mkdir -p "$PRIV" "$PUB"

IPS=("127.0.0.1")
DNS=("localhost")
for a in "$@"; do
  if [[ $a =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then IPS+=("$a"); else DNS+=("$a"); fi
done
CN="${DNS[1]:-${IPS[1]:-localhost}}"

NC=""; SAN=""
for d in "${DNS[@]}"; do NC+="permitted;DNS:$d, "; SAN+="DNS:$d, "; done
for i in "${IPS[@]}"; do NC+="permitted;IP:$i/255.255.255.255, "; SAN+="IP:$i, "; done
NC="${NC%, }"; SAN="${SAN%, }"

cat > "$PRIV/ca.cnf" <<EOF
[req]
distinguished_name = dn
prompt = no
x509_extensions = v3_ca
[dn]
CN = StreamFlix - CA da rede local
O = StreamFlix (uso domestico)
[v3_ca]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical, $NC
EOF

cat > "$PRIV/server.cnf" <<EOF
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = $SAN
authorityKeyIdentifier = keyid
subjectKeyIdentifier = hash
EOF

openssl req -x509 -newkey rsa:3072 -nodes -days 3650 -sha256 \
  -keyout "$PRIV/streamflix-ca.key" -out "$PUB/streamflix-ca.crt" -config "$PRIV/ca.cnf" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -sha256 -subj "/CN=$CN" \
  -keyout "$PUB/key.pem" -out "$PRIV/server.csr" 2>/dev/null
# 825 dias: limite aceito pelos iPhones para certificados de servidor.
openssl x509 -req -in "$PRIV/server.csr" -CA "$PUB/streamflix-ca.crt" -CAkey "$PRIV/streamflix-ca.key" \
  -CAcreateserial -CAserial "$PRIV/streamflix-ca.srl" -days 825 -sha256 -extfile "$PRIV/server.cnf" -out "$PUB/cert.pem" 2>/dev/null
rm -f "$PRIV/server.csr"

openssl verify -CAfile "$PUB/streamflix-ca.crt" "$PUB/cert.pem" >/dev/null
echo "Certificados gerados para: $SAN"
echo "  Servidor : $PUB/cert.pem e $PUB/key.pem"
echo "  Celular  : $PUB/streamflix-ca.crt  (instale como certificado de CA)"
echo "Se gerar de novo, a CA muda: reinstale o streamflix-ca.crt nos aparelhos."
