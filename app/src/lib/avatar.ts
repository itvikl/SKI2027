/** An avatar is accepted only as a base64 JPEG data URL, so it is safe to use in a CSS background. */
export const isPhoto = (p: unknown): p is string => typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p)
