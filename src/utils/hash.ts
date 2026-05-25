import { createHash } from "crypto";

export type HashAlgorithm = "sha256" | "sha512" | "sha1";

/**
 * Gera o hash de uma string usando o algoritmo especificado.
 */
export function hashString(input: string, algorithm: HashAlgorithm = "sha256"): string {
  return createHash(algorithm).update(input, "utf8").digest("hex");
}

/**
 * Gera o hash de um buffer (conteúdo binário de arquivo).
 */
export function hashBuffer(input: Buffer, algorithm: HashAlgorithm = "sha256"): string {
  return createHash(algorithm).update(input).digest("hex");
}

export function shortHash(hash: string, length: number = 7): string {
  return hash.substring(0, length);
}

export function compareHashes(hashA: string, hashB: string): boolean {
  return hashA === hashB;
}
