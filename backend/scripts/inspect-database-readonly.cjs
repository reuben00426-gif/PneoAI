// Read-only PostgreSQL inventory for an approved, network-enabled environment.
// Uses DATABASE_URL injected by an approved secret store or shell environment.
// Deliberately does not load backend/.env, which may contain rotated credentials.
const { PrismaClient } = require("@prisma/client");

if (!process.env.DATABASE_URL) {
  console.error(JSON.stringify({ diagnostic: "blocked", reason: "DATABASE_URL is not securely injected into this process." }));
  process.exit(2);
}

// Keep Prisma's raw initialization error logging disabled. The catch below
// intentionally emits only a sanitized error class/code.
const prisma = new PrismaClient();

const run = async () => {
  try {
    const target = await prisma.$queryRaw`
      SELECT current_database() AS database,
             current_schema() AS schema,
             current_setting('server_version') AS server_version
    `;

    const migrationTableExists = await prisma.$queryRaw`
      SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists
    `;

    let migrations = [];
    if (migrationTableExists[0]?.exists) {
      migrations = await prisma.$queryRaw`
        SELECT migration_name AS name,
               started_at AS started,
               finished_at AS finished,
               rolled_back_at AS rolled_back,
               logs IS NOT NULL AND logs <> '' AS has_logs
        FROM public._prisma_migrations
        ORDER BY started_at, migration_name
      `;
    }

    const tables = await prisma.$queryRaw`
      SELECT table_schema AS schema, table_name AS table
      FROM information_schema.tables
      WHERE table_type = 'BASE TABLE'
        AND table_schema NOT IN ('pg_catalog', 'information_schema')
      ORDER BY table_schema, table_name
    `;

    const columns = await prisma.$queryRaw`
      SELECT table_schema AS schema, table_name AS table, column_name AS column,
             data_type, udt_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
      ORDER BY table_schema, table_name, ordinal_position
    `;

    const indexes = await prisma.$queryRaw`
      SELECT ns.nspname AS schema,
             tbl.relname AS table,
             idx.relname AS name,
             ix.indisunique AS is_unique,
             ix.indisprimary AS is_primary,
             ix.indisvalid AS is_valid,
             ix.indisready AS is_ready,
             ARRAY(
               SELECT att.attname
               FROM unnest(ix.indkey) WITH ORDINALITY AS key(attnum, ord)
               LEFT JOIN pg_attribute att
                 ON att.attrelid = tbl.oid AND att.attnum = key.attnum
               ORDER BY key.ord
             ) AS columns,
             ix.indpred IS NOT NULL AS is_partial
      FROM pg_index ix
      JOIN pg_class tbl ON tbl.oid = ix.indrelid
      JOIN pg_class idx ON idx.oid = ix.indexrelid
      JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
      WHERE ns.nspname NOT IN ('pg_catalog', 'information_schema')
      ORDER BY ns.nspname, tbl.relname, idx.relname
    `;

    const foreignKeys = await prisma.$queryRaw`
      SELECT ns.nspname AS schema,
             tbl.relname AS table,
             con.conname AS name,
             pg_get_constraintdef(con.oid, true) AS definition,
             con.convalidated AS validated
      FROM pg_constraint con
      JOIN pg_class tbl ON tbl.oid = con.conrelid
      JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
      WHERE con.contype = 'f'
        AND ns.nspname NOT IN ('pg_catalog', 'information_schema')
      ORDER BY ns.nspname, tbl.relname, con.conname
    `;

    const safeMigrations = migrations.map((row) => ({
      name: row.name,
      started: row.started,
      finished: row.finished,
      rolledBack: row.rolled_back,
      hasLogs: row.has_logs,
      succeeded: Boolean(row.finished) && !row.rolled_back,
      failed: !row.finished && !row.rolled_back && row.has_logs,
      incomplete: !row.finished && !row.rolled_back && !row.has_logs,
    }));

    console.log(JSON.stringify({
      target,
      migrationTableExists: migrationTableExists[0]?.exists || false,
      migrations: safeMigrations,
      tables,
      columns,
      indexes,
      foreignKeys,
    }, null, 2));
  } catch (error) {
    // Prisma initialization messages can include connection details. Emit only
    // the error class/code so the diagnostic cannot reveal URL or credentials.
    console.error(JSON.stringify({
      diagnostic: "failed",
      errorType: error.name || "Error",
      prismaCode: error.errorCode || null,
      nodeCode: error.code || null,
      clientVersion: error.clientVersion || null,
      message: "No raw error message emitted; check network access and secure environment configuration.",
    }));
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
};

run();
