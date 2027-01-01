# Troubleshooting

[Back to Bucky](../README.md)

## A bucket is missing

Some keys may use a bucket without being allowed to list every bucket in the account. Open the
connection's menu (right-click its badge on the left, or use ⋯ next to its name) and choose **Add bucket by name**.

## "The keys couldn't be saved in the system keyring"

Bucky stores keys through the Secret Service API. Check that your keyring (KWallet or GNOME
Keyring) is running and unlocked; on KDE, KWallet must have its Secret Service support enabled.
Otherwise, tick **Save the keys in a file** in the dialog. See [Local data](local-data.md).

## "The file dialog couldn't open"

Upload and **Download to…** use your desktop's file dialog through xdg-desktop-portal. Install
`xdg-desktop-portal` and the portal for your desktop (`xdg-desktop-portal-kde` on KDE). Dragging
files onto the window works without it.

## Dragging objects out of the window drops nothing

Another application can only take files that are already on disk when the pointer leaves
Bucky's window, so Bucky downloads what you drag before handing it over:

- Up to 16 objects of 32 MiB together start downloading as soon as you drag them, and are
  usually complete by the time they leave the window. They then drop like any other files.
- Anything else (larger selections, folders, or a download that was still running) is not
  handed over on the first try. Bucky says so and shows the download in Transfers; when it is
  done, drag the same selection out again within 15 minutes.
- More than 1,000 files or 1 GiB can't be dragged out. Use **Download** instead.
- Dragging out needs Wayland. Under X11 a drag stays inside the window; use **Download**.

If your file manager asks what to do with the drop, choose to copy or move: a link would point
into Bucky's cache, which keeps dropped files for 15 minutes only.

## A bucket in another AWS region fails at first

Bucky follows AWS's redirect to the bucket's region the first time and remembers it, so later
requests go straight there.

## "The endpoint did not respond in time"

The provider took a request and then went silent, or the connection was lost without notice, for
example with a VPN.
Bucky gives up on a listing or a download after 2 minutes without any response, on an upload that no
longer moves after 5 minutes, or 15 while others still do (it is then sent again, up to three times),
and on copying, deleting or completing a large upload after 15 minutes. A slow upload or download is
never cut off as long as it moves. After a copy, a delete or an upload that ended this way, refresh
the folder before you try again: the provider may have finished it after all.

## "This provider doesn't support tags"

Object tags are an optional part of S3. Garage and some other providers don't implement them;
Properties says so instead of showing the tag list. Headers and custom metadata still work.

## Permissions can't be shown or saved

Per-object permissions (ACLs) are an optional part of S3. Garage, Cloudflare R2 and some other
providers don't implement them, and Properties says so. On AWS, buckets created since April 2023
have ACLs turned off: Properties shows only the owner, and saving a change fails until ACLs are
enabled in the bucket's Object Ownership setting. Removing the owner's own grant can lock you out
of the object's permissions.

## "The file was changed while it was being uploaded"

Bucky uploads a file as it is when its turn comes. If another program writes to it, replaces it or
deletes it while it is being sent, that upload fails, because the object would be cut short or mix two
versions of the file. An object that already had that name stays as it was. Try again once the
other program is done. For a file that is written to all the time, such as a log, upload a copy.

Bucky only notices changes during the upload itself. A file that is still being exported or
downloaded can go up unfinished without an error, so wait until it is complete.

## A bucket can't be deleted

Bucky deletes every object in the bucket first, then the bucket. If the provider keeps old
versions of objects (versioning) or the key may not delete some objects, the bucket is kept and
Transfers lists what failed. Remove those versions with your provider's tools, then try again.

## A rename or move left the original behind

S3 has no rename: Bucky copies, then deletes the original. A folder's originals are deleted only
after every object copied; if any copy fails, nothing is deleted and the transfer lists the
objects that failed. Renaming onto a name that already exists is refused, and so is a name that
another running transfer is writing to.

## The window stays blank or Bucky does not start

Bucky draws with the GPU, through Vulkan or, when no Vulkan driver is found, OpenGL ES. Make sure
a Vulkan driver is installed (`mesa-vulkan-drivers` on RHEL, Debian and Ubuntu; `vulkan-radeon`,
`vulkan-intel` or the NVIDIA driver on Arch), and run `bucky` from a terminal to see the error.

## Report a problem

[Open an issue](https://github.com/almeidx/bucky/issues) with your Bucky version
(the **About Bucky** button at the bottom of the sidebar, or `bucky --version`), storage provider,
and steps to reproduce the problem. Remove credentials and private object names from any
screenshots or logs you share.
