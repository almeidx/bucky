# Bucky

Browser for S3-compatible object storage.

Browse buckets, preview files, and manage your objects across multiple storage accounts.
Currently in alpha, available for Linux (x86_64).

## What you can do

- **Browse** buckets and folders in tabs, sort objects, and filter the loaded list.
- **Preview** text and images without leaving the app.
- **Transfer** files with drag-and-drop uploads, downloads, and a queue to track progress.
- **Organize** objects with rename, copy, move, and delete actions, including batch operations.
- **Inspect and edit** object metadata and tags.
- **Share** objects with expiring presigned URLs.
- **Connect** multiple accounts, or import connections from AWS CLI and rclone.

## Get Bucky

Download the AppImage from [GitHub Releases](https://github.com/almeidx/bucky/releases),
make it executable, and launch it:

```sh
chmod +x Bucky-*.AppImage
./Bucky-*.AppImage
```

If it won't launch, see [Troubleshooting](docs/troubleshooting.md).

## Connect your storage

Choose a connection template for AWS S3, Cloudflare R2, MinIO, Backblaze B2, Wasabi,
DigitalOcean Spaces, or Tigris. For other providers, choose **Custom S3-compatible** and
enter your endpoint and region. Feature availability depends on your provider and permissions.

Once connected, open a bucket to browse its contents. Double-click a folder to enter it or
an object to preview it. Right-click objects for download, rename, copy, and other actions.

Credentials are encrypted using your system's secure storage when available. If it isn't
available, Bucky asks before saving credentials in plaintext.
See [Local data and credentials](docs/local-data.md) for details.

## More

- [Changelog](CHANGELOG.md)
- [Build from source and run tests](docs/development.md)
- [Report an issue](https://github.com/almeidx/bucky/issues)

Licensed under [GPL-3.0-only](LICENSE).
