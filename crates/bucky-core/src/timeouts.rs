//! When to give up on a server that has stopped responding.
//!
//! A limit here never covers a whole request, however long that takes. It covers silence: the time since the server
//! last took a piece of the request or sent a piece of the answer. Time Bucky itself needs, to read the file it
//! uploads or to write what it downloads, doesn't count.
//!
//! The SDK's own limits don't fit. Its read and attempt timeouts include sending the body, so they would end any
//! upload that is slow enough. Its stalled stream protection gives up after 6 seconds without progress, which a slow
//! uplink exceeds between two writes to the socket, and doesn't cover the wait for an answer.

use std::fmt;
use std::pin::Pin;
use std::sync::{Arc, Mutex};
use std::task::{Context, Poll, ready};
use std::time::Duration;

use aws_sdk_s3::config::interceptors::{BeforeTransmitInterceptorContextMut, InterceptorContext};
use aws_sdk_s3::config::retry::{ClassifyRetry, RetryAction};
use aws_sdk_s3::config::{ConfigBag, Intercept, RuntimeComponents};
use aws_sdk_s3::error::{BoxError, ConnectorError};
use aws_smithy_runtime_api::client::connection::CaptureSmithyConnection;
use aws_smithy_runtime_api::client::http::{HttpConnector, HttpConnectorFuture, SharedHttpConnector};
use aws_smithy_runtime_api::client::orchestrator::{HttpRequest, Metadata};
use aws_smithy_runtime_api::client::retries::classifiers::RetryClassifierPriority;
use aws_smithy_types::body::SdkBody;
use bytes::Bytes;
use http_body::{Body, Frame, SizeHint};
use tokio::time::{Instant, Sleep};

/// For setting up a connection, TLS included.
pub(crate) const CONNECT_LIMIT: Duration = Duration::from_secs(10);
/// For requests that are little work for the server, and for a download between two pieces. A page of a huge listing
/// can take a while, but the proxies in front of most services cut it off after 60 to 100 seconds themselves.
const ANSWER_LIMIT: Duration = Duration::from_secs(2 * 60);
/// For sending contents. What was written to the socket may still be on its way: the system buffers up to 4 MB for a
/// connection, a proxy or tunnel on the way some more, and nothing tells how much of that has arrived. On a working
/// uplink of 64 kbit/s an upload was silent for 2 minutes.
const UPLOAD_LIMIT: Duration = Duration::from_secs(5 * 60);
/// For requests that have the server work through up to 5 GB of contents or 1000 objects before it answers, and for an
/// upload that is silent while others move. They share the line, so on a slow one each has to wait its turn: with 16
/// on an uplink of 1 Mbit/s, one was silent for 7 minutes.
const WORK_LIMIT: Duration = Duration::from_secs(15 * 60);

/// How long a request may wait in silence, and what then.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Patience {
    limit: Duration,
    /// Whether the SDK may send the request again. Contents can be sent twice without harm, and a new connection helps
    /// when the old one died with the network it was on. Other requests only make the user wait several times as
    /// long, and a copy or completion may still be going on.
    repeat: bool,
}

impl Patience {
    fn new(operation: &str, sends_contents: bool) -> Self {
        match operation {
            "PutObject" | "UploadPart" if sends_contents => Self { limit: UPLOAD_LIMIT, repeat: true },
            "CopyObject" | "UploadPartCopy" | "CompleteMultipartUpload" | "DeleteObjects" => {
                Self { limit: WORK_LIMIT, repeat: false }
            }
            _ => Self { limit: ANSWER_LIMIT, repeat: false },
        }
    }
}

/// The server was silent for as long as its request allowed.
#[derive(Debug)]
struct Silence(Patience);

impl fmt::Display for Silence {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "no response for {:?}", self.0.limit)
    }
}

impl std::error::Error for Silence {}

