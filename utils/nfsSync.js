const fs = require("fs").promises;
const path = require("path");

const NFS_PATH = process.env.NFS_PATH;

function isEnabled() {
  return !!NFS_PATH;
}

function nfsAudioDir() {
  return path.join(NFS_PATH, "audio");
}

function nfsDataDir() {
  return path.join(NFS_PATH, "data");
}

function localAudioDir() {
  return path.join(__dirname, "..", "audio");
}

function localDataDir() {
  return path.join(__dirname, "..", "data");
}

async function syncDataFile(filename) {
  if (!isEnabled()) return;
  const src = path.join(localDataDir(), filename);
  const dest = path.join(nfsDataDir(), filename);
  try {
    await fs.mkdir(nfsDataDir(), { recursive: true });
    await fs.copyFile(src, dest);
  } catch (err) {
    console.error(`[NFS Sync] Failed to sync ${filename} to NFS:`, err.message);
  }
}

async function syncAudioFile(filename) {
  if (!isEnabled()) return;
  const src = path.join(localAudioDir(), filename);
  const dest = path.join(nfsAudioDir(), filename);
  try {
    await fs.mkdir(nfsAudioDir(), { recursive: true });
    await fs.copyFile(src, dest);
  } catch (err) {
    console.error(`[NFS Sync] Failed to sync ${filename} to NFS:`, err.message);
  }
}

async function deleteAudioFromNfs(filename) {
  if (!isEnabled()) return;
  try {
    await fs.unlink(path.join(nfsAudioDir(), filename));
  } catch (err) {
    if (err.code !== "ENOENT") {
      console.error(`[NFS Sync] Failed to delete ${filename} from NFS:`, err.message);
    }
  }
}

module.exports = { isEnabled, syncDataFile, syncAudioFile, deleteAudioFromNfs };
