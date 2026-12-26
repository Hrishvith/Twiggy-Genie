/** Password hashing with bcrypt. */
import bcrypt from "bcryptjs";

const COST = 12;
/** bcrypt silently ignores everything past 72 bytes, so signup refuses longer passwords. */
export const MAX_PASSWORD_BYTES = 72;

export const hashPassword = (password: string) => bcrypt.hash(password, COST);

let dummyHash: Promise<string> | undefined;

/**
 * With no stored hash (unknown email, eval user) we still do the slow comparison, so response
 * time does not reveal which emails have an account.
 */
export async function verifyPassword(password: string, hash: string | null): Promise<boolean> {
  dummyHash ??= hashPassword("no user has this password");
  const matches = await bcrypt.compare(password, hash ?? (await dummyHash));
  return hash !== null && matches;
}
