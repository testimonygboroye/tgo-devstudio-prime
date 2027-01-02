import { Types, type Schema } from "mongoose";
import CMSContentVersion from "@/models/CMSContentVersion";
import User from "@/models/User";

type VersionOptions = { entityType: string; singleton?: boolean; retentionDays?: number; fields?: string[]; trackTranslations?: boolean; entityKeyField?: string };
type PlainRecord = Record<string, unknown>;

function plain(value: unknown): PlainRecord {
  if (value && typeof value === "object" && "toObject" in value && typeof (value as { toObject?: unknown }).toObject === "function") {
    return (value as { toObject: (options?: unknown) => PlainRecord }).toObject({ depopulate: true, flattenMaps: true, versionKey: false });
  }
  if (value && typeof value === "object") return JSON.parse(JSON.stringify(value)) as PlainRecord;
  return {};
}

function snapshotOf(value: unknown, fields?: string[]): PlainRecord {
  const source = plain(value);
  if (!fields) return source;
  const projected: PlainRecord = {};
  for (const field of ["_id","key","createdBy","lastUpdatedBy","updatedBy","createdAt","updatedAt","__v",...fields]) {
    if (source[field] !== undefined) projected[field] = source[field];
  }
  return projected;
}

function actorId(value: PlainRecord | null | undefined): unknown {
  if (!value) return null;
  return value.lastUpdatedBy || value.updatedBy || value.uploadedBy || value.createdBy || null;
}

async function recordVersion(options: VersionOptions, snapshot: PlainRecord, changeType: "save" | "restore", note: string, deleted = false) {
  const key = String(snapshot.__versionEntityKey || (options.singleton ? snapshot.key || "global" : options.entityKeyField ? snapshot[options.entityKeyField] || "" : snapshot._id || ""));
  if (!key) return;
  const projected: PlainRecord = options.fields ? Object.fromEntries(["_id","key","createdBy","lastUpdatedBy","updatedBy","createdAt","updatedAt",...options.fields].filter((field) => snapshot[field] !== undefined).map((field) => [field, snapshot[field]])) : snapshot;
  const actorCandidate = actorId(projected);
  const actor = actorCandidate && Types.ObjectId.isValid(String(actorCandidate)) ? new Types.ObjectId(String(actorCandidate)) : null;
  let actorName = typeof snapshot.actorName === "string" ? snapshot.actorName : "System";
  if (actor) {
    const user = await User.findById(actor).select("name email").lean();
    actorName = user?.name?.trim() || user?.email?.trim() || "Authenticated administrator";
  }
  const retentionDays = options.retentionDays ?? Number(process.env.CMS_VERSION_RETENTION_DAYS || 0);
  const expiresAt = retentionDays > 0 ? new Date(Date.now() + retentionDays * 86400000) : null;
  await CMSContentVersion.create({
    entityType: options.entityType,
    entityKey: key,
    snapshot: projected,
    changeType,
    note: note.slice(0, 300),
    actor: actor || null,
    actorName,
    deleted,
    expiresAt,
  });
}

async function recordDocumentVersions(options: VersionOptions, snapshot: PlainRecord, changeType: "save" | "restore", note: string, deleted = false, current?: PlainRecord) {
  if (current && options.fields) {
    const before = snapshotOf(snapshot, options.fields);
    const after = snapshotOf(current, options.fields);
    if (JSON.stringify(before) === JSON.stringify(after)) return;
  }
  await recordVersion(options, snapshot, changeType, note, deleted);
  if (!options.trackTranslations || !snapshot._id) return;
  const previousMap = snapshot.translations && typeof snapshot.translations === "object" ? snapshot.translations as Record<string, unknown> : {};
  const currentMap = current?.translations && typeof current.translations === "object" ? current.translations as Record<string, unknown> : {};
  for (const [language, translation] of Object.entries(previousMap)) {
    if (!/^[A-Za-z0-9-]{2,16}$/.test(language)) continue;
    if (current && currentMap[language] !== undefined && JSON.stringify(currentMap[language]) === JSON.stringify(translation)) continue;
    await recordVersion(
      { entityType: options.entityType + "Translation", singleton: false },
      { _id: snapshot._id, __versionEntityKey: String(snapshot._id) + ":" + language, language, translation, createdBy: snapshot.createdBy, lastUpdatedBy: snapshot.lastUpdatedBy, updatedBy: snapshot.updatedBy },
      changeType,
      note + " (language: " + language + ")",
      deleted,
    );
  }
  if (current) {
    for (const [language, translation] of Object.entries(currentMap)) {
      if (previousMap[language] !== undefined || !/^[A-Za-z0-9-]{2,16}$/.test(language)) continue;
      await recordVersion(
        { entityType: options.entityType + "Translation", singleton: false },
        { _id: current._id || snapshot._id, __versionEntityKey: String(snapshot._id) + ":" + language, language, translation, createdBy: current.createdBy, lastUpdatedBy: current.lastUpdatedBy, updatedBy: current.updatedBy },
        "save",
        "Initial language-specific content snapshot (" + language + ").",
      );
    }
  }
}