fn silence<'a>(mut error: &'a (dyn std::error::Error + 'static)) -> Option<&'a Silence> {
    loop {
        if let Some(silence) = error.downcast_ref() {
            return Some(silence);
        }
        error = error.source()?;
    }
}

/// Whether `error` comes from giving up on a silent server. What the request asked for may have been done, or may
/// still be.
pub(crate) fn is_silence(error: &(dyn std::error::Error + 'static)) -> bool {
    silence(error).is_some()
}

/// Tells [`Watched`] what it is sending, and the SDK what not to repeat.
#[derive(Debug)]
pub(crate) struct Timeouts;

impl Intercept for Timeouts {
    fn name(&self) -> &'static str {
        "Timeouts"
    }

    fn modify_before_transmit(
        &self,
        context: &mut BeforeTransmitInterceptorContextMut<'_>,
        _: &RuntimeComponents,
        config: &mut ConfigBag,
    ) -> Result<(), BoxError> {
        let operation = config.load::<Metadata>().map_or("", Metadata::name);
        let request = context.request_mut();
        let patience = Patience::new(operation, request.body().content_length() != Some(0));
        request.add_extension(patience);
        Ok(())
    }
}

impl ClassifyRetry for Timeouts {
    fn classify_retry(&self, context: &InterceptorContext) -> RetryAction {
        let Some(Err(error)) = context.output_or_error() else { return RetryAction::NoActionIndicated };
        match silence(error) {
            Some(Silence(patience)) if !patience.repeat => RetryAction::RetryForbidden,
            _ => RetryAction::NoActionIndicated,
        }
    }

    fn name(&self) -> &'static str {
        "Timeouts"
    }

    fn priority(&self) -> RetryClassifierPriority {
        RetryClassifierPriority::run_after(RetryClassifierPriority::transient_error_classifier())
    }
}

/// A connector that gives up on a request once the server has been silent for too long.
#[derive(Debug)]
pub(crate) struct Watched {
    connector: SharedHttpConnector,
    line: Arc<Line>,
}

impl Watched {
    pub(crate) fn new(connector: impl HttpConnector + 'static) -> Self {
        let (anything, uploads) = (Mutex::new(Instant::now()), Mutex::new(Instant::now()));
        Self { connector: SharedHttpConnector::new(connector), line: Arc::new(Line { anything, uploads }) }
    }
}

impl HttpConnector for Watched {
    fn call(&self, mut request: HttpRequest) -> HttpConnectorFuture {
        let patience = request.extension().copied().unwrap_or(Patience::new("", false));
        let connection = request.extension::<CaptureSmithyConnection>().cloned();
        let waiting = Waiting {
            since: Arc::new(Mutex::new(Some(Instant::now()))),
            line: self.line.clone(),
            upload: patience.repeat,
        };
        let body = request.take_body();
        *request.body_mut() = SdkBody::from_body_1_x(Sending { body, rest: Bytes::new(), waiting: waiting.clone() });
        let answer = self.connector.call(request);
        HttpConnectorFuture::new(async move {
            tokio::select! {
                answer = answer => {
                    let mut answer = answer?;
                    waiting.moved();
                    let body = answer.take_body();
                    let timer = Box::pin(tokio::time::sleep(patience.limit));
                    let body = Receiving { body, patience, timer, waiting: false, line: waiting.line, connection };
                    *answer.body_mut() = SdkBody::from_body_1_x(body);
                    Ok(answer)
                }
                () = waiting.exceeds(patience.limit) => {
                    waiting.line.close_if_dead(connection.as_ref());
                    Err(ConnectorError::timeout(Silence(patience).into()))
                }
            }
        })
    }
}

/// What all requests of a client share: the way to the server, and with HTTP/2 also the connection. That is one for
/// each host, so one for each bucket when buckets are addressed by host name.
#[derive(Debug)]
struct Line {
    /// When a piece of any request or answer last moved.
    anything: Mutex<Instant>,
    /// When a piece of any upload last did.
    uploads: Mutex<Instant>,
}

impl Line {
    /// Keep other requests off a connection that went silent, which HTTP/2 would send them all over. While anything
    /// still moves it isn't dead but busy, and the line may be too slow to set up another one in time.
    fn close_if_dead(&self, connection: Option<&CaptureSmithyConnection>) {
        if self.anything.lock().unwrap().elapsed() < ANSWER_LIMIT {
            return;
        }
        if let Some(connection) = connection.and_then(CaptureSmithyConnection::get) {
            connection.poison();
        }
    }
}

/// How long the server keeps a request waiting.
#[derive(Clone)]
struct Waiting {
    /// `None` while the server waits for Bucky to read more of the body.
    since: Arc<Mutex<Option<Instant>>>,
    line: Arc<Line>,
    /// Whether this is an upload, which waits for the others.
    upload: bool,
}

