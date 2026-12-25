import { randomBytes, randomUUID as uuid } from "node:crypto";

export const getRandomBytes = (n: number) => new Uint8Array(randomBytes(n));
export const randomUUID = () => uuid();
