#!/usr/bin/env bash
# Run Garage (https://garagehq.deuxfleurs.fr), a small S3-compatible server, in a
# Podman pod for the S3 integration test or for manual testing.
#
#   garage-podman.sh up        start it in the foreground; Ctrl-C removes it
#   garage-podman.sh down      remove it
#   garage-podman.sh test      start it, run the integration test, remove it
#   garage-podman.sh test-tls  the same over HTTPS with a private CA (Caddy
#                              terminates TLS in front of Garage)
set -euo pipefail
cd "$(dirname "$0")/.."

command_name="${1:-up}"
tls_enabled=0
if [[ "${command_name}" == "test-tls" || "${BUCKY_GARAGE_TLS:-0}" == "1" ]]; then
  tls_enabled=1
fi
pod="${BUCKY_GARAGE_POD:-bucky-test-garage}"
if [[ "${tls_enabled}" == "1" ]]; then
  pod="${BUCKY_GARAGE_POD:-bucky-test-garage-tls}"
fi
image="${BUCKY_GARAGE_IMAGE:-docker.io/dxflrs/garage:v2.6.0}"
proxy_image="${BUCKY_GARAGE_PROXY_IMAGE:-docker.io/library/caddy:2-alpine}"
port="${BUCKY_GARAGE_PORT:-3990}"
readiness_attempts="${BUCKY_GARAGE_READY_ATTEMPTS:-60}"
# Garage key IDs are "GK" and 24 hex digits; secrets are 64 hex digits.
access_key="${BUCKY_TEST_S3_ACCESS_KEY:-GK0123456789abcdef01234567}"
secret_key="${BUCKY_TEST_S3_SECRET_KEY:-0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef}"
bucket="${BUCKY_TEST_S3_BUCKET:-bucky-test}"
region="garage"
scheme="http"
inner_port=3900
if [[ "${tls_enabled}" == "1" ]]; then
  scheme="https"
  inner_port=3443
fi
endpoint="${scheme}://127.0.0.1:${port}"
work_dir="${XDG_RUNTIME_DIR:-/tmp}/${pod}"
cleanup_after=0
foreground_log_pid=""

if ! [[ "${readiness_attempts}" =~ ^[1-9][0-9]*$ ]]; then
  echo "BUCKY_GARAGE_READY_ATTEMPTS must be a positive integer." >&2
  exit 2
fi

require() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "$1 is required for this script." >&2
    exit 1
  fi
}

write_garage_config() {
  cat >"${work_dir}/garage.toml" <<EOF
metadata_dir = "/var/lib/garage/meta"
data_dir = "/var/lib/garage/data"
db_engine = "sqlite"
replication_factor = 1
rpc_bind_addr = "127.0.0.1:3901"
rpc_public_addr = "127.0.0.1:3901"
rpc_secret = "$(openssl rand -hex 32)"

[s3_api]
s3_region = "${region}"
api_bind_addr = "[::]:3900"
EOF
}

write_tls_files() {
  local extfile="${work_dir}/server.ext"
  openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 7 \
    -subj "/CN=Bucky Garage Test CA" \
    -keyout "${work_dir}/ca.key" -out "${work_dir}/ca.pem" >/dev/null 2>&1
  openssl req -new -newkey rsa:2048 -nodes \
    -subj "/CN=127.0.0.1" \
    -keyout "${work_dir}/private.key" -out "${work_dir}/server.csr" >/dev/null 2>&1
  cat >"${extfile}" <<EOF
basicConstraints=CA:FALSE
keyUsage=digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:127.0.0.1,DNS:localhost
EOF
  openssl x509 -req -in "${work_dir}/server.csr" \
    -CA "${work_dir}/ca.pem" -CAkey "${work_dir}/ca.key" -CAcreateserial \
    -out "${work_dir}/public.crt" -days 7 -sha256 -extfile "${extfile}" >/dev/null 2>&1
  # Caddy runs as root in its container; the files only need to be readable there.
  chmod 644 "${work_dir}/private.key"
  # Caddy keeps the Host header, so request signatures made for 127.0.0.1:<port> stay valid.
  cat >"${work_dir}/Caddyfile" <<EOF
{
  auto_https off
  admin off
}
https://:3443 {
  tls /config/public.crt /config/private.key
  reverse_proxy 127.0.0.1:3900
}
EOF
}

# Garage is ready once the test key can see the test bucket.
wait_ready() {
  local curl_args=(-s -o /dev/null -w "%{http_code}" --aws-sigv4 "aws:amz:${region}:s3" --user "${access_key}:${secret_key}")
  if [[ "${tls_enabled}" == "1" ]]; then
    curl_args+=(--cacert "${work_dir}/ca.pem")
  fi
  local attempt=1
  until [[ "$(curl "${curl_args[@]}" -I "${endpoint}/${bucket}" || true)" == "200" ]]; do
    if [[ "${attempt}" -ge "${readiness_attempts}" ]]; then
      echo "Garage did not become ready after ${readiness_attempts} attempts." >&2
      podman logs "${pod}-garage" >&2 || true
      exit 1
    fi
    attempt=$((attempt + 1))
    sleep 1
  done
}

