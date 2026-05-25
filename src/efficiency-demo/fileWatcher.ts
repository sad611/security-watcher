import * as fs from "fs";
import * as path from "path";
import { hashBuffer, hashString, shortHash } from "../utils/hash";
import type { HashAlgorithm } from "../utils/hash";
import {
  SEPARATOR_LENGTH,
  FILE_WATCHER_POLL_INTERVAL,
  FILE_CONTENT_PREVIEW_MAX_LENGTH,
  HASH_DISPLAY_LENGTH,
  STRING_ENCODING,
  SNAPSHOT_STORE_DIR,
  getConfiguredHashAlgorithm,
} from "../utils/config";

type FileSnapshot = Map<string, string>;

// ── Snapshot store (git-like object storage) ─────────────────────────────────

function storeDir(watchedDir: string): string {
  return path.join(watchedDir, SNAPSHOT_STORE_DIR);
}

function snapshotToObject(snapshot: FileSnapshot): Record<string, string> {
  return Object.fromEntries(snapshot);
}

function objectToSnapshot(obj: Record<string, string>): FileSnapshot {
  return new Map(Object.entries(obj));
}

/** Serialises the snapshot and returns its content-hash (the "commit hash"). */
function snapshotContentHash(snapshot: FileSnapshot, algorithm: HashAlgorithm): string {
  const json = JSON.stringify(snapshotToObject(snapshot), null, 2);
  return hashString(json, algorithm);
}

/** Saves snapshot to .hash-store/<hash>.json and updates HEAD. */
function persistSnapshot(snapshot: FileSnapshot, algorithm: HashAlgorithm, watchedDir: string): string {
  const store = storeDir(watchedDir);
  fs.mkdirSync(store, { recursive: true });

  const hash = snapshotContentHash(snapshot, algorithm);
  const objectPath = path.join(store, `${hash}.json`);

  if (!fs.existsSync(objectPath)) {
    const payload = {
      algorithm,
      timestamp: new Date().toISOString(),
      files: snapshotToObject(snapshot),
    };
    fs.writeFileSync(objectPath, JSON.stringify(payload, null, 2), STRING_ENCODING);
  }

  fs.writeFileSync(path.join(store, "HEAD"), hash, STRING_ENCODING);
  return hash;
}

/** Loads the snapshot referenced by HEAD, or null if no store exists yet. */
function loadLatestSnapshot(watchedDir: string): { snapshot: FileSnapshot; hash: string } | null {
  const store = storeDir(watchedDir);
  const headPath = path.join(store, "HEAD");

  if (!fs.existsSync(headPath)) return null;

  const hash = fs.readFileSync(headPath, STRING_ENCODING).trim();
  const objectPath = path.join(store, `${hash}.json`);

  if (!fs.existsSync(objectPath)) return null;

  const payload = JSON.parse(fs.readFileSync(objectPath, STRING_ENCODING));
  return { snapshot: objectToSnapshot(payload.files), hash };
}

// ── Directory scanning ────────────────────────────────────────────────────────

function snapshotDirectory(dirPath: string, algorithm: HashAlgorithm): FileSnapshot {
  const snapshot: FileSnapshot = new Map();

  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });

  for (const entry of entries) {
    // Skip the store folder itself, just like git ignores .git/
    if (entry.name === SNAPSHOT_STORE_DIR) continue;

    if (entry.isFile()) {
      const filePath = path.join(dirPath, entry.name);
      const content = fs.readFileSync(filePath);
      const hash = hashBuffer(content, algorithm);
      snapshot.set(filePath, hash);
    }
  }

  return snapshot;
}

// ── Change detection ──────────────────────────────────────────────────────────

interface ChangeReport {
  added: string[];
  removed: string[];
  modified: { file: string; oldHash: string; newHash: string }[];
}

function compareSnapshots(before: FileSnapshot, after: FileSnapshot): ChangeReport {
  const report: ChangeReport = { added: [], removed: [], modified: [] };

  for (const [filePath, newHash] of after) {
    if (!before.has(filePath)) {
      report.added.push(filePath);
    } else {
      const oldHash = before.get(filePath)!;
      if (oldHash !== newHash) {
        report.modified.push({ file: filePath, oldHash, newHash });
      }
    }
  }

  for (const [filePath] of before) {
    if (!after.has(filePath)) {
      report.removed.push(filePath);
    }
  }

  return report;
}