impl Waiting {
    fn moved(&self) {
        let now = Instant::now();
        *self.since.lock().unwrap() = Some(now);
        *self.line.anything.lock().unwrap() = now;
        if self.upload {
            *self.line.uploads.lock().unwrap() = now;
        }
    }

    fn paused(&self) {
        *self.since.lock().unwrap() = None;
    }

    /// Return once the server has been silent for `limit`.
    async fn exceeds(&self, limit: Duration) {
        let mut left = limit;
        while !left.is_zero() {
            tokio::time::sleep(left).await;
            let waited = self.since.lock().unwrap().map_or(Duration::ZERO, |since| since.elapsed());
            left = limit.saturating_sub(waited);
            if self.upload {
                let others = limit.saturating_sub(self.line.uploads.lock().unwrap().elapsed());
                left = left.max(others).min(WORK_LIMIT.saturating_sub(waited));
            }
        }
    }
}

/// The body of a request, noting when the connection takes a piece of it.
struct Sending {
    body: SdkBody,
    /// Read from `body` and not taken yet. Contents held in memory come as one piece of many megabytes, so they are
    /// cut up here: the connection would take them all at once, and nothing would be seen to move after that.
    rest: Bytes,
    waiting: Waiting,
}

/// The most the connection gets of a body at a time.
const PIECE: usize = 128 * 1024;

impl Body for Sending {
    type Data = Bytes;
    type Error = BoxError;

    fn poll_frame(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Result<Frame<Bytes>, BoxError>>> {
        let this = &mut *self;
        if this.rest.is_empty() {
            match Pin::new(&mut this.body).poll_frame(cx) {
                Poll::Pending => {
                    this.waiting.paused();
                    return Poll::Pending;
                }
                Poll::Ready(Some(Ok(frame))) if frame.is_data() => this.rest = frame.into_data().unwrap_or_default(),
                end => {
                    this.waiting.moved();
                    return end;
                }
            }
        }
        this.waiting.moved();
        let piece = this.rest.split_to(this.rest.len().min(PIECE));
        Poll::Ready(Some(Ok(Frame::data(piece))))
    }

    fn is_end_stream(&self) -> bool {
        self.rest.is_empty() && self.body.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        let (body, rest) = (self.body.size_hint(), self.rest.len() as u64);
        let mut hint = SizeHint::new();
        if let Some(upper) = body.upper() {
            hint.set_upper(upper + rest);
        }
        hint.set_lower(body.lower() + rest);
        hint
    }
}

/// The body of an answer, which fails when the next piece doesn't come. The timer runs from when a reader starts to
/// wait for that piece until it comes. Readers don't stop in between: they wait on or drop the body.
struct Receiving {
    body: SdkBody,
    patience: Patience,
    timer: Pin<Box<Sleep>>,
    /// Whether `timer` runs.
    waiting: bool,
    line: Arc<Line>,
    connection: Option<CaptureSmithyConnection>,
}

impl Body for Receiving {
    type Data = Bytes;
    type Error = BoxError;

    fn poll_frame(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Result<Frame<Bytes>, BoxError>>> {
        let this = &mut *self;
        if let Poll::Ready(frame) = Pin::new(&mut this.body).poll_frame(cx) {
            this.waiting = false;
            if let Some(Ok(_)) = &frame {
                *this.line.anything.lock().unwrap() = Instant::now();
            }
            return Poll::Ready(frame);
        }
        if !this.waiting {
            this.waiting = true;
            this.timer.as_mut().reset(Instant::now() + this.patience.limit);
        }
        ready!(this.timer.as_mut().poll(cx));
        this.line.close_if_dead(this.connection.as_ref());
        Poll::Ready(Some(Err(Silence(this.patience).into())))
    }

    fn is_end_stream(&self) -> bool {
        self.body.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        self.body.size_hint()
    }
}

#[cfg(test)]
mod tests {
    use std::collections::VecDeque;
    use std::sync::atomic::{AtomicU32, Ordering::Relaxed};

