
import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password must not exceed 72 bytes.");
  }

  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hashedPassword: string,
): Promise<boolean> {
  if (
    typeof password !== "string" ||
    typeof hashedPassword !== "string" ||
    !hashedPassword.startsWith("$2")
  ) {
    return false;
  }

  try {
    return await bcrypt.compare(password, hashedPassword);
  } catch {
    return false;
  }
}
