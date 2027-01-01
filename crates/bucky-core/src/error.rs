use std::error::Error as StdError;
use std::fmt;

use aws_sdk_s3::error::{ProvideErrorMetadata, SdkError};
use aws_smithy_runtime_api::http::Response as HttpResponse;

use crate::timeouts::is_silence;

/// What went wrong, in the terms the user can act on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ErrorKind {
    /// The key pair was rejected or does not match the endpoint.
    Credentials,
    /// Credentials work but lack permission for this request.
    AccessDenied,
    NotFound,
    /// The endpoint could not be reached, or the connection broke.
    Network,
    /// The bucket lives in another region than the request was signed for.
    WrongRegion,
    Cancelled,
    /// Local files: reading uploads or writing downloads.
    Local,
    /// Anything the provider reported that has no better category.
    Service,
    Invalid,
    /// The provider does not implement this request (tags on some providers, for example).
    Unsupported,
}

#[derive(Debug, Clone)]
pub struct Error {
    kind: ErrorKind,
    message: String,
    /// The region a `WrongRegion` response named, when it named one.
    region_hint: Option<String>,
    /// Bucky gave up waiting, so what was asked may have been done.
    unanswered: bool,
}

pub type Result<T, E = Error> = std::result::Result<T, E>;

/// Why a bucket wasn't deleted, whether the provider or Bucky noticed.
const BUCKET_NOT_EMPTY: &str = "The bucket isn't empty, so it was kept";

impl Error {
    pub fn new(kind: ErrorKind, message: impl Into<String>) -> Self {
        Self { kind, message: message.into(), region_hint: None, unanswered: false }
    }

    pub fn cancelled() -> Self {
        Self::new(ErrorKind::Cancelled, "Cancelled")
    }

    pub fn invalid(message: impl Into<String>) -> Self {
        Self::new(ErrorKind::Invalid, message)
    }

    pub(crate) fn bucket_not_empty() -> Self {
        Self::invalid(BUCKET_NOT_EMPTY)
    }

    /// "Could not {action} {path}: {error}", for a local file or folder.
    pub fn io(action: &str, path: &std::path::Path, error: impl fmt::Display) -> Self {
        Self::new(ErrorKind::Local, format!("Could not {action} {}: {error}", path.display()))
    }

    fn unanswered() -> Self {
        Self { unanswered: true, ..Self::new(ErrorKind::Network, "The endpoint did not respond in time") }
    }

