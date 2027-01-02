# Bucky

Browser for S3-compatible object storage.

Browse your buckets, upload and download files, and keep an eye on how much space things take,
across as many storage accounts as you like. Available for Linux (x86_64).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshot-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshot-light.png">
  <img src="assets/screenshot-light.png" alt="Bucky showing the folders and files of a bucket" width="1040">
</picture>

## What you can do

- **Browse** buckets and folders in tabs, with several buckets and accounts open at once.
  Sort by name, size or date; lists of tens of thousands of objects stay quick. Big folders
  open a page at a time: scroll for more, or **Load all** to sort and filter the whole folder.
- **Search**: type to filter the current folder, press Enter to search every folder below it.
- **Upload** by dragging files and folders from your file manager onto the window, or with
  **Upload**. Large files are sent in parts, several at a time.
- **Download** objects and whole folders, or open a file straight in its usual application. On
  Wayland, drag them out of the window to drop copies into your file manager, once downloaded.
- **Organize**: create folders, rename objects and folders, drag them onto another folder (or a
  folder in the path bar) to move them, and delete them. Copy objects and folders and paste them
  into another folder, bucket or connection; pasting where they already are makes duplicates.
  Create and delete buckets.
- **Edit properties**: change an object's content type and other headers, its custom metadata,
  its tags, and who may access it, where the provider supports them.
- **Check sizes**: see each object's size, and the total size and object count of any folder.
- **Share** objects with links that expire after a time you choose, up to 7 days, or copy their
  `s3://` addresses.
- **Follow transfers** in one panel, with progress, speed, cancel and per-file errors.

## Get Bucky

On Arch Linux, CachyOS, RHEL 10, Debian 13 and Ubuntu 24.04 or newer, Bucky comes from a package
repository and updates with the rest of the system.

### 1. Add the repository

You only need to do this once. [My other apps](https://almeidx.dev/projects) come from the same
repository.

```sh
# Arch Linux, CachyOS
curl -fsSL https://pkgs.almeidx.dev/key.asc | sudo pacman-key --add -
sudo pacman-key --lsign-key E24E5216F8F7623055A806469D332CA71800DFB8
grep -q '^\[almeidx\]' /etc/pacman.conf ||
  printf '\n[almeidx]\nServer = https://pkgs.almeidx.dev/arch/$arch\n' | sudo tee -a /etc/pacman.conf
```

```sh
# RHEL 10, AlmaLinux 10, Rocky Linux 10
sudo tee /etc/yum.repos.d/almeidx.repo << 'EOF'
[almeidx]
name=almeidx
baseurl=https://pkgs.almeidx.dev/rpm/$basearch
gpgcheck=1
repo_gpgcheck=1
gpgkey=https://pkgs.almeidx.dev/key.asc
EOF
```

```sh
# Debian 13, Ubuntu 24.04
sudo install -d /etc/apt/keyrings
sudo curl -fsSL https://pkgs.almeidx.dev/key.asc -o /etc/apt/keyrings/almeidx.asc
echo "deb [signed-by=/etc/apt/keyrings/almeidx.asc] https://pkgs.almeidx.dev/apt stable main" |
  sudo tee /etc/apt/sources.list.d/almeidx.list
```

### 2. Install Bucky

```sh
# Arch Linux, CachyOS
sudo pacman -Syu bucky
```

```sh
# RHEL 10, AlmaLinux 10, Rocky Linux 10
sudo dnf install bucky
```

```sh
# Debian 13, Ubuntu 24.04
sudo apt update && sudo apt install bucky
```

Bucky then appears in your application launcher, and as `bucky` in a terminal.

## Connect your storage

Click **Add a connection** and pick your provider: Amazon S3, Cloudflare R2, Backblaze B2,
Wasabi, DigitalOcean Spaces, Tigris, MinIO, or any other S3-compatible service. Enter the endpoint
your provider gives you and an access key; Bucky checks the key before saving it. If your key can
only see certain buckets, enter one under **Bucket**, or add more later with
**Add bucket by name** from the connection's menu. Feature availability depends on your provider
and permissions.

Then pick a bucket on the left. Double-click a folder to open it, or a file to open it in its
usual application. Ctrl-click a bucket to open it in a new tab. Drag tabs to reorder them.
Right-click objects for more.

Access keys are kept in your system keyring (KWallet, GNOME Keyring). If none is available, Bucky
offers to keep them in a file only you can read. See [Local data and credentials](docs/local-data.md).

## Keyboard and mouse

| Keys                        | Does                         |
| --------------------------- | ---------------------------- |
| Enter, Backspace            | Open, go to the parent       |
| Ctrl+F                      | Filter; Enter searches below |
| F2, Delete                  | Rename, delete               |
| Ctrl+C, Ctrl+V              | Copy, paste                  |
| Ctrl+S, Ctrl+Shift+S        | Download, download to…       |
| Ctrl+U, Ctrl+Shift+N        | Upload files, new folder     |
| Alt+Enter                   | Properties (view and edit)   |
| Ctrl+Shift+L                | Copy link…                   |
| Ctrl+T, Ctrl+W, Ctrl+Tab    | New, close, next tab         |
| Alt+Left, Alt+Right, F5     | Back, forward, refresh       |
| Mouse back, forward buttons | Back, forward                |
| Ctrl+Shift+T, Ctrl+B        | Transfers, sidebar           |

## More

- [Changelog](CHANGELOG.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Build from source and run tests](docs/development.md)
- [Report an issue](https://github.com/almeidx/bucky/issues)

Licensed under [GPL-3.0-only](LICENSE).
