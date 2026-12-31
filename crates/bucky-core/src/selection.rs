//! Which rows of a listing are selected, and the keyboard cursor, following
//! the usual desktop rules: click replaces, Ctrl-click toggles, Shift-click
//! and Shift-arrows extend from the anchor.
//!
//! Rows are entry indices (stable while a listing is shown); `view` is the
//! order they are displayed in, which filtering and sorting change.

use std::collections::HashSet;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Click {
    /// Select only this row.
    Replace,
    /// Add or remove this row (Ctrl/Cmd).
    Toggle,
    /// Select the rows from the anchor to this one (Shift).
    Extend,
}

#[derive(Debug, Clone, Default)]
pub struct Selection {
    rows: HashSet<u32>,
    /// `None` until a single row is acted on: selecting all rows leaves it alone.
    focus: Option<Focus>,
}

#[derive(Debug, Clone, Copy)]
struct Focus {
    /// Where Shift-extension starts.
    anchor: u32,
    /// The row the keyboard acts on.
    cursor: u32,
}

impl Focus {
    fn on(row: u32) -> Self {
        Self { anchor: row, cursor: row }
    }
}

impl Selection {
    pub fn contains(&self, row: u32) -> bool {
        self.rows.contains(&row)
    }

    pub fn cursor(&self) -> Option<u32> {
        self.focus.map(|focus| focus.cursor)
    }

    /// Selected rows in display order; rows hidden by a filter are left out.
    pub fn in_view<'a>(&'a self, view: &'a [u32]) -> impl Iterator<Item = u32> + 'a {
        view.iter().copied().filter(|row| self.rows.contains(row))
    }

