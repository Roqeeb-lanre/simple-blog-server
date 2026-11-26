// Copies the local "blog" database to the "blog" database on Atlas.
// Run with: mongosh --quiet --nodb --file copy-to-atlas.js
// It only ever writes to the database named "blog". It never touches ribra, rogga, admin or local.

const fs = require("fs");

const envText = fs.readFileSync("/Users/roqeebojetola/Desktop/Blog/server/.env", "utf8");
const line = envText.split("\n").find((l) => l.trim().startsWith("MONGO_URI="));
if (!line) throw new Error("No MONGO_URI= line in server/.env");
const atlasUri = line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
if (!atlasUri.startsWith("mongodb+srv://")) throw new Error("MONGO_URI is not an Atlas (mongodb+srv://) string");

const DB_NAME = "blog"; // hard-coded on purpose
const COLLECTIONS = ["articles", "users"];

const localDb = new Mongo("mongodb://localhost:27017").getDB(DB_NAME);
const atlasDb = new Mongo(atlasUri).getDB(DB_NAME);

if (atlasDb.getName() !== "blog") throw new Error("Safety stop: target is not 'blog'");

for (const name of COLLECTIONS) {
  const existing = atlasDb[name].countDocuments();
  if (existing > 0) {
    print(`SKIP ${name}: Atlas blog.${name} already has ${existing} documents (not overwriting)`);
    continue;
  }
  const docs = localDb[name].find().toArray();
  if (docs.length) atlasDb[name].insertMany(docs); // keeps the same _ids so article authors still match users
  print(`Copied ${docs.length} ${name} -> Atlas blog.${name}`);
}

// Recreate indexes (e.g. unique email, slug) from local
for (const name of COLLECTIONS) {
  const idx = localDb[name].getIndexes().filter((i) => i.name !== "_id_");
  for (const i of idx) {
    const { key, v, ns, ...opts } = i;
    try { atlasDb[name].createIndex(key, opts); } catch (e) { print(`index ${i.name} on ${name}: ${e.message}`); }
  }
}

print("Atlas blog now has: " + COLLECTIONS.map((c) => `${c}=${atlasDb[c].countDocuments()}`).join(", "));
