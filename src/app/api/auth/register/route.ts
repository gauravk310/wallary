import { NextResponse } from 'next/server';
import { AUTH_COOKIE_NAME, registerUser, signSessionToken } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: string; password?: string; name?: string };
    const result = await registerUser(body.email ?? '', body.password ?? '', body.name);

    if (result.error || !result.user) {
      return NextResponse.json({ error: result.error ?? 'Registration failed.' }, { status: 400 });
    }

    const token = signSessionToken(result.user);
    const response = NextResponse.json({ user: result.user }, { status: 201 });
    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Unable to create account right now.' }, { status: 500 });
  }
}
