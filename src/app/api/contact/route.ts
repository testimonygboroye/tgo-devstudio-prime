import { NextRequest, NextResponse, after } from "next/server";
import { randomUUID } from "crypto";
import { connectToDatabase } from "@/lib/db";
import { notifyFounders } from "@/lib/platform/notifications";
import { writePlatformAuditEvent } from "@/lib/platform/audit";
import { generateContactSubmissionDraft } from "@/lib/ai/customer-message-drafts";
import { sendAdminPush } from "@/lib/push/server";
import { getAdminBasePath } from "@/lib/adminPath";
import ContactSubmission, {
  ContactSubject,
} from "@/models/ContactSubmission";
import Visitor from "@/models/Visitor";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import {
  getAuthenticatedSession,
} from "@/lib/auth/session";
import {
  unauthorizedResponse,
  forbiddenResponse,
  requireContentPermission,
} from "@/lib/auth/authorize";
import {
  notifyNewContact,
} from "@/lib/email/notifyNewContact";
import {
  confirmContactReceived,
} from "@/lib/email/confirmContactReceived";
import {
  verifyTurnstileToken,
} from "@/lib/turnstile";

export const maxDuration = 50;

const CONTENT_TYPE = "contactSubmissions";

const RATE_LIMIT_WINDOW_MS =
  10 * 60 * 1000;

const RATE_LIMIT_MAX_SUBMISSIONS = 3;

const ALLOWED_SUBJECTS: ContactSubject[] = [
  "general",
  "project",
  "careers",
  "other",
];

const VISITOR_COOKIE = "tgo_visitor_id";

