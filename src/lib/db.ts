import mongoose from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  lastHealthCheckAt?: number;
}

declare global {
  // eslint-disable-next-line no-var
  var mongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = global.mongooseCache ?? { conn: null, promise: null };

if (!global.mongooseCache) {
  global.mongooseCache = cached;
}

let identityIndexMigration: Promise<void> | null = null;

async function ensureIdentityIndexes(): Promise<void> {
  if (!identityIndexMigration) {
    identityIndexMigration = (async () => {
      const database = mongoose.connection.db;
      if (!database) throw new Error("MongoDB is connected without an accessible database handle.");
      const users = database.collection("users");
      // Backfill legacy staff documents before applying audience-scoped indexes.
      await users.updateMany({ accountType: { $exists: false } }, { $set: { accountType: "staff" } });
      // Create scoped indexes before removing legacy global unique indexes.
      await users.createIndex({ email: 1, accountType: 1 }, { unique: true, name: "email_account_type_unique" });
      await users.createIndex(
        { googleSub: 1, accountType: 1 },
        { unique: true, partialFilterExpression: { googleSub: { $type: "string" } }, name: "google_sub_account_type_unique" },
      );
      const indexes = await users.listIndexes().toArray();
      for (const index of indexes) {
        const keys = index.key as Record<string, number> | undefined;
        if (!index.unique || !keys || Object.keys(keys).length !== 1) continue;
        if (keys.email === 1 || keys.googleSub === 1) await users.dropIndex(String(index.name));
      }
      const payments = database.collection("paymenttransactions");
      const paymentIndexes = await payments.listIndexes().toArray();
      for (const index of paymentIndexes) if (index.name === "bank_transfer_reference_unique") await payments.dropIndex(String(index.name));
      await payments.createIndex({ bankTransferBankName: 1, bankTransferReference: 1 }, { unique: true, partialFilterExpression: { provider: "bank_transfer", bankTransferReference: { $type: "string" } }, name: "bank_transfer_bank_reference_unique" });
      const refunds = database.collection("financerefunds");
      await refunds.createIndex({ providerReference: 1 }, { unique: true, partialFilterExpression: { providerReference: { $type: "string" } }, name: "refund_provider_reference_unique" });
      const receipts = database.collection("financereceipts");
      await receipts.createIndex({ paymentTransactionId: 1 }, { unique: true, name: "paymentTransactionId_1" });
      await receipts.createIndex({ clientId: 1, issuedAt: -1 }, { name: "receipt_client_date" });
      const invoices = database.collection("financeinvoices");
      await invoices.createIndex({ orderId: 1 }, { unique: true, name: "orderId_1" });
      await invoices.createIndex({ reference: 1 }, { unique: true, name: "reference_1" });
      const ledger = database.collection("financialledgerentries");
      await ledger.createIndex({ sourceReference: 1, accountCode: 1 }, { unique: true, name: "source_account_unique" });
      const ledgerIndexes = await ledger.listIndexes().toArray();
      for (const index of ledgerIndexes) {
        const keys = index.key as Record<string, number> | undefined;
        if (index.unique && keys?.paymentTransactionId === 1 && keys?.accountCode === 1) await ledger.dropIndex(String(index.name));
      }
    })().catch((error: unknown) => {
      identityIndexMigration = null;
      throw error;
    });
  }
  await identityIndexMigration;
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  if (!MONGODB_URI) {
    throw new Error(
      "Missing MONGODB_URI environment variable. Configure it in the hosting provider's environment settings."
    );
  }

  const readyState = mongoose.connection.readyState;

  if (readyState === 1) {
    const now = Date.now();
    if (now - Number(cached.lastHealthCheckAt || 0) > 15_000) {
      try {
        const database = mongoose.connection.db;
        if (!database) throw new Error("MongoDB connection has no database handle.");
        await database.admin().ping({ maxTimeMS: 5_000 });
        cached.lastHealthCheckAt = now;
      } catch {
        cached.conn = null;
        cached.promise = null;
        cached.lastHealthCheckAt = 0;
        await mongoose.disconnect().catch(() => undefined);
      }
    }
    if (mongoose.connection.readyState === 1) {
      cached.conn = mongoose;
      await ensureIdentityIndexes();
      return mongoose;
    }
  }

  // Reuse an in-flight connection attempt, but never retain a rejected or
  // disconnected promise forever. A later request must be able to recover
  // after a transient Atlas/network interruption.
  if (readyState === 2 && cached.promise) {
    return cached.promise;
  }

  cached.conn = null;
  cached.promise = null;

  cached.promise = mongoose.connect(MONGODB_URI, {
    bufferCommands: false,
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    socketTimeoutMS: 45000,
    maxPoolSize: 5,
    minPoolSize: 0,
    maxIdleTimeMS: 60000,
  }).then(async () => {
    cached.conn = mongoose;
    cached.lastHealthCheckAt = Date.now();
    await ensureIdentityIndexes();
    return mongoose;
  }).catch((error: unknown) => {
    cached.conn = null;
    cached.promise = null;
    cached.lastHealthCheckAt = 0;
    throw error;
  });

  return cached.promise;
}
