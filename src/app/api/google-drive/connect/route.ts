import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  buildGoogleAuthUrl,
  getGoogleRedirectUri,
  isGoogleDriveConfigured,
} from '@/lib/googleDrive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'wallary_gdrive_state';

export async function GET(request: Request) {
  const user = await getSessionUser();
  const url = new URL(request.url);

  if (!user) {
    return NextResponse.redirect(new URL('/login', url.origin));
  }

  if (!isGoogleDriveConfigured()) {
    return NextResponse.redirect(
      new URL('/?nav=google-drive&drive_error=not_configured', url.origin)
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = getGoogleRedirectUri(url.origin);
  const authUrl = buildGoogleAuthUrl(state, redirectUri);

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(OAUTH_STATE_COOKIE, `${user.id}:${state}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 10,
  });
  return response;
}
