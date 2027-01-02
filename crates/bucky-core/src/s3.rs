//! Building SDK clients from a [`Connection`] and its [`Credentials`].

use std::time::Duration;

use aws_sdk_s3::config::retry::RetryConfig;
use aws_sdk_s3::config::timeout::TimeoutConfig;
use aws_sdk_s3::config::{
    AppName, BehaviorVersion, Region, RequestChecksumCalculation, ResponseChecksumValidation, SharedHttpClient,
    StalledStreamProtectionConfig,
};
use aws_smithy_http_client::tls::{self, TlsContext, TrustStore};

use crate::config::Connection;
use crate::credentials::Credentials;
use crate::error::{Error, Result};

/// How long contents may stand still on their way up or down. The SDK's 5 seconds break off uploads that work: the
/// system takes a few megabytes at once, and on a slow uplink nothing seems to move until they are through.
const STALL_LIMIT: Duration = Duration::from_secs(5 * 60);

/// Everything a client is built from, besides credentials.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Endpoint {
    url: Option<String>,
    path_style: bool,
}

impl Endpoint {
    pub(crate) fn of(connection: &Connection) -> Result<Self> {
        Ok(Self { url: normalize_endpoint(&connection.endpoint)?, path_style: connection.path_style })
    }

    /// Amazon S3 itself, which needs a location constraint to create buckets
    /// outside us-east-1. Other providers reject or ignore it.
    pub(crate) fn is_aws(&self) -> bool {
        self.url.as_deref().is_none_or(|url| url.contains(".amazonaws.com"))
    }
}

/// `None` for an empty endpoint (the provider default). Adds `https://` when
/// the scheme is missing; rejects anything that is not http(s).
pub fn normalize_endpoint(endpoint: &str) -> Result<Option<String>> {
    let endpoint = endpoint.trim();
    if endpoint.is_empty() {
        return Ok(None);
    }
    let with_scheme = match endpoint.split_once("://") {
        Some((scheme, rest)) => {
            let scheme = scheme.to_ascii_lowercase();
            if scheme != "http" && scheme != "https" {
                return Err(Error::invalid("The endpoint must start with http:// or https://"));
            }
            let rest = rest.trim_end_matches('/');
            if rest.is_empty() {
                return Err(Error::invalid("The endpoint needs a host name"));
            }
            format!("{scheme}://{rest}")
        }
        None => format!("https://{}", endpoint.trim_end_matches('/')),
    };
    if with_scheme.contains(char::is_whitespace) {
        return Err(Error::invalid("The endpoint can't contain spaces"));
    }
    let uri: http::Uri = with_scheme.parse().map_err(|_| Error::invalid("The endpoint isn't a valid URL"))?;
    let host = uri.host().unwrap_or_default();
    let host_ok = !host.is_empty()
        && (host.starts_with('[') || host.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '.' | '_')));
    if !host_ok {
        return Err(Error::invalid("The endpoint's host name isn't valid"));
    }
    Ok(Some(with_scheme))
}

/// An HTTP client that also trusts the PEM certificates in `pem`.
pub(crate) fn http_client_with_ca(pem: Vec<u8>) -> Result<SharedHttpClient> {
    let trust = TrustStore::empty().with_native_roots(true).with_pem_certificate(pem);
    let context = TlsContext::builder()
        .with_trust_store(trust)
        .build()
        .map_err(|e| Error::invalid(format!("The CA bundle could not be used: {e}")))?;
    Ok(aws_smithy_http_client::Builder::new()
        .tls_provider(tls::Provider::Rustls(tls::rustls_provider::CryptoMode::AwsLc))
        .tls_context(context)
        .build_https())
}

pub(crate) fn build_client(
    endpoint: &Endpoint,
    region: &str,
    credentials: &Credentials,
    http_client: Option<SharedHttpClient>,
) -> aws_sdk_s3::Client {
    let credentials = aws_credential_types::Credentials::new(
        credentials.access_key_id.clone(),
        credentials.secret_access_key.clone(),
        credentials.session_token.clone(),
        None,
        "bucky",
    );
    let mut builder = aws_sdk_s3::Config::builder()
        .behavior_version(BehaviorVersion::latest())
        .stalled_stream_protection(StalledStreamProtectionConfig::enabled().grace_period(STALL_LIMIT).build())
        .region(Region::new(region.to_owned()))
        .credentials_provider(credentials)
        .force_path_style(endpoint.path_style)
        .app_name(AppName::new("bucky").expect("valid app name"))
        // Many S3-compatible services reject the SDK's default trailing
        // checksums; only send them where the operation requires one.
        .request_checksum_calculation(RequestChecksumCalculation::WhenRequired)
        .response_checksum_validation(ResponseChecksumValidation::WhenRequired)
        .retry_config(RetryConfig::standard().with_max_attempts(4))
        .timeout_config(TimeoutConfig::builder().connect_timeout(Duration::from_secs(10)).build());
    if let Some(url) = &endpoint.url {
        builder = builder.endpoint_url(url);
    }
    if let Some(http_client) = http_client {
        builder = builder.http_client(http_client);
    }
    aws_sdk_s3::Client::from_conf(builder.build())
}

/// Percent-encode an object key for the `x-amz-copy-source` header. Slashes
/// stay literal, as S3 expects.
pub(crate) fn encode_copy_source(bucket: &str, key: &str) -> String {
    use percent_encoding::{AsciiSet, NON_ALPHANUMERIC, utf8_percent_encode};
    const KEY: &AsciiSet = &NON_ALPHANUMERIC.remove(b'/').remove(b'-').remove(b'_').remove(b'.').remove(b'~');
    format!("{bucket}/{}", utf8_percent_encode(key, KEY))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_endpoints() {
        assert_eq!(normalize_endpoint("  ").unwrap(), None);
        assert_eq!(normalize_endpoint("s3.example.com/").unwrap().unwrap(), "https://s3.example.com");
        assert_eq!(normalize_endpoint("HTTP://localhost:9000").unwrap().unwrap(), "http://localhost:9000");
        assert!(normalize_endpoint("ftp://x").is_err());
        assert!(normalize_endpoint("https://").is_err());
        assert!(normalize_endpoint("https://a b").is_err());
        assert!(normalize_endpoint("httpÇ--127.0.0.1Ç9000").is_err());
        assert!(normalize_endpoint("https://bad%host").is_err());
        assert_eq!(normalize_endpoint("minio:9000").unwrap().unwrap(), "https://minio:9000");
        assert_eq!(normalize_endpoint("http://[::1]:9000").unwrap().unwrap(), "http://[::1]:9000");
    }

    #[test]
    fn encodes_copy_sources() {
        assert_eq!(encode_copy_source("b", "dir/a b+c.txt"), "b/dir/a%20b%2Bc.txt");
        assert_eq!(encode_copy_source("b", "ü/ok-_.~"), "b/%C3%BC/ok-_.~");
    }
}