start_garage() {
  require podman
  require openssl
  require curl
  # A pod left over from before a reboot lost its runtime files; start over.
  if podman pod exists "${pod}" && [[ ! -f "${work_dir}/garage.toml" ]]; then
    podman pod rm -f "${pod}" >/dev/null
  fi
  if ! podman pod exists "${pod}"; then
    rm -rf "${work_dir}"
    mkdir -p "${work_dir}"
    chmod 700 "${work_dir}"
    write_garage_config
    podman pod create --name "${pod}" -p "127.0.0.1:${port}:${inner_port}" >/dev/null
    podman run -d --pod "${pod}" --name "${pod}-garage" \
      -v "${work_dir}/garage.toml:/etc/garage.toml:ro,Z" \
      -e "GARAGE_DEFAULT_ACCESS_KEY=${access_key}" \
      -e "GARAGE_DEFAULT_SECRET_KEY=${secret_key}" \
      -e "GARAGE_DEFAULT_BUCKET=${bucket}" \
      "${image}" /garage server --single-node --default-bucket >/dev/null
    if [[ "${tls_enabled}" == "1" ]]; then
      write_tls_files
      podman run -d --pod "${pod}" --name "${pod}-proxy" \
        -v "${work_dir}:/config:ro,Z" \
        "${proxy_image}" caddy run --config /config/Caddyfile >/dev/null
    fi
  else
    podman pod start "${pod}" >/dev/null
  fi
  wait_ready
  # Let the key create buckets too, for manual testing.
  podman exec "${pod}-garage" /garage key allow --create-bucket "${access_key}" >/dev/null 2>&1

  cat <<EOF
Garage is ready.
export BUCKY_TEST_S3_ENDPOINT=${endpoint}
export BUCKY_TEST_S3_ACCESS_KEY=${access_key}
export BUCKY_TEST_S3_SECRET_KEY=${secret_key}
export BUCKY_TEST_S3_REGION=${region}
export BUCKY_TEST_S3_BUCKET=${bucket}
EOF
  if [[ "${tls_enabled}" == "1" ]]; then
    echo "export BUCKY_TEST_S3_CUSTOM_CA_BUNDLE=${work_dir}/ca.pem"
  fi
}

stop_garage() {
  require podman
  podman pod rm -f "${pod}" >/dev/null 2>&1 || true
  rm -rf "${work_dir}"
}

cleanup_after_test() {
  local status=$?
  if [[ "${cleanup_after}" == "1" && "${BUCKY_GARAGE_KEEP:-0}" != "1" ]]; then
    stop_garage
  fi
  exit "${status}"
}

cleanup_foreground_session() {
  local status=$?
  trap - EXIT INT TERM
  if [[ -n "${foreground_log_pid}" ]]; then
    kill "${foreground_log_pid}" >/dev/null 2>&1 || true
    wait "${foreground_log_pid}" >/dev/null 2>&1 || true
  fi
  stop_garage
  exit "${status}"
}

run_foreground() {
  trap cleanup_foreground_session EXIT INT TERM
  start_garage
  echo "Garage is running. Press Ctrl-C to stop and remove it."
  podman logs -f "${pod}-garage" &
  foreground_log_pid=$!
  wait "${foreground_log_pid}"
}

run_tests() {
  require podman
  if ! podman pod exists "${pod}"; then
    cleanup_after=1
  fi
  trap cleanup_after_test EXIT
  start_garage
  local env_args=(
    "BUCKY_TEST_S3_ENDPOINT=${endpoint}"
    "BUCKY_TEST_S3_ACCESS_KEY=${access_key}"
    "BUCKY_TEST_S3_SECRET_KEY=${secret_key}"
    "BUCKY_TEST_S3_REGION=${region}"
    "BUCKY_TEST_S3_BUCKET=${bucket}"
  )
  if [[ "${tls_enabled}" == "1" ]]; then
    env_args+=("BUCKY_TEST_S3_CUSTOM_CA_BUNDLE=${work_dir}/ca.pem")
  fi
  env "${env_args[@]}" cargo test -p bucky-core --test integration -- --nocapture
}

case "${command_name}" in
  up) run_foreground ;;
  down) stop_garage ;;
  test | test-tls) run_tests ;;
  *)
    echo "Usage: $0 {up|down|test|test-tls}" >&2
    exit 2
    ;;
esac
