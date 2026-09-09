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

## A move copied the destination but left the original

Bucky retains the original if it cannot safely delete the source that was copied. The operation
report explains whether the source changed, its identity was unavailable, or conditional deletion
is unsupported. Automatic move cleanup currently requires an unversioned source on AWS S3;
versioned sources and other providers are retained. Copy operations remain available.

Multipart copies use the fresh source size and source conditions. Providers without verified
multipart conditions use a streamed copy instead. AWS cleanup compares the copied content's ETag;
it cannot distinguish metadata-only changes that keep the same ETag. If a network failure makes
the deletion result uncertain, the report says that deletion could not be confirmed.

## Report a problem

[Open an issue](https://github.com/almeidx/bucky/issues) with your Bucky version, storage
provider, and steps to reproduce the problem. Remove credentials and private object
names from any screenshots or logs you share.