export function cmsVersionPlugin(schema: Schema, options: VersionOptions) {
  schema.pre("save", async function () {
    const doc = this as unknown as { _id: unknown; isNew: boolean; constructor: { findById: (id: unknown) => Promise<unknown> } };
    if (doc.isNew) return;
    const previous = await doc.constructor.findById(doc._id);
    (this as unknown as { $locals: PlainRecord }).$locals.cmsPrevious = previous ? plain(previous) : null;
  });

  schema.post("save", async function (doc: unknown) {
    const current = plain(doc);
    const locals = (doc as { $locals?: PlainRecord }).$locals;
    const previous = locals?.cmsPrevious as PlainRecord | null | undefined;
    if (previous) {
      const editor = actorId(current);
      if (editor) previous.lastUpdatedBy = editor;
      await recordDocumentVersions(options, previous as PlainRecord, "save", "Automatic snapshot before content update.", false, current);
    } else {
      await recordDocumentVersions(options, current, "save", "Initial content snapshot.");
    }
    if (locals) delete locals.cmsPrevious;
  });

  schema.pre("findOneAndUpdate", async function () {
    const query = this as unknown as { model: { findOne: (filter: unknown) => Promise<unknown> }; getQuery: () => unknown; getUpdate: () => unknown; cmsPrevious?: PlainRecord | null };
    const previous = await query.model.findOne(query.getQuery());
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
    if (query.cmsPrevious) {
      if (doc) await recordDocumentVersions(options, query.cmsPrevious, "save", "Automatic snapshot before content update.", false, plain(doc));
      else await recordDocumentVersions(options, query.cmsPrevious, "save", "Automatic snapshot before content update.");
    } else if (doc) await recordDocumentVersions(options, plain(doc), "save", "Initial content snapshot.");
  });

  schema.pre(["updateOne", "updateMany"], async function () {
    const query = this as unknown as { model: { find: (filter: unknown) => Promise<unknown[]> }; getQuery: () => unknown; getUpdate: () => unknown; cmsPreviousMany?: PlainRecord[] };
    const previous = await query.model.find(query.getQuery());
    query.cmsPreviousMany = (previous || []).slice(0, 500).map((item) => plain(item));
    const update = query.getUpdate() as { $set?: PlainRecord } | PlainRecord | null;
    const changes = update && "$set" in update && update.$set ? update.$set : update;
    if (changes && typeof changes === "object") {
      const actor = (changes as PlainRecord).lastUpdatedBy || (changes as PlainRecord).updatedBy;
      if (actor) for (const item of query.cmsPreviousMany) item.lastUpdatedBy = actor;
    }
  });
  schema.post(["updateOne", "updateMany"], async function () {
    const query = this as unknown as { cmsPreviousMany?: PlainRecord[]; model: { find: (filter: unknown) => Promise<unknown[]> }; getQuery: () => unknown };
    const currentRows = await query.model.find(query.getQuery());
    const currentById = new Map(currentRows.map((row) => { const value = plain(row); return [String(value._id), value] as const; }));
    for (const previous of query.cmsPreviousMany || []) {
      await recordDocumentVersions(options, previous, "save", "Automatic snapshot before bulk content update.", false, currentById.get(String(previous._id)));
    }
  });

  schema.pre("findOneAndDelete", async function () {
    const query = this as unknown as { model: { findOne: (filter: unknown) => { lean: () => Promise<unknown> } }; getQuery: () => unknown; cmsDeleted?: PlainRecord | null };
    const previous = await query.model.findOne(query.getQuery()).lean();
    query.cmsDeleted = previous ? plain(previous) : null;
  });
  schema.post("findOneAndDelete", async function () {
    const query = this as unknown as { cmsDeleted?: PlainRecord | null };
    if (query.cmsDeleted) await recordDocumentVersions(options, query.cmsDeleted, "save", "Automatic recovery snapshot before deletion.", true);
  });

  schema.pre(["deleteOne", "deleteMany"], async function () {
    const query = this as unknown as { model: { find: (filter: unknown) => { lean: () => Promise<unknown[]> } }; getQuery: () => unknown; cmsDeletedMany?: PlainRecord[] };
    const previous = await query.model.find(query.getQuery()).lean();
    query.cmsDeletedMany = (previous || []).slice(0, 500).map((item) => plain(item));
  });
  schema.post(["deleteOne", "deleteMany"], async function () {
    const query = this as unknown as { cmsDeletedMany?: PlainRecord[] };
    for (const previous of query.cmsDeletedMany || []) {
      await recordDocumentVersions(options, previous, "save", "Automatic recovery snapshot before bulk deletion.", true);
    }
  });

  schema.pre("deleteOne", { document: true, query: false }, async function () {
    const doc = this as unknown as { toObject: (options?: unknown) => PlainRecord; $locals: PlainRecord };
    doc.$locals.cmsDeleted = plain(doc);
  });
  schema.post("deleteOne", { document: true, query: false }, async function () {
    const doc = this as unknown as { $locals: PlainRecord };
    const deleted = doc.$locals?.cmsDeleted;
    if (deleted) await recordDocumentVersions(options, deleted as PlainRecord, "save", "Automatic recovery snapshot before deletion.", true);
  });
}