    use aws_sdk_s3::config::http::HttpResponse;
    use aws_sdk_s3::primitives::ByteStream;
    use aws_smithy_runtime_api::client::connection::ConnectionMetadata;
    use aws_smithy_runtime_api::client::http::http_client_fn;

    use tokio_util::sync::CancellationToken;

    use super::*;
    use crate::config::{Connection, Provider};
    use crate::credentials::Credentials;
    use crate::error::{Error, ErrorKind};
    use crate::session::{ObjectMetadata, Session};

    const MINUTE: Duration = Duration::from_secs(60);
    const HOUR: Duration = Duration::from_secs(60 * 60);
    const FOREVER: Duration = Duration::from_secs(365 * 24 * 60 * 60);

    /// The time in these tests is tokio's paused clock: it jumps to the next timer whenever nothing else is left to do.
    struct Server {
        session: Session,
        requests: Arc<AtomicU32>,
        /// How often the connection was closed for further requests.
        closed: Arc<AtomicU32>,
        started: Instant,
    }

    impl Server {
        /// `answer` gets each request and its number, counted from 1.
        fn new<F>(answer: impl Fn(HttpRequest, u32) -> F + Send + Sync + 'static) -> Self
        where
            F: Future<Output = Answer> + Send + 'static,
        {
            struct Fake<A>(A);
            impl<A> fmt::Debug for Fake<A> {
                fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                    f.write_str("Fake")
                }
            }
            impl<A: Fn(HttpRequest) -> HttpConnectorFuture + Send + Sync> HttpConnector for Fake<A> {
                fn call(&self, request: HttpRequest) -> HttpConnectorFuture {
                    self.0(request)
                }
            }

            let requests = Arc::new(AtomicU32::new(0));
            let closed = Arc::new(AtomicU32::new(0));
            let (count, poisoned) = (requests.clone(), closed.clone());
            let fake = Fake(move |request: HttpRequest| {
                let poisoned = poisoned.clone();
                request.extension::<CaptureSmithyConnection>().unwrap().set_connection_retriever(move || {
                    let poisoned = poisoned.clone();
                    let poison = move || _ = poisoned.fetch_add(1, Relaxed);
                    Some(ConnectionMetadata::builder().proxied(false).poison_fn(poison).build())
                });
                let answer = answer(request, count.fetch_add(1, Relaxed) + 1);
                HttpConnectorFuture::new(answer)
            });
            let connector = SharedHttpConnector::new(Watched::new(fake));
            let credentials =
                Credentials { access_key_id: "key".into(), secret_access_key: "secret".into(), session_token: None };
            let mut connection = Connection::new("test", Provider::Custom);
            connection.endpoint = "http://localhost".into();
            let session = Session::new(&connection, credentials).unwrap();
            let session = session.with_http_client(http_client_fn(move |_, _| connector.clone()));
            Self { session, requests, closed, started: Instant::now() }
        }

        async fn put(&self, key: &str, body: impl Fn() -> Paced + Send + Sync + 'static) -> Result<(), Error> {
            let body = ByteStream::new(SdkBody::retryable(move || SdkBody::from_body_1_x(body())));
            self.session.put("b", key, &ObjectMetadata::default(), body, 1).await
        }

        /// How many requests came, and the minutes that took.
        fn seen(&self) -> (u32, u64) {
            (self.requests.load(Relaxed), self.started.elapsed().as_secs() / 60)
        }
    }

    /// A body whose pieces come one by one, each after a wait.
    struct Paced {
        waits: VecDeque<Duration>,
        piece: &'static str,
        timer: Option<Pin<Box<Sleep>>>,
    }

    fn paced(piece: &'static str, waits: impl IntoIterator<Item = Duration>) -> Paced {
        Paced { waits: waits.into_iter().collect(), piece, timer: None }
    }

    impl Body for Paced {
        type Data = Bytes;
        type Error = BoxError;

        fn poll_frame(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Result<Frame<Bytes>, BoxError>>> {
            if self.timer.is_none() {
                let Some(wait) = self.waits.pop_front() else { return Poll::Ready(None) };
                self.timer = Some(Box::pin(tokio::time::sleep(wait)));
            }
            ready!(self.timer.as_mut().unwrap().as_mut().poll(cx));
            self.timer = None;
            Poll::Ready(Some(Ok(Frame::data(Bytes::from_static(self.piece.as_bytes())))))
        }
    }

