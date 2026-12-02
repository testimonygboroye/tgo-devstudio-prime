import { redirect } from "next/navigation";
import { getAdminBasePath } from "@/lib/adminPath";
export default function LegacyServicesAdminPage() { redirect(getAdminBasePath() + "/commercial-catalogue"); }
