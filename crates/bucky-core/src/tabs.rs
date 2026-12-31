//! The window's open tabs and which one is in front.

/// The open tabs, in order. One of them is in front unless none is open.
#[derive(Debug)]
pub struct TabStrip<T> {
    tabs: Vec<T>,
    /// In range while a tab is open, else 0.
    front: usize,
}

impl<T> TabStrip<T> {
    /// `front` may come from a file; past the end it means the last tab.
    pub fn new(tabs: Vec<T>, front: usize) -> Self {
        let mut strip = Self { tabs, front: 0 };
        strip.activate(front);
        strip
    }

    /// The same strip with each tab turned into something else.
    pub fn map<U>(self, turn: impl FnMut(T) -> U) -> TabStrip<U> {
        TabStrip { tabs: self.tabs.into_iter().map(turn).collect(), front: self.front }
    }

    pub fn front(&self) -> Option<&T> {
        self.tabs.get(self.front)
    }

    /// Where the front tab is; 0 without tabs.
    pub fn front_index(&self) -> usize {
        self.front
    }

    pub fn iter(&self) -> std::slice::Iter<'_, T> {
        self.tabs.iter()
    }

    /// Bring the tab at `ix` to the front, or the last one when there are fewer.
    pub fn activate(&mut self, ix: usize) {
        self.front = ix.min(self.tabs.len().saturating_sub(1));
    }

    /// Bring the tab after the front one to the front, going round at the end.
    /// `false` without tabs.
    pub fn show_next(&mut self) -> bool {
        self.turn(1)
    }

    /// Bring the tab before the front one to the front, going round at the start.
    /// `false` without tabs.
    pub fn show_previous(&mut self) -> bool {
        self.turn(self.tabs.len().saturating_sub(1))
    }

    fn turn(&mut self, by: usize) -> bool {
        if self.tabs.is_empty() {
            return false;
        }
        self.front = (self.front + by) % self.tabs.len();
        true
    }

    /// Open `tab` in front, right after the tab that was there.
    pub fn open(&mut self, tab: T) {
        self.insert(self.front + 1, tab);
    }

    /// Open `tab` in front, right after `source`, or at the end when that one is gone.
    pub fn open_beside(&mut self, source: &T, tab: T)
    where
        T: PartialEq,
    {
        self.insert(self.tabs.iter().position(|t| t == source).map_or(self.tabs.len(), |ix| ix + 1), tab);
    }

    fn insert(&mut self, ix: usize, tab: T) {
        let ix = ix.min(self.tabs.len());
        self.tabs.insert(ix, tab);
        self.front = ix;
    }

    /// Close the tab at `ix`; `false` when there is none.
    pub fn close(&mut self, ix: usize) -> bool {
        let mut ixs = 0..;
        self.close_where(|_| ixs.next() == Some(ix))
    }

    /// Close every tab that is `gone`; `false` when none was. The front tab stays
    /// in front. When it closes too, the next tab that stays takes its place, or
    /// the last one when none follows.
    pub fn close_where(&mut self, mut gone: impl FnMut(&T) -> bool) -> bool {
        let before = self.tabs.len();
        let mut ix = 0;
        let mut kept_before_front = 0;
        self.tabs.retain(|tab| {
            let keep = !gone(tab);
            if keep && ix < self.front {
                kept_before_front += 1;
            }
            ix += 1;
            keep
        });
        self.activate(kept_before_front);
        self.tabs.len() != before
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The tabs in order, and the front one.
    fn shown<'a>(strip: &TabStrip<&'a str>) -> (Vec<&'a str>, Option<&'a str>) {
        (strip.iter().copied().collect(), strip.front().copied())
    }

    #[test]
    fn the_front_tab_stays_in_front_when_others_close() {
        let mut strip = TabStrip::new(vec!["a1", "b1", "a2", "b2", "b3", "a3"], 3);
        assert!(strip.close_where(|t| t.starts_with('a')));
        assert_eq!(shown(&strip), (vec!["b1", "b2", "b3"], Some("b2")));
        assert!(strip.close(0), "before the front tab");
        assert_eq!(shown(&strip), (vec!["b2", "b3"], Some("b2")));
        assert!(strip.close(1), "after the front tab");
        assert_eq!(shown(&strip), (vec!["b2"], Some("b2")));
        assert!(!strip.close(1), "there is no such tab");
        assert!(!strip.close_where(|t| t.starts_with('a')));
        assert_eq!(shown(&strip), (vec!["b2"], Some("b2")));
    }

    #[test]
    fn closing_the_front_tab_shows_the_next_one_or_else_the_last() {
        let mut strip = TabStrip::new(vec!["1", "2", "3"], 1);
        strip.close(1);
        assert_eq!(shown(&strip), (vec!["1", "3"], Some("3")));
        strip.close(1);
        assert_eq!(shown(&strip), (vec!["1"], Some("1")));
        strip.close(0);
        assert_eq!(shown(&strip), (vec![], None));
        assert_eq!(strip.front_index(), 0);

        let mut several = TabStrip::new(vec!["a1", "b1", "a2", "a3", "b2", "b3"], 2);
        several.close_where(|t| t.starts_with('a'));
        assert_eq!(shown(&several), (vec!["b1", "b2", "b3"], Some("b2")));
        let mut none_after = TabStrip::new(vec!["b1", "b2", "a1", "a2"], 2);
        none_after.close_where(|t| t.starts_with('a'));
        assert_eq!(shown(&none_after), (vec!["b1", "b2"], Some("b2")));
    }

    #[test]
    fn new_tabs_open_in_front_beside_the_one_they_came_from() {
        let mut strip = TabStrip::new(Vec::new(), 0);
        strip.open("a");
        strip.open("c");
        strip.activate(0);
        strip.open("b");
        assert_eq!(shown(&strip), (vec!["a", "b", "c"], Some("b")));
        strip.open_beside(&"c", "d");
        assert_eq!(shown(&strip), (vec!["a", "b", "c", "d"], Some("d")));
        strip.open_beside(&"a", "a2");
        assert_eq!(shown(&strip), (vec!["a", "a2", "b", "c", "d"], Some("a2")));
        strip.open_beside(&"closed", "e");
        assert_eq!(shown(&strip), (vec!["a", "a2", "b", "c", "d", "e"], Some("e")));
    }

    #[test]
    fn next_and_previous_go_round() {
        let mut strip = TabStrip::new(vec!["1", "2", "3"], 1);
        for expected in ["3", "1", "2"] {
            assert!(strip.show_next());
            assert_eq!(strip.front(), Some(&expected));
        }
        for expected in ["1", "3", "2"] {
            assert!(strip.show_previous());
            assert_eq!(strip.front(), Some(&expected));
        }
        let mut empty = TabStrip::<&str>::new(Vec::new(), 0);
        assert!(!empty.show_next() && !empty.show_previous());
    }

    #[test]
    fn a_saved_front_tab_is_found_again() {
        assert_eq!(shown(&TabStrip::new(vec!["1", "2"], 7)), (vec!["1", "2"], Some("2")));
        assert_eq!(shown(&TabStrip::new(Vec::new(), 3)), (vec![], None));
        // Tabs of a connection that is gone are dropped before the rest open.
        let mut saved = TabStrip::new(vec!["gone", "1", "2", "3"], 2);
        saved.close_where(|t| *t == "gone");
        assert_eq!(saved.map(str::len).front_index(), 1);
    }
}