    type Answer = Result<HttpResponse, ConnectorError>;

    fn ok(body: SdkBody) -> Answer {
        Ok(HttpResponse::new(200.try_into().unwrap(), body))
    }

    /// Take the whole body, resting after every 128 KiB or less.
    async fn take(request: HttpRequest, rest: Duration) {
        let mut body = ByteStream::new(request.into_body());
        while let Some(piece) = body.next().await {
            tokio::time::sleep(rest * piece.unwrap().len().div_ceil(PIECE) as u32).await;
        }
    }

    fn assert_gave_up<T: fmt::Debug>(result: Result<T, Error>) {
        let error = result.unwrap_err();
        assert_eq!((error.kind(), error.is_unanswered()), (ErrorKind::Network, true), "{error}");
    }

    #[tokio::test(start_paused = true)]
    async fn an_upload_that_moves_is_never_cut_off() {
        // A line so slow that the connection takes the next piece just within the limit.
        let slow_line = Server::new(|request, _| async {
            take(request, UPLOAD_LIMIT - MINUTE).await;
            ok(SdkBody::empty())
        });
        slow_line.put("k", || paced("x", [Duration::ZERO; 30])).await.unwrap();
        assert_eq!(slow_line.seen(), (1, 120));

        // A part of a copy between connections, held in memory as a whole.
        let slow_line = Server::new(|request, _| async {
            take(request, UPLOAD_LIMIT - MINUTE).await;
            ok(SdkBody::empty())
        });
        let part = ByteStream::from(vec![0; 30 * PIECE]);
        slow_line.session.put("b", "k", &ObjectMetadata::default(), part, 1).await.unwrap();
        assert_eq!(slow_line.seen(), (1, 120));

        // A file that is slow to read.
        let slow_disk = Server::new(|request, _| async {
            take(request, Duration::ZERO).await;
            tokio::time::sleep(UPLOAD_LIMIT - MINUTE).await;
            ok(SdkBody::empty())
        });
        slow_disk.put("k", || paced("x", [HOUR; 3])).await.unwrap();
        assert_eq!(slow_disk.seen(), (1, 184));
    }

    #[tokio::test(start_paused = true)]
    async fn an_upload_waits_longer_while_others_move() {
        for (silence, waits) in [(WORK_LIMIT - MINUTE, true), (WORK_LIMIT + MINUTE, false)] {
            let server = Server::new(move |request, _| async move {
                let starved = request.uri().contains("starved");
                take(request, if starved { Duration::ZERO } else { UPLOAD_LIMIT - MINUTE }).await;
                tokio::time::sleep(if starved { silence } else { Duration::ZERO }).await;
                ok(SdkBody::empty())
            });
            let (starved, other) = tokio::join!(
                server.put("starved", || paced("x", [Duration::ZERO; 3])),
                server.put("other", || paced("x", [Duration::ZERO; 30])),
            );
            other.unwrap();
            if waits {
                starved.unwrap();
                assert_eq!(server.seen(), (2, 120));
            } else {
                assert_gave_up(starved);
                assert_eq!(server.seen(), (1 + 4, 120));
            }
        }
    }

    #[tokio::test(start_paused = true)]
    async fn an_upload_waits_only_for_uploads_that_move() {
        let server = Server::new(|request, _| async move {
            if request.uri().contains("refused") {
                return Err(ConnectorError::user("refused".into()));
            }
            if request.method() == "GET" {
                return ok(SdkBody::from("<ListAllMyBucketsResult/>"));
            }
            std::future::pending().await
        });
        let others = async {
            loop {
                tokio::time::sleep(MINUTE).await;
                server.put("refused", || paced("x", [Duration::ZERO])).await.unwrap_err();
                server.session.list_buckets().await.unwrap();
            }
        };
        tokio::select! {
            silent = server.put("silent", || paced("x", [Duration::ZERO])) => assert_gave_up(silent),
            () = others => {}
        }
        assert_eq!(server.started.elapsed().as_secs() / 60, 20);
    }

