# Troubleshooting

[Back to Bucky](../README.md)

## The AppImage won't launch

Make sure the downloaded file is executable:

```sh
chmod +x Bucky-*.AppImage
```

If launching reports a missing FUSE library, install your distribution's FUSE 2
compatibility package (`libfuse2` or `libfuse2t64` on Debian/Ubuntu).

## A bucket is missing

Some credentials allow access to a specific bucket without permission to list every
bucket in the account. Add the bucket by name in Bucky.

## Credentials can't be saved securely

Check that your desktop's keyring or wallet is available and unlocked, then try again.
Bucky asks for consent before saving credentials in plaintext when secure storage is
unavailable. See [Local data and credentials](local-data.md).

## Report a problem

[Open an issue](https://github.com/almeidx/bucky/issues) with your Bucky version, storage
provider, and steps to reproduce the problem. Remove credentials and private object
names from any screenshots or logs you share.
