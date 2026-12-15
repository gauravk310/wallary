import { ObjectId } from 'mongodb';
import { getDb } from './mongodb';

const COLLECTION_NAME = 'user_files';

export interface UserFileDoc {
  _id?: ObjectId;
  userId: string;
  driveFileId: string;
  fileName: string;
  docName?: string;
  normalizedName?: string;
  category: string;
  subCategory: string;
  drivePath: string;
  driveUrl: string;
  mimeType: string;
  size: number;
  owner: string;
  uploadedAt: Date;
}

export interface UserFileDTO {
  id: string;
  driveFileId: string;
  fileName: string;
  docName: string;
  normalizedName: string;
  category: string;
  subCategory: string;
  drivePath: string;
  driveUrl: string;
  mimeType: string;
  size: number;
  owner: string;
  uploadedAt: string;
}

/**
 * Normalizes a document name for forgiving lookups (strips extension, lowercases,
 * and removes spaces/punctuation).
 */
export function normalizeDocKey(value: string): string {
  return value
    .trim()
    .replace(/\.[a-zA-Z0-9]{1,10}$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function toDTO(doc: UserFileDoc): UserFileDTO {
  const docName = doc.docName || doc.fileName.replace(/\.[a-zA-Z0-9]{1,10}$/, '');
  return {
    id: doc._id ? doc._id.toHexString() : doc.driveFileId,
    driveFileId: doc.driveFileId,
    fileName: doc.fileName,
    docName,
    normalizedName: doc.normalizedName || normalizeDocKey(docName),
    category: doc.category,
    subCategory: doc.subCategory,
    drivePath: doc.drivePath,
    driveUrl: doc.driveUrl,
    mimeType: doc.mimeType,
    size: doc.size,
    owner: doc.owner,
    uploadedAt: doc.uploadedAt.toISOString(),
  };
}

export async function listUserFiles(userId: string): Promise<UserFileDTO[]> {
  const db = await getDb();
  const col = db.collection<UserFileDoc>(COLLECTION_NAME);
  await Promise.all([
    col.createIndex({ userId: 1, uploadedAt: -1 }),
    col.createIndex({ userId: 1, normalizedName: 1 }),
  ]);
  const docs = await col.find({ userId }).sort({ uploadedAt: -1 }).toArray();
  return docs.map(toDTO);
}

export async function saveUserFile(input: Omit<UserFileDoc, '_id'>): Promise<UserFileDTO> {
  const db = await getDb();
  const col = db.collection<UserFileDoc>(COLLECTION_NAME);
  const result = await col.insertOne(input);
  return toDTO({ ...input, _id: result.insertedId });
}

export async function findUserFileById(
  userId: string,
  id: string
): Promise<UserFileDoc | null> {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  return db
    .collection<UserFileDoc>(COLLECTION_NAME)
    .findOne({ _id: new ObjectId(id), userId });
}

export async function deleteUserFileRecord(userId: string, id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const res = await db
    .collection<UserFileDoc>(COLLECTION_NAME)
    .deleteOne({ _id: new ObjectId(id), userId });
  return res.deletedCount > 0;
}
