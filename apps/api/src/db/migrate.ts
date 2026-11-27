import { migrate } from "drizzle-orm/bun-sql/migrator";
import { client, db } from ".";

await migrate(db, { migrationsFolder: new URL("../../drizzle", import.meta.url).pathname });
console.log("Migrations applied");
await client.close();
