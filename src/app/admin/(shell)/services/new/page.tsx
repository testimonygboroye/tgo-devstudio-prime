import { redirect } from "next/navigation";
import { getAdminBasePath } from "@/lib/adminPath";
export default function LegacyNewServicePage() { redirect(getAdminBasePath() + "/commercial-catalogue"); }
