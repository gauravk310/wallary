import { Resolver } from 'node:dns/promises';
import { MongoClient, type Db } from 'mongodb';

const globalForMongo = globalThis as typeof globalThis & {
  __wallaryMongoClientPromise?: Promise<MongoClient>;
  __wallaryIndexesEnsured?: boolean;
};

/**
 * Resolves a mongodb+srv:// URI using an explicit public-DNS Resolver so
 * Next.js on Windows does not hit local DNS querySrv ECONNREFUSED errors.
 */
async function resolveSrvUri(rawUri: string): Promise<string> {
  if (!rawUri.startsWith('mongodb+srv://')) {
    return rawUri;
  }

  const parsed = new URL(rawUri);
  const host = parsed.hostname;
  const resolver = new Resolver();
  resolver.setServers(['8.8.8.8', '1.1.1.1']);

  const srvRecords = await resolver.resolveSrv(`_mongodb._tcp.${host}`);
  const hosts = srvRecords.map((r) => `${r.name}:${r.port}`).join(',');

  const params = new URLSearchParams(parsed.searchParams);
  if (!params.has('tls') && !params.has('ssl')) {
    params.set('tls', 'true');
  }

  try {
    const txtRecords = await resolver.resolveTxt(host);
    const txtQuery = txtRecords.flat().join('&');
    const txtParams = new URLSearchParams(txtQuery);
    for (const [k, v] of txtParams.entries()) {
      if (!params.has(k)) {
        params.set(k, v);
      }
    }
  } catch {
    // TXT record is optional
  }

  const auth =
    parsed.username || parsed.password
      ? `${parsed.username}:${parsed.password}@`
      : '';
  const pathname = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '/';
  return `mongodb://${auth}${hosts}${pathname}?${params.toString()}`;
}

function getClientPromise(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not defined in environment variables.');
  }

  if (!globalForMongo.__wallaryMongoClientPromise) {
    globalForMongo.__wallaryMongoClientPromise = resolveSrvUri(uri).then((resolvedUri) =>
      new MongoClient(resolvedUri).connect()
    );
  }
  return globalForMongo.__wallaryMongoClientPromise;
}

function getDbNameFromUri(): string {
  if (process.env.MONGODB_DB) return process.env.MONGODB_DB;
  const rawUri = process.env.MONGODB_URI;
  if (rawUri) {
    const pathname = new URL(rawUri).pathname.replace(/^\/+/, '');
    if (pathname) return pathname;
  }
  throw new Error('Database name must be specified in MONGODB_URI or MONGODB_DB.');
}

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  const db = client.db(getDbNameFromUri());

  if (!globalForMongo.__wallaryIndexesEnsured) {
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    globalForMongo.__wallaryIndexesEnsured = true;
  }

  return db;
}
