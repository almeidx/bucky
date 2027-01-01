//! Runs against a real S3-compatible endpoint. Skipped unless
//! `BUCKY_TEST_S3_ENDPOINT`, `_ACCESS_KEY`, `_SECRET_KEY` and `_BUCKET` are
//! set; `scripts/garage-podman.sh test` starts a local server and sets them.

use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use bucky_core::acl::{Grant, Grantee, Permission};
use bucky_core::config::{Connection, Provider};
use bucky_core::credentials::Credentials;
use bucky_core::drag_out::DragState;
use bucky_core::error::ErrorKind;
use bucky_core::listing::EntryKind;
use bucky_core::session::{ObjectMetadata, Session};
use bucky_core::transfers::{BucketDeletion, CopySource, JobStatus, RemoteItem, Total, Transfers};

struct Target {
    session: Arc<Session>,
    /// The same storage as another connection, so copies between the two
    /// can't be left to the provider.
    other: Arc<Session>,
    bucket: String,
    /// A unique prefix per test run, removed at the end.
    root: String,
}

fn target() -> Option<Target> {
    let var = |name: &str| std::env::var(format!("BUCKY_TEST_S3_{name}")).ok().filter(|v| !v.is_empty());
    let (endpoint, access, secret, bucket) = (var("ENDPOINT")?, var("ACCESS_KEY")?, var("SECRET_KEY")?, var("BUCKET")?);
    let connect = || {
        let mut connection = Connection::new("test", Provider::Custom);
        connection.endpoint = endpoint.clone();
        connection.region = var("REGION").unwrap_or_default();
        connection.ca_bundle = var("CUSTOM_CA_BUNDLE").map(Into::into);
        let credentials =
            Credentials { access_key_id: access.clone(), secret_access_key: secret.clone(), session_token: None };
        Arc::new(Session::new(&connection, credentials).expect("session"))
    };
    let root = format!("bucky-it-{}/", uuid::Uuid::new_v4());
    Some(Target { session: connect(), other: connect(), bucket, root })
}

async fn wait(transfers: &Transfers, id: u64) -> bucky_core::transfers::JobSnapshot {
    loop {
        let snap = transfers.snapshot(id).expect("job exists");
        if snap.status.is_finished() {
            return snap;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
}

/// `len` bytes that repeat too irregularly for a missing or misplaced piece to go unseen.
fn pattern(len: usize) -> Vec<u8> {
    (0..len).map(|i| (i * 31 % 251) as u8).collect()
}

fn write_file(path: &Path, len: usize) {
    std::fs::write(path, pattern(len)).unwrap();
}

/// Every path below `dir`.
fn walk(dir: &Path) -> Vec<std::path::PathBuf> {
    let mut out = Vec::new();
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            out.extend(walk(&path));
        }
        out.push(path);
    }
    out
}

#[test]
fn end_to_end() {
    let Some(t) = target() else {
        eprintln!("skipping: BUCKY_TEST_S3_* not set");
        return;
    };
    bucky_core::runtime().block_on(run(t));
}

