export const DEFAULT_HASH_ALGORITHM = "sha256" as const;
export const HASH_ALGORITHMS = {
  sha1: "sha1",
  sha256: "sha256",
  sha512: "sha512",
} as const;

export const HASH_BITS = {
  sha1: 160,
  sha256: 256,
  sha512: 512,
} as const;

export const DEFAULT_SHORT_HASH_LENGTH = 7;
export const HASH_DISPLAY_LENGTH = 32;

// File watching
export const WATCH_ROOT_DIR = "./watch-root";
export const FILE_WATCHER_POLL_INTERVAL = 500;
export const FILE_CONTENT_PREVIEW_MAX_LENGTH = 200;
export const SNAPSHOT_STORE_DIR = ".hash-store";

// Password security
export const SALT_LENGTH = 16;

export const SEPARATOR_LENGTH = 70;
export const STRING_ENCODING = "utf8" as const;
export const HASH_OUTPUT_FORMAT = "hex" as const;

import type { HashAlgorithm } from "./hash";

/**
 * Returns the configured hash algorithm at runtime.
 * Priority: `process.env.HASH_ALGORITHM` (if valid) -> `DEFAULT_HASH_ALGORITHM`.
 */
export function getConfiguredHashAlgorithm(): HashAlgorithm {
  const fromEnv = process.env.HASH_ALGORITHM?.toLowerCase();
  if (fromEnv && Object.values(HASH_ALGORITHMS).includes(fromEnv as any)) {
    return fromEnv as HashAlgorithm;
  }
  return DEFAULT_HASH_ALGORITHM as HashAlgorithm;
}
