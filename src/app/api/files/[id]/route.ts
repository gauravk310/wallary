import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { deleteFileFromDrive } from '@/lib/googleDrive';
import { deleteUserFileRecord, findUserFileById } from '@/lib/files';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json({ error: 'File ID is required.' }, { status: 400 });
  }

  try {
    const record = await findUserFileById(user.id, id);
    if (!record) {
      return NextResponse.json({ error: 'File not found.' }, { status: 404 });
    }

    await deleteFileFromDrive(user.id, record.driveFileId);
    await deleteUserFileRecord(user.id, id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete file.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
