import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pathIsWithinRoot } from '../music-library.js';

type Folder = { name: string; path: string };

const removableRoots = ['/drives/desktop', '/drives/runtime'];
const diskFormats = new Set(['ext2', 'ext3', 'ext4', 'btrfs', 'xfs', 'vfat', 'exfat', 'ntfs3', 'fuseblk', 'hfsplus', 'iso9660', 'udf']);

// Docker can see network mounts too. Only offer local block devices mounted
// directly under the user's desktop media directories.
export function attachedDrives(mountInfo: string): Folder[] {
  const drives: Folder[] = [];
  for (const line of mountInfo.split('\n')) {
    const [mount, device] = line.split(' - ');
    if (!device) continue;
    const [format, source] = device.split(' ');
    if (!diskFormats.has(format) || !source.startsWith('/dev/')) continue;
    const directory = mount.split(' ')[4]?.replace(/\\([0-7]{3})/g, (_, code) => String.fromCharCode(parseInt(code, 8)));
    if (!directory || !removableRoots.includes(path.dirname(directory))) continue;
    drives.push({ name: path.basename(directory), path: directory });
  }
  return drives;
}

export class MusicFolderBrowser {
  constructor(
    private readonly localRoot: string,
    private readonly readMounts = () => fs.readFile('/proc/self/mountinfo', 'utf8'),
  ) {}

  private async roots() {
    const drives = attachedDrives(await this.readMounts());
    const local = { name: 'Music on this computer', path: this.localRoot };
    return [local, ...drives];
  }

  async available(directory: string) {
    try {
      if (directory.split(path.sep).some(part => part.startsWith('.'))) return false;
      if (!path.isAbsolute(directory) || path.resolve(directory) !== directory) return false;
      const root = (await this.roots()).find(item => item.path === directory || pathIsWithinRoot(item.path, directory));
      if (!root || await fs.realpath(directory) !== directory) return false;
      const [base, folder] = await Promise.all([fs.stat(root.path), fs.stat(directory)]);
      return folder.isDirectory() && base.dev === folder.dev;
    } catch {
      return false;
    }
  }

  async list(directory?: string) {
    if (!directory) return { folders: await this.roots(), parent: null };
    if (!await this.available(directory)) throw new Error('This folder is unavailable.');
    const entries = await fs.readdir(directory, { withFileTypes: true });
    const folders = entries.filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
      .map(entry => ({ name: entry.name, path: path.join(directory, entry.name) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const parent = path.dirname(directory);
    return { folders, parent: await this.available(parent) ? parent : null };
  }
}
