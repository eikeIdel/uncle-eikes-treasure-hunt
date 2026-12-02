import { customAlphabet } from "nanoid";

// Ohne leicht verwechselbare Zeichen (0/O, 1/l/I), falls jemand einen Code abtippen muss.
const alphabet = "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
export const newToken = customAlphabet(alphabet, 16);
export const newPublicId = customAlphabet(alphabet, 10);
export const newFileId = customAlphabet(alphabet, 21);
export const newSessionId = customAlphabet(alphabet, 32);
