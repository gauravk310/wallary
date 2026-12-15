import crypto from 'node:crypto';
import { getDb } from './mongodb';

const COLLECTION_NAME = 'google_drive_tokens';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_URL = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_DRIVE_FILES_URL = 'https://www.googleapis.com/drive/v3/files';
const GOOGLE_DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';

const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ');

export interface GoogleDriveTokenDoc {
  userId: string;
  driveEmail: string;
  driveName?: string;
  accessTokenEnc: string;
  refreshTokenEnc: string;
  expiresAt: Date;
  folderId?: string;
  updatedAt: Date;
}

export interface GoogleDriveStatus {
  configured: boolean;
  connected: boolean;
  email?: string;
  name?: string;
  folderId?: string;
}

export interface UploadedDriveFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  modifiedTime: string;
  webViewLink: string;
  drivePath: string;
}

export function sanitizeDriveSegment(value: string): string {
  return value.trim().replace(/[\\/]+/g, '-');
}

export function resolveTargetFileName(desiredName: string, originalFileName: string): string {
  const cleanedDesired = sanitizeDriveSegment(desiredName);
  const cleanedOriginal = sanitizeDriveSegment(originalFileName) || 'file';
  if (!cleanedDesired) {
    return cleanedOriginal;
  }
  const hasDesiredExt = /\.[a-zA-Z0-9]{1,10}$/.test(cleanedDesired);
  if (hasDesiredExt) {
    return cleanedDesired;
  }
  const extMatch = cleanedOriginal.match(/(\.[a-zA-Z0-9]{1,10})$/);
  return extMatch ? `${cleanedDesired}${extMatch[1]}` : cleanedDesired;
}

function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function getEncryptionKey(): Buffer {
  const secret =
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'wallary-dev-secret-change-in-prod';
  return crypto.createHash('sha256').update(secret).digest();
}

function encryptText(plainText: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptText(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Invalid encrypted token format.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function isGoogleDriveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getGoogleRedirectUri(origin?: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI;
  }
  const base = origin || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  return `${base.replace(/\/+$/, '')}/api/google-drive/callback`;
}

export function buildGoogleAuthUrl(state: string, redirectUri: string): string {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured.');
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: DRIVE_SCOPES,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Google Drive OAuth credentials are not configured.');
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || 'Failed to exchange OAuth code.');
  }

  return data;
}

