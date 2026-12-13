import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { ObjectId } from 'mongodb';
import { getDb } from './mongodb';

export interface UserDoc {
  _id?: ObjectId;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

export const AUTH_COOKIE_NAME = 'wallary_token';

const JWT_SECRET = process.env.JWT_SECRET || 'wallary-dev-secret-change-in-prod';

function hashPassword(password: string, salt?: string): string {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return `${usedSalt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export async function authenticateUser(
  email: string,
  password: string
): Promise<SessionUser | null> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) return null;

  const db = await getDb();
  const user = await db.collection<UserDoc>('users').findOne({ email: normalizedEmail });
  if (!user || !user._id || !verifyPassword(password, user.passwordHash)) {
    return null;
  }

  return {
    id: user._id.toHexString(),
    email: user.email,
    name: user.name,
  };
}

export async function registerUser(
  email: string,
  password: string,
  name?: string
): Promise<{ user?: SessionUser; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    return { error: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { error: 'Password must be at least 6 characters.' };
  }

  const db = await getDb();
  const users = db.collection<UserDoc>('users');

  const existing = await users.findOne({ email: normalizedEmail });
  if (existing) {
    return { error: 'An account with this email already exists.' };
  }

  const doc: UserDoc = {
    email: normalizedEmail,
    name: name?.trim() || normalizedEmail.split('@')[0],
    passwordHash: hashPassword(password),
    createdAt: new Date(),
  };

  try {
    const result = await users.insertOne(doc);
    return {
      user: {
        id: result.insertedId.toHexString(),
        email: doc.email,
        name: doc.name,
      },
    };
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      return { error: 'An account with this email already exists.' };
    }
    throw err;
  }
}

export function signSessionToken(user: SessionUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '7d' });
}

export function verifySessionToken(token: string): SessionUser | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as SessionUser;
    if (!decoded?.id || !decoded?.email) return null;
    return { id: decoded.id, email: decoded.email, name: decoded.name };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}
