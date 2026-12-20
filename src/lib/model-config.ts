/** Shared by the build-time embed script and the browser, so both match. */
export const MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
/** 8-bit model weights: ~23 MB download instead of ~90 MB. */
export const MODEL_DTYPE = 'q8' as const;
/** Every sentence becomes this many numbers. */
export const DIM = 384;
