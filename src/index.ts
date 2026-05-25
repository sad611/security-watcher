import { startFileWatcher } from "./efficiency-demo/fileWatcher";
import { startPasswordManager } from "./crypto-demo/passwordManager";
import { runBruteforce } from "./crypto-demo/bruteforce";
import { WATCH_ROOT_DIR } from "./utils/config";

const args = process.argv.slice(2);
const demoArg = args.find((a) => a.startsWith("--demo="));
const demo = demoArg ? demoArg.split("=")[1] : "all";

// brute-force accepts optional --user=<name> and --maxlen=<n>
const userArg = args.find((a) => a.startsWith("--user="));
const maxlenArg = args.find((a) => a.startsWith("--maxlen="));
const targetUser = userArg ? userArg.split("=")[1] : null;
const maxLen = maxlenArg ? parseInt(maxlenArg.split("=")[1], 10) : 5;

console.clear();
console.log("╔══════════════════════════════════════════════════════════════════════╗");
console.log("║       FUNÇÕES DE HASH SHA: SEGURANÇA E EFICIÊNCIA                    ║");
console.log("║                                                                      ║");
console.log("╚══════════════════════════════════════════════════════════════════════╝");
 
switch (demo) {
  case "manager":
    startPasswordManager().catch(console.error);
    break;

  case "bruteforce":
    runBruteforce(targetUser, maxLen).catch(console.error);
    break;

  case "watcher":
    startFileWatcher(WATCH_ROOT_DIR);
    break;

  case "all":
  default:
    console.log("\n  Executando todas as demos estáticas...");
    console.log("\n  Para os módulos interativos, execute:");
    console.log("  npm run manager            → gerenciador de senhas");
    console.log("  npm run bruteforce         → ataque força bruta");
    console.log("  npm run watcher            → monitoramento de arquivos\n");
    break;
}
