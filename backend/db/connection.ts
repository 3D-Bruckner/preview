// The data layer's connection (conventions: architecture/data-layer, stacks/sqlite), opened by the kit (next-app-kit/database): only
// backend/db/ holds better-sqlite3 and kysely; the rest of backend/ calls the store's functions (store.ts), and ESLint keeps the client and
// the migrations inside backend/db/.
import { openDatabase as open, type Database, type Exec as KitExec } from "next-app-kit/database";
import { MIGRATIONS } from "./migrations";
import type { DB } from "./schema";

/** What the queries run on (the kit's), over preview's schema. */
export type Exec = KitExec<DB>;

/** Opens DATA_DIR/preview.sqlite (creating the directory), brought to the last migration. */
export const openDatabase = (dataDir: string): Database<DB> => open<DB>(dataDir, "preview.sqlite", MIGRATIONS);
