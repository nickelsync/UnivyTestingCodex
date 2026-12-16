import sharp from 'sharp';
import { avatarMaxBytes } from '@univy/shared';

export async function cleanAvatar(input: Buffer): Promise<Buffer | null> {
  if (!input.length || input.length > avatarMaxBytes) return null;
  try {
    const image = sharp(input, { limitInputPixels: 40_000_000, failOn: 'warning' });
    const { format } = await image.metadata();
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') return null;
    // Apply orientation before re-encoding. Sharp drops input metadata by default.
    return await image.autoOrient()
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .webp().toBuffer();
  } catch {
    return null;
  }
}
