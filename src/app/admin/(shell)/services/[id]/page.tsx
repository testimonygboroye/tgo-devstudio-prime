import { redirect } from "next/navigation";
import { getAdminBasePath } from "@/lib/adminPath";
export default function LegacyEditServicePage() { redirect(getAdminBasePath() + "/commercial-catalogue"); }