    #[tokio::test(start_paused = true)]
    async fn an_upload_that_moves_keeps_the_connection_but_no_listing_waiting() {
        let server = Server::new(|request, _| async move {
            take(request, MINUTE).await;
            std::future::pending().await
        });
        let listings = async {
            // The last piece is taken after 3 minutes.
            for (minutes, closed) in [(2, 0), (4, 0), (6, 1)] {
                assert_gave_up(server.session.list_buckets().await);
                assert_eq!((server.seen().1, server.closed.load(Relaxed)), (minutes, closed));
            }
        };
        tokio::select! {
            _ = server.put("k", || paced("x", [Duration::ZERO; 4])) => panic!("the upload ended first"),
            () = listings => {}
        }
    }

    #[tokio::test(start_paused = true)]
    async fn only_a_connection_on_which_nothing_moves_is_closed() {
        let closed = |server: &Server| server.closed.load(Relaxed);
        // Nothing comes, or the answer stops in the middle.
        let dead = Server::new(|_, number| async move {
            if number == 1 {
                std::future::pending::<()>().await;
            }
            ok(SdkBody::from_body_1_x(paced("<ListAllMyBucketsResult>", [Duration::ZERO, FOREVER])))
        });
        for times in 1..=2 {
            assert_gave_up(dead.session.list_buckets().await);
            assert_eq!(closed(&dead), times);
        }

        // A listing that waits behind the contents of a download, until those stop too.
        let busy = Server::new(|request, _| async move {
            if !request.uri().contains("download") {
                std::future::pending::<()>().await;
            }
            ok(SdkBody::from_body_1_x(paced("x", [MINUTE, MINUTE, MINUTE, FOREVER])))
        });
        let download = async {
            let mut body = busy.session.get("b", "download").await.unwrap();
            while body.next().await.unwrap().is_ok() {}
        };
        let listing = async {
            assert_gave_up(busy.session.list_buckets().await);
            assert_eq!((closed(&busy), busy.seen()), (0, (2, 2)));
        };
        tokio::join!(download, listing);
        assert_eq!((closed(&busy), busy.seen()), (1, (2, 5)));
    }

    #[tokio::test(start_paused = true)]
    async fn parts_are_sent_again_and_copies_are_not() {
        const STARTED: &str = "<InitiateMultipartUploadResult><UploadId>u</UploadId></InitiateMultipartUploadResult>";
        const LARGE: u64 = 6 << 30;
        // Silent when it gets contents or has to copy some, which are the PUT requests. It has no grants and tags.
        let server = || {
            let puts = Arc::new(AtomicU32::new(0));
            let count = puts.clone();
            let server = Server::new(move |request, _| {
                let count = count.clone();
                async move {
                    match request.method() {
                        "PUT" => {
                            count.fetch_add(1, Relaxed);
                            std::future::pending().await
                        }
                        "GET" => Ok(HttpResponse::new(501.try_into().unwrap(), SdkBody::empty())),
                        "HEAD" => ok(SdkBody::empty()).map(|mut answer| {
                            answer.headers_mut().insert("content-length", LARGE.to_string());
                            answer
                        }),
                        _ => ok(SdkBody::from(STARTED)),
                    }
                }
            });
            (server, puts)
        };
        let seen = |(server, puts): &(Server, Arc<AtomicU32>)| (puts.load(Relaxed), server.seen().1);
        let (metadata, cancel) = (ObjectMetadata::default(), CancellationToken::new());

        let uploads = server();
        let upload = uploads.0.session.start_multipart("b", "k", &metadata, &[]).await.unwrap();
        assert_gave_up(upload.upload_part(1, ByteStream::from_static(b"x"), 1).await);
        assert_eq!(seen(&uploads), (4, 20));

        // In one request, and in parts.
        for size in [1, LARGE] {
            let copies = server();
            assert_gave_up(copies.0.session.copy("b", "from", "b", "to", size, &cancel).await);
            assert_eq!(seen(&copies), (1, 15));
        }
    }

    #[tokio::test(start_paused = true)]
    async fn an_upload_that_stops_is_sent_again_before_it_fails() {
        // Nothing is taken after the first piece, or everything is and no answer comes.
        for rest in [FOREVER, Duration::ZERO] {
            let server = Server::new(move |request, _| async move {
                take(request, rest).await;
                std::future::pending().await
            });
            assert_gave_up(server.put("k", || paced("x", [Duration::ZERO; 3])).await);
            assert_eq!(server.seen(), (4, 20));
        }

        let recovers = Server::new(|request, number| async move {
            take(request, if number == 1 { FOREVER } else { Duration::ZERO }).await;
            ok(SdkBody::empty())
        });
        recovers.put("k", || paced("x", [Duration::ZERO; 3])).await.unwrap();
        assert_eq!(recovers.seen(), (2, 5));
    }

