import { createHash, randomBytes } from "crypto";
import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import {
  SALT_LENGTH,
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
  password: string;
  salt: string;
  hash: string;
  algorithm?: HashAlgorithm;
}

function loadUsers(): StoredUser[] {
  if (!fs.existsSync(DB_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(DB_PATH, "utf8")) as StoredUser[];
  } catch {
    return [];
  }
}

function saveUsers(users: StoredUser[]): void {
  fs.writeFileSync(DB_PATH, JSON.stringify(users, null, 2), "utf8");
}

function generateSalt(): string {
  return randomBytes(SALT_LENGTH).toString(HASH_OUTPUT_FORMAT);
}

function hashPassword(password: string, salt: string, algorithm?: HashAlgorithm): string {
  const algo = algorithm ?? getConfiguredHashAlgorithm();
  return createHash(algo)
    .update(salt + password, STRING_ENCODING)
    .digest(HASH_OUTPUT_FORMAT);
}

function printHeader(title: string): void {
  console.log("\n" + SEP);
  console.log(`  ${title}`);
  console.log(SEP);
}

function printRawDb(): void {
  const raw = fs.readFileSync(DB_PATH, "utf8");
  console.log("\n  [ARQUIVO CIFRADO] Conteúdo real de data/users.json:");
  console.log("  (Isso é o que um atacante veria ao roubar o banco de dados)\n");
  raw.split("\n").forEach((line) => console.log("  " + line));
}

function printDecodedTable(users: StoredUser[]): void {
  console.log("\n  [TABELA LEGÍVEL] Visão interpretada dos dados armazenados:\n");
  console.log(
    "  " +
      "USUÁRIO".padEnd(14) +
      "SENHA".padEnd(16) +
      "SALT (32 hex chars)".padEnd(36) +
      "ALGO".padEnd(8) +
      "HASH (primeiros 32 chars)"
  );
  console.log("  " + "─".repeat(SEPARATOR_LENGTH + 24));
  for (const u of users) {
    const shortSalt = u.salt.substring(0, 32);
    const shortHash = u.hash.substring(0, 32);
    const algo = (u.algorithm ?? getConfiguredHashAlgorithm()).toUpperCase();
    console.log(
      `  ${u.username.padEnd(14)}${u.password.padEnd(16)}${shortSalt.padEnd(36)}${algo.padEnd(8)}${shortHash}...`
    );
  }
  console.log(
    "\n  NOTA: num banco real, a coluna SENHA não existiria — só hash + salt."
  );
  console.log(
    "  O sistema recalcula (salt + tentativa) com o algoritmo configurado e compara com o hash."
  );
}

function registerUser(username: string, password: string, algorithm?: HashAlgorithm): void {
  const users = loadUsers();

  if (users.find((u) => u.username === username)) {
    console.log(`\n  ⚠️  Usuário "${username}" já existe.`);
    return;
  }

  const salt = generateSalt();
  const hash = hashPassword(password, salt, algorithm);
  const newUser: StoredUser = { username, password, salt, hash };
  if (algorithm) newUser.algorithm = algorithm;
  users.push(newUser);
  saveUsers(users);

  console.log(`\n  ✅  Usuário "${username}" registrado com sucesso.`);
  console.log(`\n  Salt gerado  : ${salt}`);
  console.log(`  Algoritmo    : ${ (algorithm ?? getConfiguredHashAlgorithm()).toUpperCase()}`);
  console.log(`  Entrada hash : salt + "${password}"`);
  console.log(`  Hash gerado  : ${hash}`);
  console.log(
    `\n  A senha "${password}" NUNCA foi salva — apenas seu hash com salt.`
  );
}

function authenticateUser(username: string, attempt: string): void {
  const users = loadUsers();
  const user = users.find((u) => u.username === username);

  if (!user) {
    console.log(`\n  ⚠️  Usuário "${username}" não encontrado.`);
    return;
  }

  const attemptHash = hashPassword(attempt, user.salt);

  console.log(`\n  Usuário       : ${username}`);
  console.log(`  Salt          : ${user.salt}`);
  console.log(`  Hash armazenado    : ${user.hash}`);
  console.log(`  Hash da tentativa  : ${attemptHash}`);

  if (attemptHash === user.hash) {
    console.log(`\n  ✅  ACESSO PERMITIDO — hashes coincidem.`);
  } else {
    console.log(`\n  ❌  ACESSO NEGADO — hashes diferentes.`);
  }
}

function listUsers(): void {
  const users = loadUsers();

  if (users.length === 0) {
    console.log("\n  Nenhum usuário registrado ainda.");
    return;
  }

  printRawDb();
  printDecodedTable(users);
}

function menu(): void {
  console.log("\n  Escolha uma opção:");
  console.log("  [1] Criar novo login");
  console.log("  [2] Autenticar usuário");
  console.log("  [3] Listar usuários (cifrado + legível)");
  console.log("  [0] Sair\n");
}

export async function startPasswordManager(): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = (question: string): Promise<string> =>
    new Promise((resolve) => rl.question(question, resolve));

  printHeader("GERENCIADOR DE SENHAS — demonstração de hash + salt");
  console.log(
    "\n  Cada login é salvo em data/users.json como {username, password, salt, hash}."
  );
  console.log("  (A senha é salva aqui só para fins de demonstração.)");

  let running = true;

  while (running) {
    menu();
    const choice = (await ask("  > ")).trim();

    switch (choice) {
      case "1": {
        printHeader("REGISTRAR NOVO USUÁRIO");
        const username = (await ask("  Nome de usuário: ")).trim();
        const password = (await ask("  Senha          : ")).trim();
        // Ask which hash algorithm to use for this user
        const algoInput = (await ask("  Algoritmo (1) sha256  (2) sha512  [default 1]: ")).trim();
        let algorithm: HashAlgorithm | undefined;
        if (algoInput === "2" || algoInput.toLowerCase() === "sha512") {
          algorithm = "sha512";
        } else {
          // default to sha256 for any other input (including empty or '1'/'sha256')
          algorithm = "sha256";
        }

        registerUser(username, password, algorithm);
        break;
      }

      case "2": {
        printHeader("AUTENTICAR USUÁRIO");
        const username = (await ask("  Nome de usuário: ")).trim();
        const password = (await ask("  Senha          : ")).trim();
        authenticateUser(username, password);
        break;
      }

      case "3": {
        printHeader("LISTAR USUÁRIOS");
        listUsers();
        break;
      }

      case "0":
        running = false;
        console.log("\n  Saindo do gerenciador de senhas.\n");
        break;

      default:
        console.log("\n  Opção inválida. Tente novamente.");
    }
  }

  rl.close();
}
