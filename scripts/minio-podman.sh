#!/usr/bin/env bash
set -euo pipefail

command_name="${1:-up}"
tls_enabled=0
if [[ "${command_name}" == "test-tls" || "${BUCKY_MINIO_TLS:-0}" == "1" ]]; then
  tls_enabled=1
fi
default_container="bucky-test-minio"
if [[ "${tls_enabled}" == "1" ]]; then
  default_container="bucky-test-minio-tls"
fi
container="${BUCKY_MINIO_CONTAINER:-${default_container}}"
image="${BUCKY_MINIO_IMAGE:-quay.io/minio/minio:latest}"
mc_image="${BUCKY_MINIO_MC_IMAGE:-quay.io/minio/mc:latest}"
port="${BUCKY_MINIO_PORT:-9000}"
console_port="${BUCKY_MINIO_CONSOLE_PORT:-9001}"
access_key="${BUCKY_TEST_S3_ACCESS_KEY:-minioadmin}"
secret_key="${BUCKY_TEST_S3_SECRET_KEY:-minioadmin}"
bucket="${BUCKY_TEST_S3_BUCKET:-bucky-test}"
readiness_attempts="${BUCKY_MINIO_READY_ATTEMPTS:-60}"
multipart_copy_threshold="${BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES:-1}"
scheme="http"
if [[ "${tls_enabled}" == "1" ]]; then
  scheme="https"
fi
endpoint="${scheme}://127.0.0.1:${port}"
cleanup_test_container=0
cleanup_cert_dir=0
foreground_log_pid=""
cert_dir="${BUCKY_MINIO_CERT_DIR:-}"
default_cert_dir="${XDG_RUNTIME_DIR:-/tmp}/${container}-certs"

if ! [[ "${readiness_attempts}" =~ ^[1-9][0-9]*$ ]]; then
  echo "BUCKY_MINIO_READY_ATTEMPTS must be a positive integer." >&2
  exit 2
fi
if ! [[ "${multipart_copy_threshold}" =~ ^[1-9][0-9]*$ ]]; then
  echo "BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES must be a positive integer." >&2
  exit 2
fi

require_podman() {
  if ! command -v podman >/dev/null 2>&1; then
    echo "podman is required for this script." >&2
    exit 1
  fi
}

require_openssl() {
  if ! command -v openssl >/dev/null 2>&1; then
    echo "openssl is required for TLS MinIO tests." >&2
    exit 1
  fi
}

prepare_tls_cert_dir() {
  if [[ "${tls_enabled}" != "1" ]]; then
    return
  fi
  require_openssl
  if [[ -z "${cert_dir}" ]]; then
    if [[ "${command_name}" == "test-tls" ]]; then
      cert_dir="$(mktemp -d -t bucky-minio-certs.XXXXXX)"
      cleanup_cert_dir=1
    else
      cert_dir="${default_cert_dir}"
    fi
  fi
  mkdir -p "${cert_dir}"
  if [[ -f "${cert_dir}/ca.pem" && -f "${cert_dir}/public.crt" && -f "${cert_dir}/private.key" ]]; then
    return
  fi

  local extfile="${cert_dir}/server.ext"
  openssl genrsa -out "${cert_dir}/ca.key" 2048 >/dev/null 2>&1
  openssl req -x509 -new -nodes \
    -key "${cert_dir}/ca.key" \
    -sha256 \
    -days 7 \
    -subj "/CN=Bucky MinIO Test CA" \
    -out "${cert_dir}/ca.pem" >/dev/null 2>&1
  openssl genrsa -out "${cert_dir}/private.key" 2048 >/dev/null 2>&1
  openssl req -new \
    -key "${cert_dir}/private.key" \
    -subj "/CN=127.0.0.1" \
    -out "${cert_dir}/server.csr" >/dev/null 2>&1
  cat >"${extfile}" <<EOF
basicConstraints=CA:FALSE
keyUsage=digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:127.0.0.1,DNS:localhost
EOF
  openssl x509 -req \
    -in "${cert_dir}/server.csr" \
    -CA "${cert_dir}/ca.pem" \
    -CAkey "${cert_dir}/ca.key" \
    -CAcreateserial \
    -out "${cert_dir}/public.crt" \
    -days 7 \
    -sha256 \
    -extfile "${extfile}" >/dev/null 2>&1
  chmod 600 "${cert_dir}/private.key"
}