    #[tokio::test(start_paused = true)]
    async fn other_requests_are_asked_once() {
        let silent = || Server::new(|_, _| std::future::pending());
        let server = silent();
        assert_gave_up(server.session.list_buckets().await);
        assert_eq!(server.seen(), (1, 2));
        // An empty object has no contents that could still be on their way.
        let server = silent();
        assert_gave_up(server.session.create_folder("b", "new/").await);
        assert_eq!(server.seen(), (1, 2));
        let server = silent();
        assert_gave_up(server.session.delete_batch("b", &["k".into()]).await);
        assert_eq!(server.seen(), (1, 15));

        // An answer that stops in the middle.
        let server = Server::new(|_, _| async {
            ok(SdkBody::from_body_1_x(paced("<ListAllMyBucketsResult>", [Duration::ZERO, FOREVER])))
        });
        assert_gave_up(server.session.list_buckets().await);
        assert_eq!(server.seen(), (1, 2));
    }

    #[tokio::test(start_paused = true)]
    async fn a_download_waits_for_the_next_piece_only_while_bucky_does() {
        let waits = [ANSWER_LIMIT - Duration::from_secs(1), ANSWER_LIMIT - Duration::from_secs(1), FOREVER];
        let server = Server::new(move |_, _| async move { ok(SdkBody::from_body_1_x(paced("x", waits))) });
        let mut body = server.session.get("b", "k").await.unwrap();
        for _ in 0..2 {
            body.next().await.unwrap().unwrap();
            // A slow disk, or the upload half of a copy between connections.
            tokio::time::sleep(HOUR).await;
        }
        assert_eq!(server.seen(), (1, 123));
        let error = body.next().await.unwrap().unwrap_err();
        assert_gave_up::<()>(Err(Error::broke_off("The download", &error)));
        assert_eq!(server.seen(), (1, 125));
    }

    #[tokio::test(start_paused = true)]
    async fn a_completion_without_an_answer_is_neither_repeated_nor_aborted() {
        const STARTED: &str = "<InitiateMultipartUploadResult><UploadId>u</UploadId></InitiateMultipartUploadResult>";
        const COMPLETED: &str = "<CompleteMultipartUploadResult/>";
        let server = Server::new(|_, number| async move {
            if number > 1 {
                std::future::pending::<()>().await;
            }
            ok(SdkBody::from(STARTED))
        });
        let upload = server.session.start_multipart("b", "k", &ObjectMetadata::default(), &[]).await.unwrap();
        let error = upload.finish(Ok(Vec::new())).await.unwrap_err();
        assert_eq!(error.kind(), ErrorKind::Network);
        assert_eq!(server.seen(), (2, 15), "the server may still be putting the parts together");

        // Some servers send a space now and then until they are done.
        let server = Server::new(|_, number| async move {
            if number == 1 {
                return ok(SdkBody::from(STARTED));
            }
            let spaces = std::iter::repeat_n((" ", MINUTE), 60);
            let answer = spaces.chain([(COMPLETED, MINUTE)]);
            ok(SdkBody::from_body_1_x(Chain(answer.map(|(piece, wait)| paced(piece, [wait])).collect())))
        });
        let upload = server.session.start_multipart("b", "k", &ObjectMetadata::default(), &[]).await.unwrap();
        upload.finish(Ok(Vec::new())).await.unwrap();
        assert_eq!(server.seen(), (2, 61));
    }

    /// One body after the other.
    struct Chain(VecDeque<Paced>);

    impl Body for Chain {
        type Data = Bytes;
        type Error = BoxError;

        fn poll_frame(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Result<Frame<Bytes>, BoxError>>> {
            while let Some(first) = self.0.front_mut() {
                match ready!(Pin::new(first).poll_frame(cx)) {
                    None => drop(self.0.pop_front()),
                    frame => return Poll::Ready(frame),
                }
            }
            Poll::Ready(None)
        }
    }
}
