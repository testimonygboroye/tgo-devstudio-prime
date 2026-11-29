import { getSiteUrl } from "@/lib/siteUrl";
import AnalyticsEvent from "@/models/AnalyticsEvent";
import ClientEnquiry from "@/models/ClientEnquiry";
import ContactSubmission from "@/models/ContactSubmission";
import DeliveryProject from "@/models/DeliveryProject";
import FinanceExpense from "@/models/FinanceExpense";
import FinanceInvoice from "@/models/FinanceInvoice";
import PlatformAuditEvent from "@/models/PlatformAuditEvent";
import SalesLead from "@/models/SalesLead";
import SupportTicket from "@/models/SupportTicket";
import User from "@/models/User";

async function checkUrl(path: string) {
  const url = getSiteUrl() + path;
  try {
    const started = Date.now();
    const response = await fetch(url, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(9000) });
    return { path, status: response.status, ok: response.ok, durationMs: Date.now() - started, contentType: response.headers.get("content-type") || "" };
  } catch (error) {
    return { path, status: 0, ok: false, durationMs: 9000, error: (error instanceof Error ? error.message : "Request failed").slice(0, 180) };
  }
}

/** Read-only snapshot: no client PII, payment details, credentials, or message bodies are sent to an AI employee. */
export async function buildPlatformAutomationSnapshot() {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [site, openSupport, newEnquiries, newContacts, activeProjects, openLeads, invoices, expenses, visitors, activeStaff, recentAudit] = await Promise.all([
    Promise.all(["/", "/robots.txt", "/sitemap.xml"].map(checkUrl)),
    SupportTicket.countDocuments({ status: { $in: ["open", "in_progress", "waiting_on_team"] } }),
    ClientEnquiry.countDocuments({ status: { $in: ["new", "in_review"] } }),
    ContactSubmission.countDocuments({ status: { $in: ["new", "unread", "pending"] } }),
    DeliveryProject.countDocuments({ status: { $nin: ["completed", "cancelled", "archived"] } }),
    SalesLead.countDocuments({ status: { $nin: ["won", "lost", "closed"] } }),
    FinanceInvoice.countDocuments({}),
    FinanceExpense.countDocuments({}),
    AnalyticsEvent.countDocuments({ createdAt: { $gte: dayAgo } }),
    User.countDocuments({ accountType: "staff", isBanned: { $ne: true } }),
    PlatformAuditEvent.find({ createdAt: { $gte: dayAgo } }).sort({ createdAt: -1 }).limit(30).select("action module outcome createdAt").lean(),
  ]);
  return {
    generatedAt: now.toISOString(),
    timezone: "Africa/Lagos",
    site: { origin: getSiteUrl(), checks: site },
    operations: { openSupportTickets: openSupport, pendingClientEnquiries: newEnquiries, newContactSubmissions: newContacts, activeDeliveryProjects: activeProjects, openSalesLeads: openLeads, invoiceRecords: invoices, expenseRecords: expenses, analyticsEventsLast24Hours: visitors, activeStaffAccounts: activeStaff },
    recentActivity: recentAudit.map((item) => ({ action: item.action, module: item.module, outcome: item.outcome, at: item.createdAt })),
    limitations: [
      "This snapshot contains aggregate counts and public HTTP checks only; it intentionally excludes customer message bodies, personal data, payment details and credentials.",
      "Google Search Console, advertising, social account and external security telemetry are not included unless their connected integrations are explicitly queried by a dedicated authorised executor.",
      "Do not claim to have inspected data that is absent from this snapshot.",
    ],
  };
}
