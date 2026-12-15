import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  exchangeCodeForTokens,
  fetchGoogleUserInfo,
  getGoogleRedirectUri,
  saveUserDriveConnection,
} from '@/lib/googleDrive';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'wallary_gdrive_state';

function redirectWithError(origin: string, code: string) {
  const res = NextResponse.redirect(
    new URL(`/?nav=google-drive&drive_error=${encodeURIComponent(code)}`, origin)
  );
  res.cookies.delete(OAUTH_STATE_COOKIE);
  return res;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL('/login', url.origin));
  }

  const oauthError = url.searchParams.get('error');
  if (oauthError) {
    return redirectWithError(url.origin, oauthError);
  }

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieStore = await cookies();
  const expected = cookieStore.get(OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !expected || expected !== `${user.id}:${state}`) {
    return redirectWithError(url.origin, 'invalid_state');
  }

  try {
    const redirectUri = getGoogleRedirectUri(url.origin);
    const tokens = await exchangeCodeForTokens(code, redirectUri);
    const profile = await fetchGoogleUserInfo(tokens.access_token);

    await saveUserDriveConnection({
      userId: user.id,
      driveEmail: profile.email,
      driveName: profile.name,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresIn: tokens.expires_in,
    });

    const res = NextResponse.redirect(
      new URL('/?nav=google-drive&drive=connected', url.origin)
    );
    res.cookies.delete(OAUTH_STATE_COOKIE);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'callback_failed';
    return redirectWithError(url.origin, message);
  }
}
