import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { createDefaultState } from "../models.js";

function deriveKey(material, salt) {
  return crypto.pbkdf2Sync(material, salt, 100000, 32, "sha256");
}

function encrypt(plaintext, key) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from("CAA1"), iv, authTag, encrypted]).toString("base64");
}

function decrypt(payload, key) {
  const raw = Buffer.from(payload, "base64");
  if (raw.slice(0, 4).toString("utf8") !== "CAA1") {
    throw new Error("Unknown data header");
  }
  const iv = raw.slice(4, 16);
  const authTag = raw.slice(16, 32);
  const ciphertext = raw.slice(32);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export class LocalEncryptedStore {
  constructor(baseDir) {
    this.baseDir = baseDir;
    this.dataFile = path.join(baseDir, "state.enc");
    this.saltFile = path.join(baseDir, "salt");
    fs.mkdirSync(baseDir, { recursive: true });
  }

  getOrCreateSalt() {
    if (fs.existsSync(this.saltFile)) {
      return fs.readFileSync(this.saltFile);
    }
    const salt = crypto.randomBytes(32);
    fs.writeFileSync(this.saltFile, salt);
    return salt;
  }

  createKey() {
    const salt = this.getOrCreateSalt();
    const identity = `${os.userInfo().username}:${os.hostname()}:career-agent`;
    return deriveKey(identity, salt);
  }

  load() {
    if (!fs.existsSync(this.dataFile)) {
      return createDefaultState();
    }
    const key = this.createKey();
    const enc = fs.readFileSync(this.dataFile, "utf8");
    const data = JSON.parse(decrypt(enc, key));
    return { ...createDefaultState(), ...data };
  }

  save(state) {
    const key = this.createKey();
    const serialized = JSON.stringify(state, null, 2);
    const enc = encrypt(serialized, key);
    fs.writeFileSync(this.dataFile, enc, "utf8");
  }
}
