import {
  Schema,
  model,
  models,
  Document,
  Model,
} from "mongoose";

export type ContactStatus =
  | "new"
  | "read"
  | "replied"
  | "archived";

export type ContactSubject =
  | "general"
  | "project"
  | "careers"
  | "other";

export interface IContactSubmission
  extends Document {
  name: string;
  email: string;
  subject: ContactSubject;
  message: string;
  visitorId?: string;
  status: ContactStatus;
  createdAt: Date;
  updatedAt: Date;
  aiDraft?: string;
  aiDraftStatus?: "pending" | "generating" | "ready" | "disabled" | "failed";
  aiDraftProvider?: string;
  aiDraftModel?: string;
  aiDraftInputTokens?: number;
  aiDraftOutputTokens?: number;
  aiDraftGeneratedAt?: Date;
  aiDraftError?: string;
}

const ContactSubmissionSchema =
  new Schema<IContactSubmission>(
    {
      name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 150,
      },

      email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
      },

      subject: {
        type: String,
        enum: [
          "general",
          "project",
          "careers",
          "other",
        ],
        default: "general",
      },

      message: {
        type: String,
        required: true,
        trim: true,
        maxlength: 3000,
      },

      visitorId: {
        type: String,
        index: true,
      },

      status: {
        type: String,
        enum: [
          "new",
          "read",
          "replied",
          "archived",
        ],
        default: "new",
      },
      aiDraft: { type: String, maxlength: 8000 },
      aiDraftStatus: { type: String, enum: ["pending", "generating", "ready", "disabled", "failed"], default: "pending" },
      aiDraftProvider: { type: String },
      aiDraftModel: { type: String },
      aiDraftInputTokens: { type: Number, default: 0 },
      aiDraftOutputTokens: { type: Number, default: 0 },
      aiDraftGeneratedAt: { type: Date },
      aiDraftError: { type: String, maxlength: 500 },
    },
    { timestamps: true }
  );

const ContactSubmission: Model<IContactSubmission> =
  models.ContactSubmission ||
  model<IContactSubmission>(
    "ContactSubmission",
    ContactSubmissionSchema
  );

export default ContactSubmission;