    /// "{what} broke off: {error}", for contents that stopped arriving.
    pub(crate) fn broke_off(what: &str, error: &(impl StdError + 'static)) -> Self {
        if is_silence(error) {
            return Self::unanswered();
        }
        Self::new(ErrorKind::Network, format!("{what} broke off: {error}"))
    }

    pub fn kind(&self) -> ErrorKind {
        self.kind
    }

    pub fn message(&self) -> &str {
        &self.message
    }

    pub(crate) fn region_hint(&self) -> Option<&str> {
        self.region_hint.as_deref()
    }

    pub(crate) fn is_unanswered(&self) -> bool {
        self.unanswered
    }

    pub fn is_cancelled(&self) -> bool {
        self.kind == ErrorKind::Cancelled
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl StdError for Error {}

/// A task on the I/O runtime panicked or was cancelled.
impl From<tokio::task::JoinError> for Error {
    fn from(error: tokio::task::JoinError) -> Self {
        Self::new(ErrorKind::Service, error.to_string())
    }
}

impl<E> From<SdkError<E, HttpResponse>> for Error
where
    E: ProvideErrorMetadata + StdError + 'static,
{
    fn from(error: SdkError<E, HttpResponse>) -> Self {
        if is_silence(&error) {
            return Self::unanswered();
        }
        let region_hint =
            error.raw_response().and_then(|raw| raw.headers().get("x-amz-bucket-region")).map(str::to_owned);
        let status = error.raw_response().map(|raw| raw.status().as_u16());
        match &error {
            SdkError::DispatchFailure(failure) => {
                let detail = source_chain(failure.as_connector_error().map(|e| e as &dyn StdError));
                return Self::new(ErrorKind::Network, format!("Could not reach the endpoint{detail}"));
            }
            SdkError::TimeoutError(_) => return Self::unanswered(),
            SdkError::ResponseError(_) => {
                let detail = source_chain(error.source());
                return Self::new(ErrorKind::Network, format!("The response was cut off{detail}"));
            }
            SdkError::ConstructionFailure(_) => {
                let detail = source_chain(error.source());
                return Self::new(ErrorKind::Invalid, format!("Invalid request{detail}"));
            }
            _ => {}
        }
        let code = error.code().unwrap_or_default().to_owned();
        let provider_message = error.message().unwrap_or_default().to_owned();
        let kind = classify(&code, status);
        let message = describe(kind, &code, &provider_message, status);
        Self { kind, message, region_hint, unanswered: false }
    }
}

fn classify(code: &str, status: Option<u16>) -> ErrorKind {
    match code {
        "InvalidAccessKeyId"
        | "SignatureDoesNotMatch"
        | "InvalidToken"
        | "ExpiredToken"
        | "InvalidSecurity"
        | "Unauthorized" => ErrorKind::Credentials,
        "AccessDenied" | "AllAccessDisabled" | "AccountProblem" => ErrorKind::AccessDenied,
        "NoSuchBucket" | "NoSuchKey" | "NotFound" | "NoSuchUpload" => ErrorKind::NotFound,
        "PermanentRedirect" | "AuthorizationHeaderMalformed" | "IllegalLocationConstraintException" => {
            ErrorKind::WrongRegion
        }
        "NotImplemented" | "AccessControlListNotSupported" => ErrorKind::Unsupported,
        "BucketAlreadyExists"
        | "BucketAlreadyOwnedByYou"
        | "BucketNotEmpty"
        | "InvalidBucketName"
        | "TooManyBuckets"
        | "InvalidTag" => ErrorKind::Invalid,
        _ => match status {
            Some(301 | 307) => ErrorKind::WrongRegion,
            Some(401) => ErrorKind::Credentials,
            Some(403) => ErrorKind::AccessDenied,
            Some(404) => ErrorKind::NotFound,
            Some(501) => ErrorKind::Unsupported,
            _ => ErrorKind::Service,
        },
    }
}

fn describe(kind: ErrorKind, code: &str, provider_message: &str, status: Option<u16>) -> String {
    let plain = match code {
        "BucketAlreadyExists" => "That bucket name is taken. Bucket names are shared by everyone on this provider",
        "BucketAlreadyOwnedByYou" => "You already have a bucket with that name",
        "BucketNotEmpty" => BUCKET_NOT_EMPTY,
        "InvalidBucketName" => "That isn't a valid bucket name",
        "TooManyBuckets" => "This account can't have more buckets",
        _ => "",
    };
    if !plain.is_empty() {
        return plain.to_owned();
    }
    let summary = match kind {
        ErrorKind::Unsupported => "This provider doesn't support that",
        ErrorKind::Credentials => "The access key or secret key was rejected",
        ErrorKind::AccessDenied => "Access denied",
        ErrorKind::NotFound => "Not found",
        ErrorKind::WrongRegion => "The bucket is in a different region",
        _ => "",
    };
    let detail = if !provider_message.is_empty() {
        provider_message.to_owned()
    } else if !code.is_empty() {
        code.to_owned()
    } else if let Some(status) = status {
        format!("HTTP {status}")
    } else {
        "Unknown error".to_owned()
    };
    if summary.is_empty() {
        detail
    } else if provider_message.is_empty() || provider_message.eq_ignore_ascii_case(summary) {
        summary.to_owned()
    } else {
        format!("{summary}: {detail}")
    }
}

/// ": a: b" from an error's sources, without repeats, the connector's
/// "io:"/"other:" category prefixes, or trailing periods.
fn source_chain(mut error: Option<&dyn StdError>) -> String {
    let mut out = String::new();
    while let Some(current) = error {
        let text = current.to_string();
        let text = ["other: ", "io: ", "timeout: ", "user: "]
            .iter()
            .find_map(|prefix| text.strip_prefix(prefix))
            .unwrap_or(&text)
            .trim_end_matches('.');
        if !text.is_empty() && !out.contains(text) {
            out.push_str(": ");
            out.push_str(text);
        }
        error = current.source();
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_by_code_before_status() {
        assert_eq!(classify("SignatureDoesNotMatch", Some(403)), ErrorKind::Credentials);
        assert_eq!(classify("", Some(403)), ErrorKind::AccessDenied);
        assert_eq!(classify("PermanentRedirect", Some(301)), ErrorKind::WrongRegion);
        assert_eq!(classify("", Some(500)), ErrorKind::Service);
    }

    #[test]
    fn describes_with_provider_detail() {
        assert_eq!(describe(ErrorKind::AccessDenied, "AccessDenied", "", Some(403)), "Access denied");
        assert_eq!(
            describe(ErrorKind::Service, "SlowDown", "Please reduce your request rate.", Some(503)),
            "Please reduce your request rate."
        );
        assert_eq!(describe(ErrorKind::Service, "", "", Some(500)), "HTTP 500");
    }
}
