const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

/**
 * Work around Windows OneDrive Files On-Demand reparse points (0x9000201a).
 * On Node 22 / Windows, `fs.readdir(..., { withFileTypes: true })` reports
 * cloud-tracked files as `entry.isSymbolicLink() === true` even though
 * `fs.lstat` reports a regular file and `fs.readlink` fails with `EINVAL`.
 */
function applyWindowsOneDriveDirentWorkaround() {
  if (process.platform !== 'win32' || fs.readdir.__healthmateOneDrivePatched) {
    return;
  }

  const originalReaddir = fs.readdir;

  const patchedReaddir = function patchedReaddir(dirPath, optionsOrCb, maybeCb) {
    const hasOptions = typeof optionsOrCb !== 'function';
    const options = hasOptions ? optionsOrCb : undefined;
    const callback = hasOptions ? maybeCb : optionsOrCb;
    const withFileTypes =
      typeof options === 'object' && options !== null && Boolean(options.withFileTypes);

    if (!withFileTypes || typeof callback !== 'function') {
      return originalReaddir.apply(this, arguments);
    }

    const baseDir = Buffer.isBuffer(dirPath) ? dirPath.toString() : String(dirPath);

    return originalReaddir.call(this, dirPath, options, (err, entries) => {
      if (err || !Array.isArray(entries)) {
        callback(err, entries);
        return;
      }

      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        if (entry && typeof entry.isSymbolicLink === 'function' && entry.isSymbolicLink()) {
          try {
            const fullPath = path.join(baseDir, String(entry.name));
            const stat = fs.lstatSync(fullPath);
            if (!stat.isSymbolicLink()) {
              const isFile = stat.isFile();
              const isDir = stat.isDirectory();
              entry.isSymbolicLink = () => false;
              entry.isFile = () => isFile;
              entry.isDirectory = () => isDir;
            }
          } catch {
            // Keep original dirent flags if lstat fails (e.g. removed mid-crawl).
          }
        }
      }

      callback(null, entries);
    });
  };

  patchedReaddir.__healthmateOneDrivePatched = true;
  fs.readdir = patchedReaddir;
}

applyWindowsOneDriveDirentWorkaround();

const config = getDefaultConfig(__dirname);

module.exports = config;
