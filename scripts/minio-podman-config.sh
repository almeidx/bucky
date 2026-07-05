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
cleanup_cert_dir=0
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
