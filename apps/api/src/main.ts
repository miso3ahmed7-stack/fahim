// Runs the API alone, with every setting given from outside. Development uses it now, and a cloud server can later.
import { buildApp } from './app.ts';
import { readConfig } from './config.ts';
import { localAi } from '@fahim/local-ai';
import { settingsFile } from './settings/settings.ts';
import { connect, prepare } from '@fahim/database';
import { folderStorage } from '@fahim/storage';

try {
  const config = readConfig(process.env);
  const database = connect({ connectionString: config.databaseUrl }, (error) => console.error(`Database problem: ${error.message}`));
  await prepare(database);
  const app = buildApp({ database, library: { db: database.db, storage: folderStorage(config.filesFolder), settings: settingsFile(config.aiSettings, localAi(config.localAi, config.logsFolder)) }, allowedHosts: config.allowedHosts, logger: { level: config.logLevel } });
  await app.listen({ host: '127.0.0.1', port: config.port });

  const stop = async () => {
    await app.close();
    await database.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