async fn run(t: Target) {
    let (session, bucket, root) = (t.session.clone(), t.bucket.clone(), t.root.clone());
    session.verify(Some(&bucket)).await.expect("credentials work");
    let buckets = session.list_buckets().await.expect("list buckets");
    assert!(buckets.contains(&bucket), "test bucket is listed");

    let transfers = Transfers::new(4);
    let local = tempfile::tempdir().unwrap();
    let tree = local.path().join("tree");
    std::fs::create_dir_all(tree.join("nested")).unwrap();
    write_file(&tree.join("small.bin"), 1000);
    write_file(&tree.join("nested/big.bin"), 40 * 1024 * 1024 + 123);
    let single = local.path().join("hello world.txt");
    std::fs::write(&single, "hello").unwrap();

    // Upload a folder (multipart for the big file) and a single file.
    let id = transfers.upload(session.clone(), bucket.clone(), root.clone(), vec![tree, single]);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert_eq!(snap.items_done, 3);
    assert_eq!(snap.total, Total::Counted { items: 3, bytes: snap.bytes_done });

    // The listing shows the folder and the file, rolled up.
    let page = session.list_page(&bucket, &root, false, None).await.unwrap();
    let mut names: Vec<(&str, EntryKind)> = page.entries.iter().map(|e| (&*e.name, e.kind)).collect();
    names.sort();
    assert_eq!(names, [("hello world.txt", EntryKind::File), ("tree/", EntryKind::Folder)]);

    let info = session.head(&bucket, &format!("{root}tree/nested/big.bin")).await.unwrap();
    assert_eq!(info.size, 40 * 1024 * 1024 + 123);

    // Create a folder placeholder; it lists as a folder, not a file.
    session.create_folder(&bucket, &format!("{root}empty/")).await.unwrap();
    let page = session.list_page(&bucket, &root, false, None).await.unwrap();
    assert!(page.entries.iter().any(|e| &*e.name == "empty/" && e.is_folder()));
    let inside = session.list_page(&bucket, &format!("{root}empty/"), false, None).await.unwrap();
    assert!(inside.entries.is_empty());

    // Rename a file, then a folder.
    let from = RemoteItem { key: format!("{root}hello world.txt"), size: 5 };
    let id = transfers.rename(session.clone(), bucket.clone(), from, "renamed+ü.txt".into());
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    assert!(session.exists(&bucket, &format!("{root}renamed+ü.txt")).await.unwrap());
    assert!(!session.exists(&bucket, &format!("{root}hello world.txt")).await.unwrap());

    let from = RemoteItem { key: format!("{root}tree/"), size: 0 };
    let id = transfers.rename(session.clone(), bucket.clone(), from.clone(), "moved".into());
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert!(!session.exists(&bucket, &format!("{root}tree/")).await.unwrap());
    let info = session.head(&bucket, &format!("{root}moved/nested/big.bin")).await.unwrap();
    assert_eq!(info.size, 40 * 1024 * 1024 + 123);

    // Renaming onto an existing name is refused.
    let id = transfers.rename(
        session.clone(),
        bucket.clone(),
        RemoteItem { key: format!("{root}renamed+ü.txt"), size: 5 },
        "moved/nested/big.bin".into(),
    );
    assert!(matches!(wait(&transfers, id).await.status, JobStatus::Failed(_)));

    // Download the folder and the file; contents match what went up.
    let dest = tempfile::tempdir().unwrap();
    let items = vec![
        RemoteItem { key: format!("{root}moved/"), size: 0 },
        RemoteItem { key: format!("{root}renamed+ü.txt"), size: 5 },
    ];
    let id = transfers.download(session.clone(), bucket.clone(), items, dest.path().into());
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert_eq!(std::fs::read_to_string(dest.path().join("renamed+ü.txt")).unwrap(), "hello");
    let big = std::fs::read(dest.path().join("moved/nested/big.bin")).unwrap();
    assert_eq!(big.len(), 40 * 1024 * 1024 + 123);
    assert_eq!(big[1000], (1000 * 31 % 251) as u8);

    // A cancelled download ends as cancelled and leaves nothing behind, not even partial files.
    let dest = tempfile::tempdir().unwrap();
    let items = vec![RemoteItem { key: format!("{root}moved/"), size: 0 }];
    let id = transfers.download(session.clone(), bucket.clone(), items, dest.path().into());
    transfers.cancel(id);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Cancelled);
    let leftovers: Vec<_> = walk(dest.path()).into_iter().filter(|p| p.is_file()).collect();
    assert!(leftovers.is_empty(), "{leftovers:?}");

    // Dragging out downloads into a folder of its own, offered only once it is complete.
    let cache = tempfile::tempdir().unwrap();
    let items = vec![
        RemoteItem { key: format!("{root}moved/"), size: 0 },
        RemoteItem { key: format!("{root}renamed+ü.txt"), size: 5 },
    ];
    let id = transfers.drag_out(session.clone(), bucket.clone(), items.clone(), cache.path().into());
    assert!(transfers.snapshot(id).is_none(), "off the list until its drag leaves the window");
    transfers.reveal(id);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    let complete = cache.path().join(id.to_string());
    assert_eq!(
        transfers.drag_state(id),
        DragState::Ready(vec![(complete.join("moved"), true), (complete.join("renamed+ü.txt"), false)])
    );
    assert_eq!(std::fs::read(complete.join("moved/nested/big.bin")).unwrap().len(), 40 * 1024 * 1024 + 123);
    transfers.discard(id);
    assert_eq!(transfers.drag_state(id), DragState::Gone);

    // One that does not complete offers nothing. Either way the folder is deleted.
    let id = transfers.drag_out(session.clone(), bucket.clone(), items, cache.path().into());
    transfers.reveal(id);
    transfers.cancel(id);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Cancelled);
    assert_eq!(transfers.drag_state(id), DragState::Gone);
    let cancelled = cache.path().join(id.to_string());
    for _ in 0..100 {
        if !complete.exists() && !cancelled.exists() {
            break;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    assert!(!complete.exists() && !cancelled.exists(), "drag-out folders are left behind");

    // Presigned links are full URLs.
    let url = session.presign(&bucket, &format!("{root}renamed+ü.txt"), Duration::from_secs(60)).await.unwrap();
    assert!(url.starts_with("http"));

    // Recursive listing sees every object.
    let page = session.list_page(&bucket, &root, true, None).await.unwrap();
    assert!(page.entries.iter().any(|e| &*e.name == "moved/nested/big.bin"));

    // Edit headers and custom metadata; the contents stay.
    let note = format!("{root}renamed+ü.txt");
    let metadata = ObjectMetadata {
        content_type: Some("text/markdown".into()),
        cache_control: Some("max-age=60".into()),
        content_disposition: Some("attachment".into()),
        content_encoding: None,
        content_language: Some("pt".into()),
        custom: vec![("owner".into(), "cyph".into()), ("project".into(), "bucky".into())],
    };
    session.set_metadata(&bucket, &note, 5, &metadata).await.unwrap();
    let info = session.head(&bucket, &note).await.unwrap();
    assert_eq!(info.metadata, metadata);
    assert_eq!(info.size, 5);

    // Tags, where the provider has them (Garage doesn't).
    let tags = vec![("env".to_owned(), "test".to_owned()), ("team".to_owned(), "storage".to_owned())];
    match session.set_tags(&bucket, &note, &tags).await {
        Ok(()) => {
            assert_eq!(session.tags(&bucket, &note).await.unwrap(), tags);
            session.set_tags(&bucket, &note, &[]).await.unwrap();
            assert!(session.tags(&bucket, &note).await.unwrap().is_empty());
        }
        Err(e) => assert_eq!(e.kind(), ErrorKind::Unsupported, "{e}"),
    }

    // Permissions, where the provider has them (Garage doesn't).
    let everyone = Grant { grantee: Grantee::Everyone, permission: Permission::Read };
    let shared = match session.acl(&bucket, &note).await {
        Ok(mut acl) => {
            acl.grants.push(everyone.clone());
            match session.set_acl(&bucket, &note, &acl).await {
                Ok(()) => {
                    let now = session.acl(&bucket, &note).await.unwrap();
                    assert!(acl.grants.iter().all(|g| now.grants.contains(g)), "{now:?}");
                    // Rewriting the metadata keeps the grants.
                    session.set_metadata(&bucket, &note, 5, &metadata).await.unwrap();
                    assert!(session.acl(&bucket, &note).await.unwrap().grants.contains(&everyone));
                    true
                }
                Err(e) => {
                    assert_eq!(e.kind(), ErrorKind::Unsupported, "{e}");
                    false
                }
            }
        }
        Err(e) => {
            assert_eq!(e.kind(), ErrorKind::Unsupported, "{e}");
            false
        }
    };

    // Move a file and a folder into another folder; the metadata and grants travel with the file.
    session.create_folder(&bucket, &format!("{root}inbox/")).await.unwrap();
    let items = vec![RemoteItem { key: note.clone(), size: 5 }, RemoteItem { key: format!("{root}moved/"), size: 0 }];
    let id = transfers.move_items(session.clone(), bucket.clone(), items, format!("{root}inbox/"));
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert!(!session.exists(&bucket, &note).await.unwrap());
    let moved = format!("{root}inbox/renamed+ü.txt");
    assert_eq!(session.head(&bucket, &moved).await.unwrap().metadata, metadata);
    if shared {
        assert!(session.acl(&bucket, &moved).await.unwrap().grants.contains(&everyone));
    }
    assert!(session.exists(&bucket, &format!("{root}inbox/moved/nested/big.bin")).await.unwrap());
    assert!(!session.exists(&bucket, &format!("{root}moved/")).await.unwrap());

    // Moving a folder into itself fails for that item only.
    let items = vec![RemoteItem { key: format!("{root}inbox/"), size: 0 }];
    let id = transfers.move_items(session.clone(), bucket.clone(), items, format!("{root}inbox/moved/"));
    assert!(matches!(wait(&transfers, id).await.status, JobStatus::Failed(_)));
    assert!(session.exists(&bucket, &format!("{root}inbox/moved/nested/big.bin")).await.unwrap());

    // A move where one item is already taken at the destination moves the rest.
    for folder in ["dup/", "inbox/dup/", "fresh/"] {
        session.create_folder(&bucket, &format!("{root}{folder}")).await.unwrap();
    }
    let items =
        vec![RemoteItem { key: format!("{root}dup/"), size: 0 }, RemoteItem { key: format!("{root}fresh/"), size: 0 }];
    let id = transfers.move_items(session.clone(), bucket.clone(), items, format!("{root}inbox/"));
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Partial, "{:?}", snap.failures);
    assert_eq!((snap.items_done, snap.items_failed), (1, 1));
    assert!(session.exists(&bucket, &format!("{root}inbox/fresh/")).await.unwrap());

    // Copy a file and a folder into another folder: contents, metadata and grants come along,
    // and the originals stay.
    let note = RemoteItem { key: moved.clone(), size: 5 };
    let tree = RemoteItem { key: format!("{root}inbox/moved/"), size: 0 };
    let from = |items: &[&RemoteItem]| CopySource {
        session: session.clone(),
        bucket: bucket.clone(),
        items: items.iter().copied().cloned().collect(),
    };
    let copies = format!("{root}copies/");
    let id = transfers.copy_items(from(&[&note, &tree]), session.clone(), bucket.clone(), copies.clone(), false);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert_eq!((snap.items_done, snap.total), (3, Total::Counted { items: 3, bytes: snap.bytes_done }));
    let copied = format!("{copies}renamed+ü.txt");
    assert_eq!(session.head(&bucket, &copied).await.unwrap().metadata, metadata);
    if shared {
        assert!(session.acl(&bucket, &copied).await.unwrap().grants.contains(&everyone));
    }
    let info = session.head(&bucket, &format!("{copies}moved/nested/big.bin")).await.unwrap();
    assert_eq!(info.size, 40 * 1024 * 1024 + 123);
    assert!(session.exists(&bucket, &moved).await.unwrap());
    assert!(session.exists(&bucket, &format!("{root}inbox/moved/small.bin")).await.unwrap());

    // Names the folder already has are refused, unless replacing them is allowed.
    let id = transfers.copy_items(from(&[&note, &tree]), session.clone(), bucket.clone(), copies.clone(), false);
    let snap = wait(&transfers, id).await;
    assert!(matches!(snap.status, JobStatus::Failed(_)), "{:?}", snap.status);
    assert_eq!((snap.items_done, snap.items_failed), (0, 2));
    let id = transfers.copy_items(from(&[&note]), session.clone(), bucket.clone(), copies.clone(), true);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert_eq!(snap.items_done, 1);

    // Copying into the folder they are in makes duplicates, numbered from the second on.
    let fresh = RemoteItem { key: format!("{root}inbox/fresh/"), size: 0 };
    for (file, folder) in [("renamed+ü (copy).txt", "fresh (copy)/"), ("renamed+ü (copy 2).txt", "fresh (copy 2)/")] {
        let source = from(&[&note, &fresh]);
        let id = transfers.copy_items(source, session.clone(), bucket.clone(), format!("{root}inbox/"), false);
        let snap = wait(&transfers, id).await;
        assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
        assert_eq!(session.head(&bucket, &format!("{root}inbox/{file}")).await.unwrap().metadata, metadata);
        assert!(session.exists(&bucket, &format!("{root}inbox/{folder}")).await.unwrap());
    }
    assert!(session.exists(&bucket, &moved).await.unwrap());

    // A folder can't be copied into itself.
    let inside = format!("{root}inbox/moved/nested/");
    let id = transfers.copy_items(from(&[&tree]), session.clone(), bucket.clone(), inside, false);
    assert!(matches!(wait(&transfers, id).await.status, JobStatus::Failed(_)));
    assert!(!session.exists(&bucket, &format!("{root}inbox/moved/nested/moved/")).await.unwrap());

    // Between two connections the objects pass through this machine: a small one in one
    // request, a big one in parts, an empty folder as its placeholder.
    let streamed = format!("{root}streamed/");
    let source = from(&[&note, &tree, &fresh]);
    let id = transfers.copy_items(source, t.other.clone(), bucket.clone(), streamed.clone(), false);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert_eq!((snap.items_done, snap.total), (4, Total::Counted { items: 4, bytes: snap.bytes_done }));
    assert_eq!(session.head(&bucket, &format!("{streamed}renamed+ü.txt")).await.unwrap().metadata, metadata);
    let original = session.head(&bucket, &format!("{root}inbox/moved/nested/big.bin")).await.unwrap();
    let big = session.head(&bucket, &format!("{streamed}moved/nested/big.bin")).await.unwrap();
    assert_eq!((big.size, &big.metadata), (original.size, &original.metadata));
    let inside = session.list_page(&bucket, &streamed, false, None).await.unwrap();
    assert!(inside.entries.iter().any(|e| &*e.name == "fresh/" && e.is_folder()));
    let dest = tempfile::tempdir().unwrap();
    let items = vec![RemoteItem { key: format!("{streamed}moved/"), size: 0 }];
    let id = transfers.download(session.clone(), bucket.clone(), items, dest.path().into());
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    let arrived = std::fs::read(dest.path().join("moved/nested/big.bin")).unwrap();
    assert!(arrived == pattern(40 * 1024 * 1024 + 123), "the parts arrived whole and in order");
    assert!(std::fs::read(dest.path().join("moved/small.bin")).unwrap() == pattern(1000));

    // Delete everything under the test prefix.
    let id = transfers.delete(session.clone(), bucket.clone(), vec![RemoteItem { key: root.clone(), size: 0 }]);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert!(!session.exists(&bucket, &root).await.unwrap());

    // Errors are classified: a missing bucket is "not found".
    let missing = session.list_page("bucky-no-such-bucket-zz", "", false, None).await.unwrap_err();
    assert_eq!(missing.kind(), bucky_core::error::ErrorKind::NotFound, "{missing}");

    // Create a bucket, fill it, then delete it with everything in it.
    let scratch = format!("bucky-it-{}", &uuid::Uuid::new_v4().simple().to_string()[..12]);
    session.create_bucket(&scratch).await.unwrap();
    assert!(session.list_buckets().await.unwrap().contains(&scratch));
    let taken = session.create_bucket(&scratch).await.unwrap_err();
    assert_eq!(taken.kind(), ErrorKind::Invalid, "{taken}");
    assert!(!session.has_objects(&scratch, "").await.unwrap());
    session.create_folder(&scratch, "a/").await.unwrap();
    assert!(session.has_objects(&scratch, "").await.unwrap());
    let not_empty = session.delete_bucket(&scratch).await.unwrap_err();
    assert_eq!(not_empty.kind(), ErrorKind::Invalid, "{not_empty}");
    // Confirmed as empty, but something has arrived since: both are kept.
    let id = transfers.delete_bucket(session.clone(), scratch.clone(), BucketDeletion::IfEmpty);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Failed(not_empty.message().to_owned()));
    assert!(session.exists(&scratch, "a/").await.unwrap());
    let id = transfers.delete_bucket(session.clone(), scratch.clone(), BucketDeletion::WithObjects);
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    assert!(!session.list_buckets().await.unwrap().contains(&scratch));
    // One that is still empty goes.
    session.create_bucket(&scratch).await.unwrap();
    let id = transfers.delete_bucket(session.clone(), scratch.clone(), BucketDeletion::IfEmpty);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    assert!(!session.list_buckets().await.unwrap().contains(&scratch));
}

