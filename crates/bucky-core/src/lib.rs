//! Everything Bucky does that is not drawing: connection settings, credentials,
//! the S3 client, listing helpers and the transfer engine. Nothing here depends
//! on the UI toolkit, so it is tested on its own.

mod timeouts;

pub mod acl;
pub mod bucket_list;
pub mod config;
pub mod credentials;
pub mod drag_out;
pub mod error;
pub mod format;
pub mod listing;
pub mod paths;
pub mod s3;
pub mod selection;
pub mod session;
pub mod tabs;
pub mod transfers;

mod claims;

use std::sync::LazyLock;

use tokio::runtime::Runtime;

use crate::error::Result;

/// The process-wide I/O runtime. Two worker threads are enough to keep many
/// network transfers busy; the UI runs on its own executor and only awaits the
/// futures returned by [`spawn`].
static RUNTIME: LazyLock<Runtime> = LazyLock::new(|| {
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(2)
        .max_blocking_threads(8)
        .thread_name("bucky-io")
        .enable_all()
        .build()
        .expect("failed to start the I/O runtime")
});

pub fn runtime() -> &'static Runtime {
    &RUNTIME
}

/// Start `work` on the I/O runtime now; the returned future, awaitable from
/// any executor, yields its result. The work keeps running if that future is
/// dropped.
pub fn spawn<T: Send + 'static>(
    work: impl Future<Output = Result<T>> + Send + 'static,
) -> impl Future<Output = Result<T>> + Send + 'static {
    let handle = RUNTIME.spawn(work);
    async move { handle.await? }
}
