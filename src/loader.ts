import { Database } from "bun:sqlite";
import { homedir } from "node:os";
import { join } from "node:path";
import type { MessageJson, CursorState } from "./types.js";

type MessageRow = {
  id: string;
  session_id: string;
  time_created: number;
  data: string;
};

export function getOpenCodeStoragePath(): string {
  const xdgDataHome =
    process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share");
  return join(xdgDataHome, "opencode");
}

function openDb(dataPath: string): Database {
  return new Database(join(dataPath, "opencode.db"), { readonly: true });
}

function rowToMessage(row: MessageRow): MessageJson {
  const data = JSON.parse(row.data) as Omit<MessageJson, "id" | "sessionID">;
  return {
    id: row.id,
    sessionID: row.session_id,
    ...data,
  };
}

type SessionMessageData = {
  model?: { id?: string; providerID?: string };
  tokens?: MessageJson["tokens"];
  cost?: number;
  time?: MessageJson["time"];
};

function sessionRowToMessage(row: MessageRow): MessageJson {
  const data = JSON.parse(row.data) as SessionMessageData;
  return {
    id: row.id,
    sessionID: row.session_id,
    role: "assistant",
    model:
      data.model?.id && data.model?.providerID
        ? { providerID: data.model.providerID, modelID: data.model.id }
        : undefined,
    tokens: data.tokens,
    cost: data.cost,
    time: data.time,
  };
}

function tableExists(db: Database, name: string): boolean {
  return Boolean(
    db
      .query(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`)
      .get(name)
  );
}

function queryMessages(
  db: Database,
  clause?: string,
  params: number[] = []
): MessageJson[] {
  const byId = new Map<string, MessageJson>();

  if (tableExists(db, "message")) {
    const where = clause ? `WHERE ${clause}` : "";
    const rows = db
      .query(
        `SELECT id, session_id, time_created, data FROM message ${where}`
      )
      .all(...params) as MessageRow[];
    for (const row of rows) byId.set(row.id, rowToMessage(row));
  }

  if (tableExists(db, "session_message")) {
    const where = clause
      ? `WHERE type = 'assistant' AND ${clause}`
      : `WHERE type = 'assistant'`;
    const rows = db
      .query(
        `SELECT id, session_id, time_created, data FROM session_message ${where}`
      )
      .all(...params) as MessageRow[];
    for (const row of rows) byId.set(row.id, sessionRowToMessage(row));
  }

  return [...byId.values()];
}

function isValidMessage(msg: MessageJson, providerFilter?: string): boolean {
  if (msg.role === "user") return false;
  if (!msg.tokens) return false;

  if (providerFilter) {
    const providerId = msg.model?.providerID ?? msg.providerID ?? "unknown";
    if (providerId.toLowerCase() !== providerFilter) return false;
  }

  return true;
}

export async function loadRecentMessages(
  storagePath: string,
  hoursBack: number = 24,
  providerFilter?: string
): Promise<MessageJson[]> {
  const cutoffTime = Date.now() - hoursBack * 60 * 60 * 1000;

  try {
    const db = openDb(storagePath);
    try {
      return queryMessages(db, "time_created >= ?", [cutoffTime]).filter(
        (msg) => isValidMessage(msg, providerFilter)
      );
    } finally {
      db.close();
    }
  } catch (err) {
    console.error(`Error reading recent messages: ${err}`);
    return [];
  }
}

export async function loadMessages(
  storagePath: string,
  providerFilter?: string
): Promise<MessageJson[]> {
  try {
    const db = openDb(storagePath);
    try {
      return queryMessages(db).filter((msg) =>
        isValidMessage(msg, providerFilter)
      );
    } finally {
      db.close();
    }
  } catch (err) {
    console.error(`Error reading messages from database: ${err}`);
    return [];
  }
}

export function createCursor(): CursorState {
  return { lastTimestamp: 0 };
}

export async function loadMessagesIncremental(
  storagePath: string,
  cursor: CursorState,
  providerFilter?: string
): Promise<{ messages: MessageJson[]; cursor: CursorState }> {
  try {
    const db = openDb(storagePath);
    try {
      const messages = queryMessages(db, "time_created > ?", [
        cursor.lastTimestamp,
      ]).filter((msg) => isValidMessage(msg, providerFilter));

      let maxTimestamp = cursor.lastTimestamp;
      const sources = [
        ["message", "WHERE time_created > ?"],
        ["session_message", "WHERE type = 'assistant' AND time_created > ?"],
      ] as const;
      for (const [table, where] of sources) {
        if (!tableExists(db, table)) continue;
        const row = db
          .query(`SELECT max(time_created) as latest FROM ${table} ${where}`)
          .get(cursor.lastTimestamp) as { latest: number | null };
        if (row.latest !== null && row.latest > maxTimestamp) {
          maxTimestamp = row.latest;
        }
      }

      return {
        messages,
        cursor: { lastTimestamp: maxTimestamp },
      };
    } finally {
      db.close();
    }
  } catch (err) {
    console.error(`Error in incremental load: ${err}`);
    return {
      messages: [],
      cursor: { lastTimestamp: cursor.lastTimestamp },
    };
  }
}