/// Jobs that run at the same time must not take one name: none of them can
/// see at the provider or on disk what the others are about to write.
#[test]
fn jobs_at_once_keep_out_of_each_others_way() {
    let Some(t) = target() else {
        eprintln!("skipping: BUCKY_TEST_S3_* not set");
        return;
    };
    bucky_core::runtime().block_on(run_at_once(t));
}

async fn run_at_once(t: Target) {
    let (session, bucket, root) = (t.session, t.bucket, t.root);
    let transfers = Transfers::new(4);
    let local = tempfile::tempdir().unwrap();
    let names = ["r/x1.txt", "r/x2.txt", "r/x3.txt", "a/report.txt", "b/report.txt"];
    for name in names {
        let path = local.path().join(name);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, format!("contents of {name}")).unwrap();
    }
    let folders = ["r", "a", "b"].map(|name| local.path().join(name)).to_vec();
    let id = transfers.upload(session.clone(), bucket.clone(), root.clone(), folders);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    let size = |name: &str| format!("contents of {name}").len() as u64;
    let item = |name: &str| RemoteItem { key: format!("{root}{name}"), size: size(name) };

    // Downloads of two objects with one name: both arrive, and each job knows which file is its own.
    let dest = tempfile::tempdir().unwrap();
    // What a crash can leave: the part file of a download that was saved and moved elsewhere since.
    let earlier = local.path().join("earlier.txt");
    std::fs::write(&earlier, "earlier").unwrap();
    std::fs::hard_link(&earlier, dest.path().join("report.txt.bucky-part")).unwrap();
    let download = |name| transfers.download(session.clone(), bucket.clone(), vec![item(name)], dest.path().into());
    let ids = ["a/report.txt", "b/report.txt"].map(|name| (name, download(name)));
    for (name, id) in ids {
        let snap = wait(&transfers, id).await;
        assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
        assert_eq!(std::fs::read_to_string(snap.output_path.unwrap()).unwrap(), format!("contents of {name}"));
    }
    let mut files: Vec<_> = walk(dest.path()).iter().map(|p| p.file_name().unwrap().to_owned()).collect();
    files.sort();
    assert_eq!(files, ["report (1).txt", "report.txt"]);
    assert_eq!(std::fs::read_to_string(earlier).unwrap(), "earlier");

    // Two objects of one folder that come to one path on disk: each file is whole.
    for (folder, prefix, byte) in [("one", "same/", 1), ("two", "same//", 2)] {
        let path = local.path().join(folder).join("half.bin");
        std::fs::create_dir(path.parent().unwrap()).unwrap();
        std::fs::write(&path, vec![byte; 8 * 1024 * 1024]).unwrap();
        let id = transfers.upload(session.clone(), bucket.clone(), format!("{root}{prefix}"), vec![path]);
        assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    }
    let dest = tempfile::tempdir().unwrap();
    let same = RemoteItem { key: format!("{root}same/"), size: 0 };
    let id = transfers.download(session.clone(), bucket.clone(), vec![same.clone()], dest.path().into());
    let snap = wait(&transfers, id).await;
    assert_eq!(snap.status, JobStatus::Done, "{:?}", snap.failures);
    let mut halves =
        ["half.bin", "half (1).bin"].map(|name| std::fs::read(dest.path().join("same").join(name)).unwrap());
    halves.sort();
    assert!(halves == [1, 2].map(|byte| vec![byte; 8 * 1024 * 1024]));
    let id = transfers.delete(session.clone(), bucket.clone(), vec![same]);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);

    // Renames to one name, then moves of one name into one folder: one goes
    // through, the others are refused, and nothing is lost.
    let rename = |name: &str, to: &str| transfers.rename(session.clone(), bucket.clone(), item(name), to.into());
    let move_in = |name| transfers.move_items(session.clone(), bucket.clone(), vec![item(name)], format!("{root}in/"));
    let renames = ["r/x1.txt", "r/x2.txt", "r/x3.txt"].map(|name| rename(name, "same.txt"));
    let moves = ["a/report.txt", "b/report.txt"].map(move_in);
    for ids in [&renames[..], &moves[..]] {
        let mut done = 0;
        for &id in ids {
            match wait(&transfers, id).await.status {
                JobStatus::Done => done += 1,
                JobStatus::Failed(_) => {}
                other => panic!("{other:?}"),
            }
        }
        assert_eq!(done, 1);
    }
    let dest = tempfile::tempdir().unwrap();
    let id = transfers.download(
        session.clone(),
        bucket.clone(),
        vec![RemoteItem { key: root.clone(), size: 0 }],
        dest.path().into(),
    );
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    let mut contents: Vec<String> =
        walk(dest.path()).iter().filter(|p| p.is_file()).map(|p| std::fs::read_to_string(p).unwrap()).collect();
    contents.sort();
    let mut all = names.map(|name| format!("contents of {name}"));
    all.sort();
    assert_eq!(contents, all);

    // An upload replaces what it finds, so nothing may be renamed to the name
    // of a file on its way up, nor of one that waits for it.
    let transfers = Transfers::new(1);
    let (big, later) = (local.path().join("big.bin"), local.path().join("later.txt"));
    write_file(&big, 40 * 1024 * 1024);
    std::fs::write(&later, "uploaded").unwrap();
    let from = RemoteItem { key: format!("{root}r/same.txt"), size: size("r/x1.txt") };
    let id = transfers.move_items(session.clone(), bucket.clone(), vec![from.clone()], root.clone());
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
    let from = RemoteItem { key: format!("{root}same.txt"), ..from };
    let upload = transfers.upload(session.clone(), bucket.clone(), root.clone(), vec![big, later]);
    while transfers.snapshot(upload).unwrap().bytes_done == 0 {
        tokio::time::sleep(Duration::from_millis(1)).await;
    }
    for name in ["big.bin", "later.txt"] {
        let id = transfers.rename(session.clone(), bucket.clone(), from.clone(), name.into());
        assert!(matches!(wait(&transfers, id).await.status, JobStatus::Failed(_)), "{name}");
    }
    assert_eq!(wait(&transfers, upload).await.status, JobStatus::Done);
    assert!(session.exists(&bucket, &from.key).await.unwrap());

    // A copy keeps its names until it is through, also from one that may
    // replace. Between two connections it takes a while.
    let big = |folder: &str| RemoteItem { key: format!("{root}{folder}big.bin"), size: 40 * 1024 * 1024 };
    let copy = |from: &str, dest: &Arc<Session>, to: &str| {
        let source = CopySource { session: session.clone(), bucket: bucket.clone(), items: vec![big(from)] };
        transfers.copy_items(source, dest.clone(), bucket.clone(), format!("{root}{to}"), true)
    };
    let first = copy("", &t.other, "copies/");
    while transfers.snapshot(first).unwrap().bytes_done == 0 {
        tokio::time::sleep(Duration::from_millis(1)).await;
    }
    let second = copy("", &t.other, "copies/");
    assert!(matches!(wait(&transfers, second).await.status, JobStatus::Failed(_)));
    assert_eq!(wait(&transfers, first).await.status, JobStatus::Done);
    let back = copy("copies/", &session, "");
    assert_eq!(wait(&transfers, back).await.status, JobStatus::Done, "the upload let go of the name");

    // A file that appears on disk during a download is kept, too.
    let dest = tempfile::tempdir().unwrap();
    let id = transfers.download(session.clone(), bucket.clone(), vec![big("")], dest.path().into());
    while transfers.snapshot(id).unwrap().bytes_done == 0 {
        tokio::time::sleep(Duration::from_millis(1)).await;
    }
    std::fs::write(dest.path().join("big.bin"), "mine").unwrap();
    let snap = wait(&transfers, id).await;
    assert_eq!((snap.status, snap.output_path), (JobStatus::Done, Some(dest.path().join("big (1).bin"))));
    assert_eq!(std::fs::read_to_string(dest.path().join("big.bin")).unwrap(), "mine");
    assert!(std::fs::read(dest.path().join("big (1).bin")).unwrap() == pattern(40 * 1024 * 1024));

    // A job that failed leaves the name free for the next one.
    let missing = RemoteItem { key: format!("{root}missing.txt"), size: 1 };
    let id = transfers.rename(session.clone(), bucket.clone(), missing, "free.txt".into());
    assert!(matches!(wait(&transfers, id).await.status, JobStatus::Failed(_)));
    let id = transfers.rename(session.clone(), bucket.clone(), from, "free.txt".into());
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);

    let id = transfers.delete(session.clone(), bucket.clone(), vec![RemoteItem { key: root, size: 0 }]);
    assert_eq!(wait(&transfers, id).await.status, JobStatus::Done);
}
