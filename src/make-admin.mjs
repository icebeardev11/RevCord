import { getDb } from './db.mjs';

const username = process.argv[2];
if (!username) {
  console.error('Usage: node src/make-admin.mjs <username>');
  process.exit(1);
}

const db = getDb();
const res = db.prepare("UPDATE users SET admin = 1, role = 'admin' WHERE username = ?").run(username);
if (res.changes > 0) {
  console.log(`Granted admin privileges to "${username}".`);
} else {
  console.error(`User "${username}" not found.`);
  process.exit(1);
}
