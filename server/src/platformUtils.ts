import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * Cross-platform executable resolver supporting Windows (.exe/.cmd/.bat),
 * macOS, and Linux without invoking external `which`/`where` shells.
 */
export function findExecutable(
  names: string[],
  extraPaths: string[] = [],
  platform: NodeJS.Platform = process.platform,
): string | undefined {
  const isWin = platform === 'win32';
  const winExts = isWin
    ? Array.from(
        new Set([
          '.exe',
          '.cmd',
          '.bat',
          '',
          ...(process.env.PATHEXT || '.EXE;.CMD;.BAT')
            .split(';')
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean),
        ]),
      )
    : [''];

  const expand = (basePath: string): string[] => {
    if (!isWin) return [basePath];
    const lower = basePath.toLowerCase();
    if (winExts.some((ext) => ext && lower.endsWith(ext))) {
      return [basePath];
    }
    return winExts.map((ext) => `${basePath}${ext}`);
  };

  const candidates: string[] = [];
  for (const extra of extraPaths) {
    if (!extra) continue;
    candidates.push(...expand(extra));
  }

  const envPath = process.env.PATH || process.env.Path || '';
  const pathSep = isWin ? ';' : path.delimiter;
  for (const dir of envPath.split(pathSep).filter(Boolean)) {
    for (const name of names) {
      candidates.push(...expand(path.join(dir, name)));
    }
  }

  for (const c of candidates) {
    try {
      if (!fs.existsSync(c)) continue;
      const st = fs.statSync(c);
      if (!st.isFile()) continue;
      if (!isWin) {
        fs.accessSync(c, fs.constants.X_OK);
      }
      return c;
    } catch {
      // keep searching
    }
  }
  return undefined;
}

/**
 * Returns venv python executable candidates in priority order for the given OS.
 */
export function getVenvPythonCandidates(
  venvDir: string,
  platform: NodeJS.Platform = process.platform,
): string[] {
  if (platform === 'win32') {
    return [
      path.join(venvDir, 'Scripts', 'python.exe'),
      path.join(venvDir, 'Scripts', 'python3.exe'),
      path.join(venvDir, 'python.exe'),
    ];
  }
  return [
    path.join(venvDir, 'bin', 'python3'),
    path.join(venvDir, 'bin', 'python'),
  ];
}

/**
 * Locates the best available Python interpreter across virtual environments
 * and system PATH on Windows, macOS, and Linux.
 */
export function findPythonExecutable(
  venvDirs: string[] = [],
  platform: NodeJS.Platform = process.platform,
): string {
  const envOverride = process.env.VYUTPATTI_PYTHON?.trim();
  if (envOverride && fs.existsSync(envOverride)) {
    return envOverride;
  }

  const extraPaths: string[] = [];
  for (const dir of venvDirs) {
    if (!dir) continue;
    extraPaths.push(...getVenvPythonCandidates(dir, platform));
  }

  if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    for (const ver of ['Python313', 'Python312', 'Python311', 'Python310']) {
      extraPaths.push(path.join(localAppData, 'Programs', 'Python', ver, 'python.exe'));
    }
    return findExecutable(['python', 'python3', 'py'], extraPaths, platform) || 'python';
  }

  extraPaths.push('/opt/homebrew/bin/python3', '/usr/local/bin/python3', '/usr/bin/python3');
  return findExecutable(['python3', 'python'], extraPaths, platform) || 'python3';
}

/**
 * Node.js on Windows requires `shell: true` when spawning `.cmd` or `.bat` shims
 * (e.g., `gcloud.cmd`, `gemini.cmd`, `agy.cmd`), whereas `.exe` and POSIX binaries
 * should run with `shell: false`.
 */
export function execNeedsShell(
  binPath: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  if (platform !== 'win32') return false;
  return /\.(cmd|bat)$/i.test(binPath);
}

/**
 * Mirrors a read-only SQLite file into a local temp path in a Windows-safe way.
 * On Windows, replacing a file that another handle still holds can throw EPERM/EBUSY;
 * when that happens, we cleanly fall back to opening the fresh temporary copy directly.
 */
export function safeMirrorCopyFile(
  sourcePath: string,
  targetPath: string,
  sourceStats?: fs.Stats,
): string {
  const st = sourceStats || fs.statSync(sourcePath);
  const size = st.size;
  const mtimeMs = Math.floor(st.mtimeMs);

  let needCopy = true;
  try {
    const dst = fs.statSync(targetPath);
    if (dst.size === size && Math.floor(dst.mtimeMs) === mtimeMs) {
      needCopy = false;
    }
  } catch {
    needCopy = true;
  }

  if (!needCopy) {
    return targetPath;
  }

  const tmpCopy = `${targetPath}.tmp.${process.pid}.${Date.now()}`;
  fs.copyFileSync(sourcePath, tmpCopy);
  try {
    fs.renameSync(tmpCopy, targetPath);
    try {
      fs.utimesSync(targetPath, st.atime, st.mtime);
    } catch {
      // ignore utimes errors
    }
    return targetPath;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    // On Windows, replacing an existing or open read-only file can fail with EPERM/EBUSY/EACCES/EEXIST
    if (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES' || code === 'EEXIST') {
      try {
        if (fs.existsSync(targetPath)) {
          fs.unlinkSync(targetPath);
          fs.renameSync(tmpCopy, targetPath);
          try {
            fs.utimesSync(targetPath, st.atime, st.mtime);
          } catch {
            // ignore
          }
          return targetPath;
        }
      } catch {
        // Still locked by another process: safely open the fresh tmpCopy directly
        return tmpCopy;
      }
      return tmpCopy;
    }
    try {
      fs.unlinkSync(tmpCopy);
    } catch {
      // ignore
    }
    throw err;
  }
}