function printChangeReport(report: ChangeReport, algorithm: HashAlgorithm, newHash: string): void {
  const hasChanges =
    report.added.length > 0 ||
    report.removed.length > 0 ||
    report.modified.length > 0;

  if (!hasChanges) return;

  const timestamp = new Date().toLocaleTimeString("pt-BR");
  const separator = "─".repeat(SEPARATOR_LENGTH);

  console.log(`\n${separator}`);
  console.log(`  MUDANÇAS DETECTADAS  [${timestamp}]`);
  console.log(`  Snapshot salvo: ${shortHash(newHash)} (${newHash.substring(0, HASH_DISPLAY_LENGTH)}...)`);
  console.log(separator);

  for (const file of report.added) {
    const content = fs.readFileSync(file);
    const hash = hashBuffer(content, algorithm);
    console.log(`\n  ✅  NOVO ARQUIVO`);
    console.log(`      Arquivo : ${path.basename(file)}`);
    console.log(`      Hash    : ${hash}`);
    console.log(`      Curto   : ${shortHash(hash)} (estilo Git)`);
  }

  for (const file of report.removed) {
    console.log(`\n  ❌  ARQUIVO REMOVIDO`);
    console.log(`      Arquivo : ${path.basename(file)}`);
  }

  for (const change of report.modified) {
    console.log(`\n  ✏️   ARQUIVO MODIFICADO`);
    console.log(`      Arquivo   : ${path.basename(change.file)}`);
    console.log(`      Hash antes: ${change.oldHash}`);
    console.log(`      Hash depois: ${change.newHash}`);
    console.log(`      Curto antes : ${shortHash(change.oldHash)}`);
    console.log(`      Curto depois: ${shortHash(change.newHash)}`);

    try {
      const newContent = fs.readFileSync(change.file, STRING_ENCODING);
      if (newContent.length < FILE_CONTENT_PREVIEW_MAX_LENGTH) {
        console.log(`      Conteúdo: "${newContent.trim()}"`);
      }
    } catch {
      // arquivo pode não ser texto
    }
  }

  console.log(`\n${separator}`);
}

// ── Entry point ───────────────────────────────────────────────────────────────

export function startFileWatcher(dirPath: string): void {
  const separator = "─".repeat(SEPARATOR_LENGTH);
  const absolutePath = path.resolve(dirPath);
  const algorithm = getConfiguredHashAlgorithm();
  const store = storeDir(absolutePath);

  console.log(`\n${separator}`);
  console.log("  DEMONSTRAÇÃO: DETECÇÃO DE MUDANÇAS VIA HASH (estilo Git)");
  console.log(separator);
  console.log(`\n  Monitorando: ${absolutePath}`);
  console.log(`  Store      : ${store}`);
  console.log(`  Algoritmo  : ${algorithm.toUpperCase()}`);
  console.log(`  Intervalo  : ${FILE_WATCHER_POLL_INTERVAL}ms\n`);
  console.log("  Faça mudanças nos arquivos dentro de watch-root/");
  console.log("  (crie, edite ou delete arquivos para ver a detecção ao vivo)");
  console.log(`\n${separator}`);

  const existing = loadLatestSnapshot(absolutePath);
  let currentSnapshot: FileSnapshot;

  if (existing) {
    currentSnapshot = existing.snapshot;
    console.log(`\n  Snapshot restaurado: ${shortHash(existing.hash)} (${existing.hash.substring(0, HASH_DISPLAY_LENGTH)}...)`);
    console.log(`  Arquivos indexados : ${currentSnapshot.size}`);
  } else {
    currentSnapshot = snapshotDirectory(absolutePath, algorithm);
    const hash = persistSnapshot(currentSnapshot, algorithm, absolutePath);
    console.log(`\n  Snapshot inicial criado: ${shortHash(hash)} (${hash.substring(0, HASH_DISPLAY_LENGTH)}...)`);
    console.log(`  Arquivos indexados     : ${currentSnapshot.size}`);
  }

  for (const [filePath, hash] of currentSnapshot) {
    console.log(`    ${path.basename(filePath)} → ${shortHash(hash)} (${hash.substring(0, HASH_DISPLAY_LENGTH)}...)`);
  }

  if (currentSnapshot.size === 0) {
    console.log("    (diretório vazio — crie arquivos para começar)");
  }

  setInterval(() => {
    const newSnapshot = snapshotDirectory(absolutePath, algorithm);
    const report = compareSnapshots(currentSnapshot, newSnapshot);

    const hasChanges =
      report.added.length > 0 ||
      report.removed.length > 0 ||
      report.modified.length > 0;

    if (hasChanges) {
      const hash = persistSnapshot(newSnapshot, algorithm, absolutePath);
      printChangeReport(report, algorithm, hash);
      currentSnapshot = newSnapshot;
    }
  }, FILE_WATCHER_POLL_INTERVAL);
}