    /// Selected rows in no particular order, hidden ones included.
    pub fn rows(&self) -> impl Iterator<Item = u32> + '_ {
        self.rows.iter().copied()
    }

    pub fn clear(&mut self) {
        self.rows.clear();
        self.focus = None;
    }

    /// Select exactly `row`, with the cursor on it.
    pub fn select_only(&mut self, row: u32) {
        self.rows.clear();
        self.rows.insert(row);
        self.focus = Some(Focus::on(row));
    }

    /// Add `row` while a listing loads (restoring a previous selection).
    pub fn restore(&mut self, row: u32) {
        self.rows.insert(row);
        self.focus.get_or_insert(Focus::on(row));
    }

    pub fn click(&mut self, row: u32, click: Click, view: &[u32]) {
        match click {
            Click::Replace => self.select_only(row),
            Click::Toggle => {
                if !self.rows.remove(&row) {
                    self.rows.insert(row);
                }
                self.focus = Some(Focus::on(row));
            }
            Click::Extend => self.extend_to(row, view),
        }
    }

    /// A right click: keep a selection that includes `row` (the menu acts on
    /// all of it), otherwise select just `row`. A kept selection keeps its
    /// anchor too; without one, `row` becomes it.
    pub fn point_at(&mut self, row: u32) {
        if self.rows.contains(&row) {
            self.focus.get_or_insert(Focus::on(row)).cursor = row;
        } else {
            self.select_only(row);
        }
    }

    pub fn select_all(&mut self, view: &[u32]) {
        self.rows = view.iter().copied().collect();
    }

    /// Move the cursor `delta` rows through `view`, clamped to its ends; with
    /// `extend`, select from the anchor to the new row. Returns the cursor's
    /// position in `view` so the caller can scroll to it.
    pub fn step(&mut self, delta: isize, extend: bool, view: &[u32]) -> Option<usize> {
        if view.is_empty() {
            return None;
        }
        let last = view.len() - 1;
        let target = match self.cursor().and_then(|c| view.iter().position(|&r| r == c)) {
            Some(pos) => pos.saturating_add_signed(delta).min(last),
            None if delta < 0 => last,
            None => 0,
        };
        let row = view[target];
        if extend {
            self.extend_to(row, view);
        } else {
            self.select_only(row);
        }
        Some(target)
    }

    /// Select from the anchor to `row` and put the cursor there. With no
    /// anchor, or one that `view` hides, select only `row`.
    fn extend_to(&mut self, row: u32, view: &[u32]) {
        let anchor = self.focus.map_or(row, |focus| focus.anchor);
        let position = |r: u32| view.iter().position(|&v| v == r);
        let (Some(a), Some(b)) = (position(anchor), position(row)) else {
            self.select_only(row);
            return;
        };
        self.rows = view[a.min(b)..=a.max(b)].iter().copied().collect();
        self.focus = Some(Focus { anchor, cursor: row });
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn selected(s: &Selection, view: &[u32]) -> Vec<u32> {
        s.in_view(view).collect()
    }

    #[test]
    fn clicks_replace_toggle_and_extend() {
        let view = [5, 3, 9, 1, 7];
        let mut s = Selection::default();
        s.click(3, Click::Replace, &view);
        s.click(1, Click::Extend, &view);
        assert_eq!(selected(&s, &view), [3, 9, 1]);
        s.click(7, Click::Toggle, &view);
        assert_eq!(selected(&s, &view), [3, 9, 1, 7]);
        s.click(9, Click::Toggle, &view);
        assert_eq!(selected(&s, &view), [3, 1, 7]);
        // Shift now extends from the last toggled row.
        s.click(5, Click::Extend, &view);
        assert_eq!(selected(&s, &view), [5, 3, 9]);
        s.click(1, Click::Replace, &view);
        assert_eq!(selected(&s, &view), [1]);
    }

    #[test]
    fn extending_without_an_anchor_selects_one_row() {
        let view = [0, 1, 2];
        let mut s = Selection::default();
        s.click(2, Click::Extend, &view);
        assert_eq!(selected(&s, &view), [2]);
    }

    #[test]
    fn steps_clamp_and_extend_from_the_anchor() {
        let view = [10, 11, 12, 13];
        let mut s = Selection::default();
        assert_eq!(s.step(1, false, &view), Some(0), "first step lands on the first row");
        assert_eq!(s.step(-5, false, &view), Some(0));
        assert_eq!(s.step(2, true, &view), Some(2));
        assert_eq!(selected(&s, &view), [10, 11, 12]);
        assert_eq!(s.step(-1, true, &view), Some(1));
        assert_eq!(selected(&s, &view), [10, 11]);
        assert_eq!(s.step(isize::MAX, false, &view), Some(3));
        assert_eq!(selected(&s, &view), [13]);
        let mut fresh = Selection::default();
        assert_eq!(fresh.step(-1, false, &view), Some(3), "Up with no cursor starts at the end");
        assert_eq!(Selection::default().step(1, false, &[]), None);
    }

    #[test]
    fn right_click_keeps_a_selection_that_includes_the_row() {
        let view = [1, 2, 3];
        let mut s = Selection::default();
        s.select_all(&view);
        s.point_at(2);
        assert_eq!(selected(&s, &view), [1, 2, 3]);
        assert_eq!(s.cursor(), Some(2));
        s.click(1, Click::Replace, &view);
        s.point_at(3);
        assert_eq!(selected(&s, &view), [3]);
    }

    #[test]
    fn shift_extends_from_a_row_right_clicked_after_select_all() {
        let view = [5, 3, 9, 1, 7];
        let mut clicked = Selection::default();
        clicked.select_all(&view);
        clicked.point_at(3);
        let mut stepped = clicked.clone();
        clicked.click(1, Click::Extend, &view);
        assert_eq!(selected(&clicked, &view), [3, 9, 1]);
        stepped.step(1, true, &view);
        stepped.step(1, true, &view);
        assert_eq!(selected(&stepped, &view), [3, 9, 1]);
        assert_eq!(clicked.cursor(), stepped.cursor());
    }

    #[test]
    fn right_click_in_a_range_moves_the_cursor_but_not_the_anchor() {
        let view = [0, 1, 2, 3, 4];
        let mut s = Selection::default();
        s.click(1, Click::Replace, &view);
        s.click(4, Click::Extend, &view);
        s.point_at(2);
        assert_eq!(selected(&s, &view), [1, 2, 3, 4]);
        s.step(1, true, &view);
        assert_eq!(selected(&s, &view), [1, 2, 3]);
    }

    #[test]
    fn select_all_keeps_the_anchor_until_an_unselected_row_is_right_clicked() {
        let view = [5, 3, 9, 1, 7];
        let mut s = Selection::default();
        s.click(3, Click::Replace, &view);
        s.select_all(&view);
        s.point_at(9);
        s.click(7, Click::Extend, &view);
        assert_eq!(selected(&s, &view), [3, 9, 1, 7]);
        s.point_at(5);
        s.click(3, Click::Extend, &view);
        assert_eq!(selected(&s, &view), [5, 3]);
    }

    #[test]
    fn extending_after_a_reload_goes_on_from_the_first_restored_row() {
        let view = [0, 1, 2, 3, 4, 5];
        let mut s = Selection::default();
        s.click(0, Click::Replace, &view);
        s.clear();
        s.restore(2);
        s.restore(4);
        s.step(1, true, &view);
        assert_eq!(selected(&s, &view), [2, 3]);
    }

    #[test]
    fn extending_from_a_row_the_filter_hides_starts_over() {
        let (view, filtered) = ([0, 1, 2, 3, 4], [2, 3, 4]);
        let mut s = Selection::default();
        s.click(0, Click::Replace, &view);
        let mut stepped = s.clone();
        s.click(3, Click::Extend, &filtered);
        assert_eq!(s.rows().collect::<Vec<_>>(), [3]);
        s.click(4, Click::Extend, &filtered);
        assert_eq!(selected(&s, &filtered), [3, 4]);
        assert_eq!(stepped.step(1, true, &filtered), Some(0));
        assert_eq!(stepped.rows().collect::<Vec<_>>(), [2]);
    }

    #[test]
    fn hidden_rows_stay_selected_but_leave_the_view() {
        let mut s = Selection::default();
        s.select_all(&[1, 2, 3]);
        assert_eq!(selected(&s, &[2]), [2]);
        assert_eq!(s.rows().count(), 3);
    }
}
