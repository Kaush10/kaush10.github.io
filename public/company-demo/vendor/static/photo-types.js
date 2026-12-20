export const APPLE_PHOTO_EXT = /\.(heic|heif)$/i;
export const APPLE_PHOTO_ACCEPT = 'image/heic,image/heif,.heic,.heif';
export const isApplePhoto = file => APPLE_PHOTO_EXT.test(file.name || '') || /^image\/hei[cf](?:-sequence)?$/i.test(file.type || '');
export const isPhotoFile = file => /^image\//i.test(file.type || '') || /\.(png|jpe?g|gif|webp|avif|heic|heif)$/i.test(file.name || '');
