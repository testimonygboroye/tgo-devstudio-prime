import type { Schema } from "mongoose";
import CMSContentVersion from "@/models/CMSContentVersion";
import User from "@/models/User";

type VersionOptions = { entityType: string; singleton?: boolean; retentionDays?: number; fields?: string[] };
type PlainRecord = Record<string, unknown>;

function plain(value: unknown): PlainRecord {
  if (value && typeof value === "object" && "toObject" in value && typeof (value as { toObject?: unknown }).toObject === "function") {
    return (value as { toObject: (options?: unknown) => PlainRecord }).toObject({ depopulate: true, flattenMaps: true, versionKey: false });
  }
  if (value && typeof value === "object") return JSON.parse(JSON.stringify(value)) as PlainRecord;
  return {};
}

function actorId(value: PlainRecord | null | undefined): unknown {
  if (!value) return null;
  return value.lastUpdatedBy || value.updatedBy || value.createdBy || null;
}

async function recordVersion(options: VersionOptions, snapshot: PlainRecord, changeType: "save" | "restore", note: string, deleted = false) {
  const key = options.singleton
    ? String(snapshot.key || "global")
    : String(snapshot._id || "");
  if (!key) return;
  const projected: PlainRecord = options.fields ? Object.fromEntries(["_id","key","createdBy","lastUpdatedBy","updatedBy","createdAt","updatedAt",...options.fields].filter((field) => snapshot[field] !== undefined).map((field) => [field, snapshot[field]])) : snapshot;\n  const actor = actorId(projected);
  let actorName = "System";
  if (actor) {
    const user = await User.findById(actor as string).select("name email").lean();
    actorName = user?.name?.trim() || user?.email?.trim() || "Authenticated administrator";
  }
  const retentionDays = options.retentionDays ?? Number(process.env.CMS_VERSION_RETENTION_DAYS || 0);
  const expiresAt = retentionDays > 0 ? new Date(Date.now() + retentionDays * 86400000) : null;
  await CMSContentVersion.create({
    entityType: options.entityType,
    entityKey: key,
    snapshot,
    changeType,
    note: note.slice(0, 300),
    actor: actor || null,
    actorName,
    deleted,
    expiresAt,
  });
}

export function cmsVersionPlugin(schema: Schema, options: VersionOptions) {
  schema.pre("save", async function () {
    const doc = this as unknown as { _id: unknown; isNew: boolean; constructor: { findById: (id: unknown) => { lean: () => Promise<unknown> } } };
    if (doc.isNew) return;
    const previous = await doc.constructor.findById(doc._id).lean();
    (this as unknown as { $locals: PlainRecord }).$locals.cmsPrevious = previous ? plain(previous) : null;
  });

  schema.post("save", async function (doc: unknown) {
    const current = plain(doc);
    const locals = (doc as { $locals?: PlainRecord }).$locals;
    const previous = locals?.cmsPrevious;
    if (previous) {
      await recordVersion(options, previous as PlainRecord, "save", "Automatic snapshot before content update.");
    } else {
      await recordVersion(options, current, "save", "Initial content snapshot.");
    }
    if (locals) delete locals.cmsPrevious;
  });

  schema.pre("findOneAndUpdate", async function () {
    const query = this as unknown as { model: { findOne: (filter: unknown) => { lean: () => Promise<unknown> } }; getQuery: () => unknown; getUpdate: () => unknown; cmsPrevious?: PlainRecord | null };
    const previous = await query.model.findOne(query.getQuery()).lean();
    query.cmsPrevious = previous ? plain(previous) : null;
    const update = query.getUpdate() as { $set?: PlainRecord } | PlainRecord | null;
    const changes = update && "$set" in update && update.$set ? update.$set : update;
    if (changes && typeof changes === "object") {
      const actor = (changes as PlainRecord).lastUpdatedBy || (changes as PlainRecord).updatedBy;
      if (actor && query.cmsPrevious) query.cmsPrevious.lastUpdatedBy = actor;
    }
  });

  schema.post("findOneAndUpdate", async function (doc: unknown) {
    const query = this as unknown as { cmsPrevious?: PlainRecord | null };
    if (query.cmsPrevious) await recordVersion(options, query.cmsPrevious, "save", "Automatic snapshot before content update.");
    else if (doc) await recordVersion(options, plain(doc), "save", "Initial content snapshot.");
  });

  schema.pre(["updateOne", "updateMany"], async function () {
    const query = this as unknown as { model: { find: (filter: unknown) => { lean: () => Promise<unknown[]> } }; getQuery: () => unknown; getUpdate: () => unknown; cmsPreviousMany?: PlainRecord[] };
    const previous = await query.model.find(query.getQuery()).lean();
    query.cmsPreviousMany = (previous || []).slice(0, 500).map((item) => plain(item));
    const update = query.getUpdate() as { $set?: PlainRecord } | PlainRecord | null;
    const changes = update && "$set" in update && update.$set ? update.$set : update;
    if (changes && typeof changes === "object") {
      const actor = (changes as PlainRecord).lastUpdatedBy || (changes as PlainRecord).updatedBy;
      if (actor) for (const item of query.cmsPreviousMany) item.lastUpdatedBy = actor;
    }
  });
  schema.post(["updateOne", "updateMany"], async function () {
    const query = this as unknown as { cmsPreviousMany?: PlainRecord[] };
    for (const previous of query.cmsPreviousMany || []) {
      await recordVersion(options, previous, "save", "Automatic snapshot before bulk content update.");
    }
  });

  schema.pre("findOneAndDelete", async function () {
    const query = this as unknown as { model: { findOne: (filter: unknown) => { lean: () => Promise<unknown> } }; getQuery: () => unknown; cmsDeleted?: PlainRecord | null };
    const previous = await query.model.findOne(query.getQuery()).lean();
    query.cmsDeleted = previous ? plain(previous) : null;
  });
  schema.post("findOneAndDelete", async function () {
    const query = this as unknown as { cmsDeleted?: PlainRecord | null };
    if (query.cmsDeleted) await recordVersion(options, query.cmsDeleted, "save", "Automatic recovery snapshot before deletion.", true);
  });

  schema.pre(["deleteOne", "deleteMany"], async function () {
    const query = this as unknown as { model: { find: (filter: unknown) => { lean: () => Promise<unknown[]> } }; getQuery: () => unknown; cmsDeletedMany?: PlainRecord[] };
    const previous = await query.model.find(query.getQuery()).lean();
    query.cmsDeletedMany = (previous || []).slice(0, 500).map((item) => plain(item));
  });
  schema.post(["deleteOne", "deleteMany"], async function () {
    const query = this as unknown as { cmsDeletedMany?: PlainRecord[] };
    for (const previous of query.cmsDeletedMany || []) {
      await recordVersion(options, previous, "save", "Automatic recovery snapshot before bulk deletion.", true);
    }
  });

  schema.pre("deleteOne", { document: true, query: false }, async function () {
    const doc = this as unknown as { toObject: (options?: unknown) => PlainRecord; $locals: PlainRecord };
    doc.$locals.cmsDeleted = plain(doc);
  });
  schema.post("deleteOne", { document: true, query: false }, async function () {
    const doc = this as unknown as { $locals: PlainRecord };
    if (doc.$locals?.cmsDeleted) await recordVersion(options, doc.$locals.cmsDeleted, "save", "Automatic recovery snapshot before deletion.", true);
  });
}
