import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import {
  getUserDriveStatus,
  sanitizeDriveSegment,
  uploadFileToDrive,
} from '@/lib/googleDrive';
import { normalizeDocKey, saveUserFile } from '@/lib/files';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const fileNameRaw = formData.get('fileName');
    const categoryRaw = formData.get('category');
    const subCategoryRaw = formData.get('subCategory');

    const fileName = typeof fileNameRaw === 'string' ? sanitizeDriveSegment(fileNameRaw) : '';
    const category = typeof categoryRaw === 'string' ? sanitizeDriveSegment(categoryRaw) : '';
    const subCategory =
      typeof subCategoryRaw === 'string' ? sanitizeDriveSegment(subCategoryRaw) : '';

    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please select a file to upload.' }, { status: 400 });
    }
    if (!fileName) {
      return NextResponse.json({ error: 'File name is required.' }, { status: 400 });
    }
    if (!category) {
      return NextResponse.json({ error: 'Category is required.' }, { status: 400 });
    }
    if (!subCategory) {
      return NextResponse.json({ error: 'Sub-category is required.' }, { status: 400 });
    }

    const driveStatus = await getUserDriveStatus(user.id);
    if (!driveStatus.connected) {
      return NextResponse.json(
        { error: 'Google Drive is not connected. Please connect your Drive first.' },
        { status: 400 }
      );
    }

    const uploaded = await uploadFileToDrive(user.id, file, {
      fileName,
      category,
      subCategory,
    });

    const saved = await saveUserFile({
      userId: user.id,
      driveFileId: uploaded.id,
      fileName: uploaded.name,
      docName: fileName,
      normalizedName: normalizeDocKey(fileName),
      category,
      subCategory,
      drivePath: uploaded.drivePath,
      driveUrl: uploaded.webViewLink,
      mimeType: uploaded.mimeType,
      size: uploaded.size,
      owner: driveStatus.email || user.email,
      uploadedAt: new Date(uploaded.modifiedTime),
    });

    return NextResponse.json({ file: saved });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Upload failed.';
    const status = message.includes('not connected') ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