start_minio() {
  require_podman
  prepare_tls_cert_dir
  if podman container exists "${container}"; then
    podman start "${container}" >/dev/null
  else
    local volume_args=()
    if [[ "${tls_enabled}" == "1" ]]; then
      volume_args=(-v "${cert_dir}:/root/.minio/certs:ro,Z")
    fi
    podman run -d \
      --name "${container}" \
      -p "127.0.0.1:${port}:9000" \
      -p "127.0.0.1:${console_port}:9001" \
      -e "MINIO_ROOT_USER=${access_key}" \
      -e "MINIO_ROOT_PASSWORD=${secret_key}" \
      "${volume_args[@]}" \
      "${image}" server /data --console-address ":9001" >/dev/null
  fi

  local mc_insecure=0
  if [[ "${tls_enabled}" == "1" ]]; then
    mc_insecure=1
  fi
  podman run --rm \
    --network "container:${container}" \
    --entrypoint /bin/sh \
    -e "MC_ACCESS_KEY=${access_key}" \
    -e "MC_SECRET_KEY=${secret_key}" \
    -e "MC_BUCKET=${bucket}" \
    -e "MC_SCHEME=${scheme}" \
    -e "MC_INSECURE=${mc_insecure}" \
    -e "MC_READY_ATTEMPTS=${readiness_attempts}" \
    "${mc_image}" -eu -c '
    if [ "${MC_INSECURE}" = "1" ]; then
      set -- --insecure
    else
      set --
    fi
    attempt=1
    until mc "$@" alias set local "${MC_SCHEME}://127.0.0.1:9000" "${MC_ACCESS_KEY}" "${MC_SECRET_KEY}" >/dev/null 2>&1; do
      if [ "${attempt}" -ge "${MC_READY_ATTEMPTS}" ]; then
        echo "MinIO did not become ready after ${MC_READY_ATTEMPTS} attempts." >&2
        exit 1
      fi
      attempt=$((attempt + 1))
      sleep 1
    done
    mc "$@" mb -p "local/${MC_BUCKET}" >/dev/null 2>&1 || true
    if [ -z "$(mc "$@" ls --recursive "local/${MC_BUCKET}" 2>/dev/null)" ]; then
      seed_dir="$(mktemp -d)"
      trap "rm -rf \"${seed_dir}\"" EXIT
      mkdir -p "${seed_dir}/configs" "${seed_dir}/database" "${seed_dir}/volumes"
      printf "%s\n" "bucket=generic-backups" "region=us-east-1" >"${seed_dir}/configs/app.conf"
      printf "%s\n" "created_at,kind" "2026-06-06T00:00:00Z,snapshot" >"${seed_dir}/database/snapshot.csv"
      printf "%s\n" "volume_id,size_bytes" "vol-001,1024" >"${seed_dir}/volumes/index.csv"
      printf "%s\n" "Bucky MinIO test bucket" >"${seed_dir}/README.md"
      printf "%s\n" "{" "  \"name\": \"bucky-test-fixtures\"," "  \"version\": 1" "}" >"${seed_dir}/manifest.json"
      mc "$@" cp --recursive "${seed_dir}/" "local/${MC_BUCKET}/" >/dev/null
    fi
  '

  cat <<EOF
MinIO is ready.
export BUCKY_TEST_S3_ENDPOINT=${endpoint}
export BUCKY_TEST_S3_ACCESS_KEY=${access_key}
export BUCKY_TEST_S3_SECRET_KEY=${secret_key}
export BUCKY_TEST_S3_REGION=us-east-1
export BUCKY_TEST_S3_BUCKET=${bucket}
export BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES=${multipart_copy_threshold}
EOF
  if [[ "${tls_enabled}" == "1" ]]; then
    cat <<EOF
export BUCKY_TEST_S3_CUSTOM_CA_BUNDLE=${cert_dir}/ca.pem
export BUCKY_TEST_S3_SKIP_TLS=1
EOF
  fi
}

stop_minio() {
  require_podman
  podman rm -f "${container}" >/dev/null 2>&1 || true
  if [[ "${tls_enabled}" == "1" && -z "${BUCKY_MINIO_CERT_DIR:-}" ]]; then
    rm -rf "${default_cert_dir}"
  fi
}

cleanup_after_test() {
  local status=$?
  if [[ "${cleanup_test_container}" == "1" && "${BUCKY_MINIO_KEEP:-0}" != "1" ]]; then
    stop_minio
  fi
  if [[ "${cleanup_cert_dir}" == "1" && "${BUCKY_MINIO_KEEP:-0}" != "1" ]]; then
    rm -rf "${cert_dir}"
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
  stop_minio
  exit "${status}"
}

run_foreground() {
  trap cleanup_foreground_session EXIT INT TERM
  start_minio
  echo "MinIO is running. Press Ctrl-C to stop and remove the container."
  podman logs -f "${container}" &
  foreground_log_pid=$!
  wait "${foreground_log_pid}"
}

run_tests() {
  require_podman
  if ! podman container exists "${container}"; then
    cleanup_test_container=1
  fi
  trap cleanup_after_test EXIT
  start_minio
  local env_args=(
    "BUCKY_TEST_S3_ENDPOINT=${endpoint}"
    "BUCKY_TEST_S3_ACCESS_KEY=${access_key}"
    "BUCKY_TEST_S3_SECRET_KEY=${secret_key}"
    "BUCKY_TEST_S3_REGION=us-east-1"
    "BUCKY_TEST_S3_BUCKET=${bucket}"
    "BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES=${multipart_copy_threshold}"
  )
  if [[ "${tls_enabled}" == "1" ]]; then
    env_args+=(
      "BUCKY_TEST_S3_CUSTOM_CA_BUNDLE=${cert_dir}/ca.pem"
      "BUCKY_TEST_S3_SKIP_TLS=1"
    )
  fi
  env "${env_args[@]}" pnpm run test:integration
}

case "${command_name}" in
  up)
    run_foreground
    ;;
  down)
    stop_minio
    ;;
  test)
    run_tests
    ;;
  test-tls)
    run_tests
    ;;
  *)
    echo "Usage: $0 {up|down|test|test-tls}" >&2
    exit 2
    ;;
esac