export async function fetchGoogleUserInfo(accessToken: string): Promise<{
  email: string;
  name?: string;
}> {
  const res = await fetch(GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();
  if (!res.ok || !data.email) {
    throw new Error('Failed to fetch Google account profile.');
  }
  return { email: data.email, name: data.name };
}

export async function saveUserDriveConnection(params: {
  userId: string;
  driveEmail: string;
  driveName?: string;
  accessToken: string;
  refreshToken?: string;
  expiresIn: number;
}): Promise<void> {
  const db = await getDb();
  const col = db.collection<GoogleDriveTokenDoc>(COLLECTION_NAME);
  await col.createIndex({ userId: 1 }, { unique: true });

  const existing = await col.findOne({ userId: params.userId });
  const refreshTokenEnc = params.refreshToken
    ? encryptText(params.refreshToken)
    : existing?.refreshTokenEnc;

  if (!refreshTokenEnc) {
    throw new Error('Google did not return a refresh token. Please reconnect and grant consent.');
  }

  const expiresAt = new Date(Date.now() + Math.max(60, params.expiresIn - 60) * 1000);

  await col.updateOne(
    { userId: params.userId },
    {
      $set: {
        userId: params.userId,
        driveEmail: params.driveEmail,
        driveName: params.driveName,
        accessTokenEnc: encryptText(params.accessToken),
        refreshTokenEnc,
        expiresAt,
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );
}

export async function getUserDriveStatus(userId: string): Promise<GoogleDriveStatus> {
  const configured = isGoogleDriveConfigured();
  if (!configured) {
    return { configured: false, connected: false };
  }

  const db = await getDb();
  const doc = await db.collection<GoogleDriveTokenDoc>(COLLECTION_NAME).findOne({ userId });
  if (!doc) {
    return { configured: true, connected: false };
  }

  return {
    configured: true,
    connected: true,
    email: doc.driveEmail,
    name: doc.driveName,
    folderId: doc.folderId,
  };
}

export async function disconnectUserDrive(userId: string): Promise<void> {
  const db = await getDb();
  await db.collection<GoogleDriveTokenDoc>(COLLECTION_NAME).deleteOne({ userId });
}

async function getValidAccessToken(userId: string): Promise<{
  accessToken: string;
  folderId?: string;
}> {
  const db = await getDb();
  const col = db.collection<GoogleDriveTokenDoc>(COLLECTION_NAME);
  const doc = await col.findOne({ userId });
  if (!doc) {
    throw new Error('Google Drive is not connected for this account.');
  }

  if (doc.expiresAt.getTime() > Date.now() + 30_000) {
    return {
      accessToken: decryptText(doc.accessTokenEnc),
      folderId: doc.folderId,
    };
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('Google Drive OAuth credentials are not configured.');
  }

  const refreshToken = decryptText(doc.refreshTokenEnc);
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || 'Google Drive session expired. Please reconnect your account.'
    );
  }

  const newExpiresAt = new Date(
    Date.now() + Math.max(60, Number(data.expires_in || 3600) - 60) * 1000
  );

  await col.updateOne(
    { userId },
    {
      $set: {
        accessTokenEnc: encryptText(data.access_token),
        expiresAt: newExpiresAt,
        updatedAt: new Date(),
      },
    }
  );

  return {
    accessToken: data.access_token,
    folderId: doc.folderId,
  };
}

async function ensureWallaryFolder(
  userId: string,
  accessToken: string,
  existingFolderId?: string
): Promise<string> {
  if (existingFolderId) {
    const checkRes = await fetch(
      `${GOOGLE_DRIVE_FILES_URL}/${encodeURIComponent(existingFolderId)}?fields=id,trashed`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (checkRes.ok) {
      const folder = await checkRes.json();
      if (folder?.id && !folder.trashed) {
        return folder.id;
      }
    }
  }

  const q = encodeURIComponent(
    "name = 'Wallary' and mimeType = 'application/vnd.google-apps.folder' and trashed = false"
  );
  const listRes = await fetch(`${GOOGLE_DRIVE_FILES_URL}?q=${q}&fields=files(id,name)&pageSize=1`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  let folderId: string | undefined;
  if (listRes.ok) {
    const listData = await listRes.json();
    folderId = listData.files?.[0]?.id;
  }

  if (!folderId) {
    const createRes = await fetch(`${GOOGLE_DRIVE_FILES_URL}?fields=id`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Wallary',
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
    const created = await createRes.json();
    if (!createRes.ok || !created.id) {
      throw new Error(created.error?.message || 'Failed to create Wallary folder in Google Drive.');
    }
    folderId = created.id;
  }

  const db = await getDb();
  await db
    .collection<GoogleDriveTokenDoc>(COLLECTION_NAME)
    .updateOne({ userId }, { $set: { folderId, updatedAt: new Date() } });

  return folderId!;
}

async function ensureChildFolder(
  accessToken: string,
  folderName: string,
  parentId: string
): Promise<string> {
  const safeName = sanitizeDriveSegment(folderName);
  const q = encodeURIComponent(
    `name = '${escapeDriveQueryValue(safeName)}' and '${escapeDriveQueryValue(
      parentId
    )}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const listRes = await fetch(`${GOOGLE_DRIVE_FILES_URL}?q=${q}&fields=files(id,name)&pageSize=1`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (listRes.ok) {
    const listData = await listRes.json();
    const existingId = listData.files?.[0]?.id;
    if (existingId) {
      return existingId;
    }
  }

  const createRes = await fetch(`${GOOGLE_DRIVE_FILES_URL}?fields=id`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: safeName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  const created = await createRes.json();
  if (!createRes.ok || !created.id) {
    throw new Error(
      created.error?.message || `Failed to create "${safeName}" folder in Google Drive.`
    );
  }
  return created.id;
}

export async function uploadFileToDrive(
  userId: string,
  file: File,
  options?: {
    fileName?: string;
    category?: string;
    subCategory?: string;
  }
): Promise<UploadedDriveFile> {
  const { accessToken, folderId: existingFolderId } = await getValidAccessToken(userId);
  const wallaryFolderId = await ensureWallaryFolder(userId, accessToken, existingFolderId);

  const pathSegments = ['Wallary'];
  let targetParentId = wallaryFolderId;

  const category = options?.category ? sanitizeDriveSegment(options.category) : '';
  const subCategory = options?.subCategory ? sanitizeDriveSegment(options.subCategory) : '';

  if (category) {
    targetParentId = await ensureChildFolder(accessToken, category, targetParentId);
    pathSegments.push(category);
  }
  if (subCategory) {
    targetParentId = await ensureChildFolder(accessToken, subCategory, targetParentId);
    pathSegments.push(subCategory);
  }

  const targetFileName = resolveTargetFileName(options?.fileName || '', file.name);
  pathSegments.push(targetFileName);

  const boundary = `wallary_${crypto.randomBytes(12).toString('hex')}`;
  const metadata = JSON.stringify({
    name: targetFileName,
    parents: [targetParentId],
  });

  const mimeType = file.type || 'application/octet-stream';
  const fileBuffer = Buffer.from(await file.arrayBuffer());

  const preamble = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const epilogue = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([preamble, fileBuffer, epilogue]);

  const res = await fetch(
    `${GOOGLE_DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,size,mimeType,modifiedTime,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  const data = await res.json();
  if (!res.ok || !data.id) {
    throw new Error(data.error?.message || 'Failed to upload file to Google Drive.');
  }

  const finalName = data.name || targetFileName;
  return {
    id: data.id,
    name: finalName,
    size: Number(data.size || file.size || 0),
    mimeType: data.mimeType || mimeType,
    modifiedTime: data.modifiedTime || new Date().toISOString(),
    webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
    drivePath: pathSegments.join('/'),
  };
}

export async function deleteFileFromDrive(userId: string, driveFileId: string): Promise<void> {
  const { accessToken } = await getValidAccessToken(userId);
  const res = await fetch(`${GOOGLE_DRIVE_FILES_URL}/${encodeURIComponent(driveFileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 404) {
    return;
  }

  if (!res.ok) {
    let message = 'Failed to delete file from Google Drive.';
    try {
      const data = await res.json();
      if (data?.error?.message) {
        message = data.error.message;
      }
    } catch {
      // ignore non-json body
    }
    throw new Error(message);
  }
}
