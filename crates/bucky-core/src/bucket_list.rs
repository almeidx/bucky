//! The bucket list of one connection: what is known of it, and when it has
//! to be fetched again. Fetching is up to the caller.

use crate::error::{Error, Result};

#[derive(Debug, Default)]
pub enum BucketList {
    /// Nothing has asked for it yet.
    #[default]
    NotListed,
    /// A listing is running.
    Listing {
        /// What to show meanwhile: the names listed before, without buckets
        /// deleted since. `None` when nothing was listed or deleted.
        known: Option<Vec<String>>,
        /// The list was asked for again since this listing started, perhaps
        /// because of a change its answer misses, so another one follows it.
        again: bool,
    },
    Listed(Vec<String>),
    Failed(Error),
}

impl BucketList {
    /// Ask for the current list. Returns whether the caller must start a
    /// listing now; when one is running, [`finish`](Self::finish) says so later.
    #[must_use]
    pub fn request(&mut self) -> bool {
        let known = match self {
            Self::Listing { again, .. } => {
                *again = true;
                return false;
            }
            Self::Listed(names) => Some(std::mem::take(names)),
            Self::NotListed | Self::Failed(_) => None,
        };
        *self = Self::Listing { known, again: false };
        true
    }

    /// The running listing ended. Returns whether the caller must start
    /// another one, because the list was asked for again meanwhile.
    #[must_use]
    pub fn finish(&mut self, result: Result<Vec<String>>) -> bool {
        if let Self::Listing { known, again: again @ true } = self {
            // This answer may still hold a bucket deleted since, so it only
            // stands in when nothing is known.
            if known.is_none() {
                *known = result.ok();
            }
            *again = false;
            return true;
        }
        *self = match result {
            Ok(names) => Self::Listed(names),
            Err(error) => Self::Failed(error),
        };
        false
    }

    /// Drop a deleted bucket without waiting for the next listing.
    pub fn forget(&mut self, bucket: &str) {
        match self {
            Self::Listed(names) => names.retain(|name| name != bucket),
            // Known from here on, even if empty, so that the running listing,
            // which may still find the bucket, can't stand in.
            Self::Listing { known, .. } => known.get_or_insert_default().retain(|name| name != bucket),
            Self::NotListed | Self::Failed(_) => {}
        }
    }

    /// The names to show now.
    pub fn names(&self) -> &[String] {
        match self {
            Self::Listed(names) | Self::Listing { known: Some(names), .. } => names,
            Self::NotListed | Self::Listing { known: None, .. } | Self::Failed(_) => &[],
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn found(names: &[&str]) -> Result<Vec<String>> {
        Ok(names.iter().map(|&name| name.to_owned()).collect())
    }

    fn listed(names: &[&str]) -> BucketList {
        let mut list = BucketList::default();
        assert!(list.request());
        assert!(!list.finish(found(names)));
        list
    }

    #[test]
    fn requests_during_a_listing_cause_exactly_one_more() {
        let mut list = listed(&["old"]);
        assert!(list.request());
        for _ in 0..3 {
            assert!(!list.request(), "two listings at once");
        }
        assert!(list.finish(found(&["old"])), "the requests were lost");
        assert!(!list.finish(found(&["new", "old"])), "listed a third time");
        assert_eq!(list.names(), ["new", "old"]);
        assert!(list.request(), "a later request has to start a listing");
    }

    #[test]
    fn known_names_stay_until_the_new_list_arrives() {
        let mut list = listed(&["a", "b"]);
        assert!(list.request());
        assert_eq!(list.names(), ["a", "b"]);
        assert!(!list.finish(found(&["c"])));
        assert_eq!(list.names(), ["c"]);
    }

    #[test]
    fn a_first_listing_is_shown_even_when_another_follows() {
        let mut list = BucketList::default();
        assert!(list.request());
        assert!(!list.request());
        assert!(list.finish(found(&["a"])));
        assert_eq!(list.names(), ["a"]);
    }

    #[test]
    fn a_deleted_bucket_does_not_come_back_with_an_older_answer() {
        let mut list = listed(&["gone", "kept"]);
        list.forget("gone");
        assert_eq!(list.names(), ["kept"]);

        let mut list = listed(&["gone", "kept"]);
        assert!(list.request());
        list.forget("gone");
        assert!(!list.request());
        assert_eq!(list.names(), ["kept"]);
        assert!(list.finish(found(&["gone", "kept"])));
        assert_eq!(list.names(), ["kept"]);
    }

    #[test]
    fn a_bucket_deleted_during_the_first_listing_does_not_come_back() {
        let mut list = BucketList::default();
        assert!(list.request());
        list.forget("gone");
        assert!(!list.request());
        assert!(list.finish(found(&["gone", "kept"])));
        assert!(list.names().is_empty(), "shown from an older answer: {:?}", list.names());
        assert!(!list.finish(found(&["kept"])));
        assert_eq!(list.names(), ["kept"]);
    }

    #[test]
    fn a_failure_that_another_listing_follows_keeps_the_known_names() {
        let mut list = listed(&["a"]);
        assert!(list.request());
        assert!(!list.request());
        assert!(list.finish(Err(Error::invalid("no"))));
        assert_eq!(list.names(), ["a"]);
    }

    #[test]
    fn a_failed_listing_can_be_retried() {
        let mut list = listed(&["a"]);
        assert!(list.request());
        assert!(!list.finish(Err(Error::invalid("no"))));
        assert!(matches!(list, BucketList::Failed(_)));

        assert!(list.request());
        assert!(!list.request());
        assert!(list.finish(Err(Error::invalid("no"))), "the retry was lost with the failure");
        assert!(matches!(list, BucketList::Listing { .. }), "a failure showed although a retry is running");
        assert!(!list.finish(found(&["a"])));
        assert_eq!(list.names(), ["a"]);
    }
}
