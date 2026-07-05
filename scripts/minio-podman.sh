#!/usr/bin/env bash
set -euo pipefail

command_name="${1:-up}"
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
source "${script_dir}/minio-podman-config.sh"
cleanup_test_container=0
foreground_log_pid=""

require_podman() {
  if ! command -v podman >/dev/null 2>&1; then
    echo "podman is required for this script." >&2
    exit 1
  fi
}

start_minio() {
  require_podman
  prepare_tls_cert_dir
  if podman container exists "${container}"; then
    podman start "${container}" >/dev/null
  else
    local run_args=(
      run -d
      --name "${container}"
      -p "127.0.0.1:${port}:9000"
      -p "127.0.0.1:${console_port}:9001"
      -e "MINIO_ROOT_USER=${access_key}"
      -e "MINIO_ROOT_PASSWORD=${secret_key}"
    )
    if [[ "${tls_enabled}" == "1" ]]; then
      run_args+=(-v "${cert_dir}:/root/.minio/certs:ro,Z")
    fi
    run_args+=("${image}" server /data --console-address ":9001")
    podman "${run_args[@]}" >/dev/null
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
