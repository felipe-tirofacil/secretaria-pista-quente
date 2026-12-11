// ---------------------------------------------------------------------------
// Backup automatico do banco SQLite (volume /data, sem custo extra).
//
// Como funciona: o proprio SQLite gera um snapshot consistente com
// `VACUUM INTO` (nao precisa parar o servidor nem copiar o arquivo
// enquanto ele esta em uso — o VACUUM le o banco com transacao e grava
// uma copia integra). O backup roda:
//   - 1x ao subir o servidor (com atraso de 1 minuto, para nao atrasar
//     a subida), e
//   - a cada 24 horas, por temporizador interno (setInterval).
// Nao depende de servico externo nem de cron da Railway: o processo do
// servidor ja fica no ar 24h. Se a Railway reiniciar o servico, o
// temporizador recomeca e o backup de subida cobre o dia.
// Onde fica: <DATA_DIR>/backups/app-AAAA-MM-DD-HHmmss.db
// Retencao: 30 dias (arquivos mais antigos sao apagados), mantendo
// sempre os 7 backups mais recentes, mesmo que passem de 30 dias.
// Restauracao: ver scripts/restore-backup.sh (copia o backup por cima
// de app.db com o servidor parado e guarda uma copia do atual antes).
// O backup cobre o BANCO (contas, paginas, termos, circulares). Os
// uploads (fotos/PDFs) ficam em <DATA_DIR>/uploads e nao entram no
// arquivo .db — para copia completa, copie a pasta uploads junto.
// ---------------------------------------------------------------------------
import {
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { dataDir, getDb } from "./db";

export const BACKUP_RETENTION_DAYS = 30;
export const BACKUP_KEEP_MINIMUM = 7;
export const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 horas

export function backupDir(): string {
  const dir = join(dataDir(), "backups");
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function backupFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `app-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.db`
  );
}

export interface BackupResult {
  ok: boolean;
  file: string;
  sizeBytes: number;
  detail: string;
}

export function runBackup(now = new Date()): BackupResult {
  const dir = backupDir();
  const file = join(dir, backupFileName(now));
  try {
    // O arquivo do banco é o da conexão já aberta (getDb), não o
    // DATA_DIR relido aqui: o DATA_DIR é só o padrão na subida, e
    // reler o ambiente pode apontar para outro diretório — o backup
    // falhava com "Banco app.db ainda nao existe" quando a conexão
    // viva estava em outro lugar (corrida entre arquivos de teste que
    // usam DATA_DIR temporário, 11/12/2026).
    let dbPath = join(dataDir(), "app.db");
    try {
      const live = (getDb() as unknown as { $client?: { filename?: unknown } }).$client?.filename;
      if (typeof live === "string" && live) dbPath = live;
    } catch {
      // sem conexão viva: usa o caminho padrão
    }
    if (!existsSync(dbPath)) {
      return { ok: false, file, sizeBytes: 0, detail: "Banco app.db ainda nao existe." };
    }
    const db = new Database(dbPath, { readonly: true });
    try {
      // VACUUM INTO grava uma copia integra do banco no destino.
      // O caminho vai entre aspas simples (o diretorio e controlado
      // pelo servidor, nao vem de entrada do usuario).
      db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}';`);
    } finally {
      db.close();
    }
    const sizeBytes = statSync(file).size;
    pruneBackups(dir);
    return { ok: true, file, sizeBytes, detail: "Backup criado." };
  } catch (e) {
    return { ok: false, file, sizeBytes: 0, detail: String(e) };
  }
}

export function listBackups(): { file: string; sizeBytes: number; createdAt: string }[] {
  const dir = backupDir();
  return readdirSync(dir)
    .filter((f) => f.startsWith("app-") && f.endsWith(".db"))
    .map((f) => {
      const st = statSync(join(dir, f));
      return { file: f, sizeBytes: st.size, createdAt: st.mtime.toISOString() };
    })
    .sort((a, b) => (a.file < b.file ? 1 : -1));
}

function pruneBackups(dir: string): void {
  const files = readdirSync(dir)
    .filter((f) => f.startsWith("app-") && f.endsWith(".db"))
    .map((f) => ({ name: f, mtime: statSync(join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  const cutoff = Date.now() - BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  for (let i = 0; i < files.length; i++) {
    if (i >= BACKUP_KEEP_MINIMUM && files[i].mtime < cutoff) {
      try {
        rmSync(join(dir, files[i].name));
      } catch {
        // Apagar backup antigo e melhor esforco; nao derruba o backup novo.
      }
    }
  }
}

/** Agenda o backup diario; devolve o timer (para testes poderem limpar). */
export function scheduleBackups(): ReturnType<typeof setInterval> {
  // Backup de subida (1 min depois, para nao atrasar o healthcheck) e
  // depois a cada 24h.
  setTimeout(() => {
    const r = runBackup();
    console.log(
      `[backup] subida: ${r.ok ? `ok ${r.file} (${r.sizeBytes} bytes)` : `FALHOU: ${r.detail}`}`,
    );
  }, 60_000);
  return setInterval(() => {
    const r = runBackup();
    console.log(
      `[backup] diario: ${r.ok ? `ok ${r.file} (${r.sizeBytes} bytes)` : `FALHOU: ${r.detail}`}`,
    );
  }, BACKUP_INTERVAL_MS);
}