export async function POST(
  request: NextRequest
) {
  const body = await request.json();

  const {
    name,
    email,
    subject,
    message,
    companyWebsite,
    turnstileToken,
  } = body as {
    name?: string;
    email?: string;
    subject?: string;
    message?: string;
    companyWebsite?: string;
    turnstileToken?: string;
  };

  if (companyWebsite) {
    return NextResponse.json({
      status: "ok",
      message: "Message received.",
    });
  }

  if (!name || !email || !message) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Name, email, and message are required.",
      },
      { status: 400 }
    );
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return NextResponse.json(
      {
        status: "error",
        message: "Invalid email format.",
      },
      { status: 400 }
    );
  }

  const remoteIp =
    request.headers
      .get("x-forwarded-for")
      ?.split(",")[0]
      ?.trim();

  const isHuman =
    await verifyTurnstileToken(
      turnstileToken || "",
      remoteIp
    );

  if (!isHuman) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Verification failed. Please try again.",
      },
      { status: 400 }
    );
  }

  const resolvedSubject: ContactSubject =
    ALLOWED_SUBJECTS.includes(
      subject as ContactSubject
    )
      ? (subject as ContactSubject)
      : "general";

  await connectToDatabase();

  const normalizedEmail =
    email.trim().toLowerCase();

  const recentCount =
    await ContactSubmission.countDocuments({
      createdAt: {
        $gte: new Date(
          Date.now() -
            RATE_LIMIT_WINDOW_MS
        ),
      },
      email: normalizedEmail,
    });

  if (
    recentCount >=
    RATE_LIMIT_MAX_SUBMISSIONS
  ) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Too many submissions. Please try again later.",
      },
      { status: 429 }
    );
  }

  const visitorId =
    request.cookies.get(
      VISITOR_COOKIE
    )?.value;

  const submission =
    await ContactSubmission.create({
      name: name.trim(),
      email: normalizedEmail,
      subject: resolvedSubject,
      message: message.trim(),
      visitorId,
    });

  after(async () => {
    try {
      await ContactSubmission.updateOne({ _id: submission._id }, { $set: { aiDraftStatus: "generating", aiDraftError: "" } });
      const draft = await generateContactSubmissionDraft({ name: submission.name, subject: submission.subject, message: submission.message });
      await ContactSubmission.updateOne({ _id: submission._id }, { $set: {
        aiDraft: draft.draft || "",
        aiDraftStatus: draft.status,
        aiDraftProvider: draft.provider || "",
        aiDraftModel: draft.model || "",
        aiDraftInputTokens: draft.inputTokens || 0,
        aiDraftOutputTokens: draft.outputTokens || 0,
        aiDraftGeneratedAt: new Date(),
        aiDraftError: draft.error || "",
      } });
      await writePlatformAuditEvent({
        actorType: "ai", actorId: "ai-client-success-director", actorLabel: "AI Client Success Director",
        action: "contact.ai_draft_prepared", module: "contact", targetType: "contact_submission", targetId: String(submission._id),
        outcome: draft.status === "ready" ? "success" : draft.status === "disabled" ? "denied" : "failure",
        metadata: { trigger: "public_contact_submission", subject: submission.subject, status: draft.status, provider: draft.provider || null, model: draft.model || null, inputTokens: draft.inputTokens || 0, outputTokens: draft.outputTokens || 0, error: draft.error || null },
      }).catch(() => undefined);
    } catch (error) {
      const message = (error instanceof Error ? error.message : "AI contact draft failed.").slice(0, 500);
      await ContactSubmission.updateOne({ _id: submission._id }, { $set: { aiDraftStatus: "failed", aiDraftError: message, aiDraftGeneratedAt: new Date() } }).catch(() => undefined);
      console.error("[AI Contact Draft] Background draft failed:", message);
    }
  });

  await notifyFounders({
    category: "customer-enquiry",
    title: "New customer enquiry",
    body: submission.name + " submitted a " + submission.subject + " enquiry.",
    href: getAdminBasePath() + "/contact",
    actionLabel: "Review enquiry",
    priority: "high",
    requiresAction: true,
    dedupeKey: "contact-submission:" + submission._id.toString(),
    sourceType: "ContactSubmission",
    sourceId: submission._id.toString(),
  }).catch((error) => console.error("[Notifications] Contact enquiry notification failed:", error));

  if (visitorId) {
    await Visitor.findOneAndUpdate(
      { visitorId },
      {
        $set: {
          displayName: submission.name,
          email: submission.email,
        },
      }
    );
  }

  try {
    const trackedVisitor = visitorId
      ? await Visitor.findOne({ visitorId }).select("isInternal").lean()
      : null;
    const authenticatedSession = await getAuthenticatedSession(request);
    await AnalyticsEvent.create({
      eventId: randomUUID(),
      eventName: "contact_form_submitted",
      visitorId,
      sessionId: request.cookies.get("tgo_session_id")?.value,
      path: "/contact",
      isInternal: Boolean(authenticatedSession || trackedVisitor?.isInternal),
    });
  } catch (analyticsError) {
    console.error("[TGO Analytics] Contact conversion event failed:", analyticsError);
  }

  after(async () => {
    try {
      const result = await sendAdminPush({
    title: "New contact message",
    body: `${submission.name} sent a new contact message.`,
    url: `${getAdminBasePath()}/contact`,
    category: "contact",
    tag: `contact-${submission._id}`,
      });
      if (result.failed) console.error("[Push] Contact notification delivery had failures:", result);
    } catch (error) { console.error("[Push] Contact notification failed:", error); }
  });

  notifyNewContact({
    name: submission.name,
    email: submission.email,
    subject: submission.subject,
    message: submission.message,
    submissionId:
      submission._id.toString(),
  }).catch((err) =>
    console.error(
      "notifyNewContact failed:",
      err
    )
  );

  confirmContactReceived({
    name: submission.name,
    email: submission.email,
  }).catch((err) =>
    console.error(
      "confirmContactReceived failed:",
      err
    )
  );

  return NextResponse.json(
    {
      status: "ok",
      message: "Message received.",
    },
    { status: 201 }
  );
}

export async function GET(
  request: NextRequest
) {
  const session =
    await getAuthenticatedSession(request);

  if (!session) {
    return unauthorizedResponse();
  }

  if (
    !requireContentPermission(
      session,
      CONTENT_TYPE,
      "viewAnalytics"
    )
  ) {
    return forbiddenResponse(
      "You do not have permission to view contact messages."
    );
  }

  await connectToDatabase();

  const { searchParams } =
    new URL(request.url);

  const status =
    searchParams.get("status");

  const filter: Record<
    string,
    unknown
  > = {};

  if (status) {
    filter.status = status;
  }

  const submissions =
    await ContactSubmission.find(
      filter
    )
      .sort({ createdAt: -1 })
      .lean();

  return NextResponse.json({
    status: "ok",
    submissions,
  });
}
