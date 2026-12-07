//! Icons: the component library's defaults plus the ones Bucky uses. Only
//! these are embedded, not the whole Lucide catalog.

use std::borrow::Cow;

use gpui_kit::assets::{Assets, icon_assets};
use gpui_kit::{AssetSource, Result, SharedString};

icon_assets!(
    AppIcons,
    [
        ArrowDown,
        ArrowLeft,
        ArrowRight,
        ArrowUp,
        ArrowUpDown,
        Calculator,
        ChevronDown,
        ChevronRight,
        ChevronUp,
        ChevronsUpDown,
        CircleAlert,
        CircleCheck,
        CircleX,
        ClipboardPaste,
        Close,
        Copy,
        Database,
        Download,
        Ellipsis,
        ExternalLink,
        File,
        FileArchive,
        FileCode,
        FileImage,
        FileMusic,
        FilePlay,
        FileSpreadsheet,
        FileText,
        Folder,
        FolderDown,
        FolderInput,
        FolderOpen,
        FolderPlus,
        FolderSearch,
        Info,
        Link,
        Moon,
        Pencil,
        Plus,
        RefreshCw,
        Replace,
        Search,
        SearchX,
        Sun,
        SunMoon,
        Trash,
        TriangleAlert,
        Upload,
        X,
    ]
);

pub struct BuckyAssets;

impl AssetSource for BuckyAssets {
    fn load(&self, path: &str) -> Result<Option<Cow<'static, [u8]>>> {
        match AppIcons.load(path)? {
            Some(data) => Ok(Some(data)),
            None => Assets.load(path),
        }
    }

    fn list(&self, path: &str) -> Result<Vec<SharedString>> {
        Assets.list(path)
    }
}
