import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import {
  SEPARATOR_LENGTH,
  STRING_ENCODING,
  HASH_OUTPUT_FORMAT,
  getConfiguredHashAlgorithm,
} from "../utils/config";
import type { HashAlgorithm } from "../utils/hash";

const DB_PATH = path.resolve(__dirname, "../../data/users.json");
const SEP = "─".repeat(SEPARATOR_LENGTH);

interface StoredUser {
  username: string;
  salt: string;
  hash: string;
  algorithm?: HashAlgorithm;
}

const CHARSET = "abcdefghijklmnopqrstuvwxyz0123456789";

function* candidates(maxLength: number): Generator<string> {
  for (let length = 1; length <= maxLength; length++) {
    const indices = new Array(length).fill(0);
    while (true) {
      yield indices.map((i) => CHARSET[i]).join("");
      let pos = length - 1;
      while (pos >= 0) {
        indices[pos]++;
        if (indices[pos] < CHARSET.length) break;
        indices[pos] = 0;
        pos--;
      }
      if (pos < 0) break;
    }
  }
}

function clearLine(): void {
  process.stdout.write("\r\x1b[K");
}

function formatRate(rate: number): string {
  if (rate >= 1_000_000) return `${(rate / 1_000_000).toFixed(2)} M hash/s`;
  if (rate >= 1_000) return `${(rate / 1_000).toFixed(1)} K hash/s`;
  return `${rate.toFixed(0)} hash/s`;
}

function loadAllUsers(): StoredUser[] {
  if (!fs.existsSync(DB_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, "utf8")) as StoredUser[];
  } catch {
    return [];
  }
}

async function pickTarget(): Promise<StoredUser | null> {
  const users = loadAllUsers();

  if (users.length === 0) {
    console.log("\n  ⚠️  Nenhum usuário em data/users.json.");
    console.log("  Registre um usuário primeiro com: npm run manager\n");
    return null;
  }

  console.log("\n  Usuários disponíveis:\n");
  users.forEach((u, i) => console.log(`  [${i + 1}] ${u.username}`));
  console.log(`  [0] Aleatório\n`);

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise<string>((resolve) => rl.question("  Escolha: ", resolve));
  rl.close();

  const choice = parseInt(answer.trim(), 10);

  if (isNaN(choice) || choice === 0) {
    const picked = users[Math.floor(Math.random() * users.length)];
    console.log(`\n  Selecionado aleatoriamente: ${picked.username}`);
    return picked;
  }

  if (choice < 1 || choice > users.length) {
    console.log("\n  Opção inválida.");
    return null;
  }

  return users[choice - 1];
}

export async function runBruteforce(username: string | null, maxLength = 5): Promise<void> {
  console.log("\n" + SEP);
  console.log("  SIMULAÇÃO DE ATAQUE: FORÇA BRUTA INCREMENTAL");
  console.log(SEP);

  let target: StoredUser | null;

  if (username) {
    const all = loadAllUsers();
    target = all.find((u) => u.username === username) ?? null;
    if (!target) {
      console.log(`\n  ⚠️  Usuário "${username}" não encontrado em data/users.json.`);
      console.log("  Registre o usuário primeiro com: npm run manager\n");
      return;
    }
  } else {
    target = await pickTarget();
    if (!target) return;
  }

  const targetAlgorithm: HashAlgorithm = (target.algorithm ?? getConfiguredHashAlgorithm());
  console.log(`\n  Alvo          : ${username}`);
  console.log(`  Hash alvo     : ${target.hash}`);
  console.log(`  Salt          : ${target.salt}`);
  console.log(`  Algoritmo     : ${targetAlgorithm.toUpperCase()}`);
  console.log(`  Charset       : "${CHARSET}" (${CHARSET.length} chars)`);
  console.log(`  Comprimento   : 1 até ${maxLength} caracteres`);
  console.log(
    `\n  Iniciando ataque... (Ctrl+C para interromper)\n`
  );

  const startTime = Date.now();
  let attempts = 0;
  let lastReport = startTime;
  let lastAttempts = 0;
  let currentRate = 0;

  const REPORT_INTERVAL_MS = 200;

  for (const candidate of candidates(maxLength)) {
    const candidateHash = createHash(targetAlgorithm)
      .update(target.salt + candidate, STRING_ENCODING)
      .digest(HASH_OUTPUT_FORMAT);

    attempts++;

    const now = Date.now();
    const elapsed = now - lastReport;

    if (elapsed >= REPORT_INTERVAL_MS) {
      currentRate = ((attempts - lastAttempts) / elapsed) * 1000;
      lastAttempts = attempts;
      lastReport = now;

      clearLine();
      process.stdout.write(
        `  Tentativa #${attempts.toLocaleString("pt-BR")}  |  atual: "${candidate}"  |  ${formatRate(currentRate)}`
      );
    }

    if (candidateHash === target.hash) {
      clearLine();
      const totalElapsed = (Date.now() - startTime) / 1000;
      const avgRate = attempts / totalElapsed;

      console.log(`\n  ✅  SENHA ENCONTRADA!\n`);
      console.log(`  Senha         : "${candidate}"`);
      console.log(`  Tentativas    : ${attempts.toLocaleString("pt-BR")}`);
      console.log(`  Tempo total   : ${totalElapsed.toFixed(2)}s`);
      console.log(`  Média         : ${formatRate(avgRate)}`);
      console.log(
        `\n  REFLEXÃO: SHA-256 é rápido demais para armazenar senhas.`
      );
      console.log(
        `  bcrypt/Argon2 introduzem custo artificial — a mesma busca`
      );
      console.log(
        `  levaria horas ou anos com fator de custo alto.\n`
      );
      console.log(SEP);
      return;
    }
  }

  clearLine();
  const totalElapsed = (Date.now() - startTime) / 1000;
  const avgRate = attempts / totalElapsed;

  console.log(`\n  ❌  Senha não encontrada dentro de ${maxLength} caracteres.`);
  console.log(`  Tentativas    : ${attempts.toLocaleString("pt-BR")}`);
  console.log(`  Tempo total   : ${totalElapsed.toFixed(2)}s`);
  console.log(`  Média         : ${formatRate(avgRate)}`);
  console.log(`\n  Tente aumentar o comprimento máximo ou use uma senha mais curta.\n`);
  console.log(SEP);
}
