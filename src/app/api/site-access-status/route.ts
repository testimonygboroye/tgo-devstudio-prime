import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { connectToDatabase } from "@/lib/db";
import WebsiteAccessControl from "@/models/WebsiteAccessControl";
import PrelaunchControl from "@/models/PrelaunchControl";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  await connectToDatabase();
  const [access, control] = await Promise.all([
    WebsiteAccessControl.findOne({ key: "global" }).select("mode").lean(),
    PrelaunchControl.findOne().select("enabled deviceAccessVersion").lean(),
  ]);
  const locked = access?.mode === "locked" ||
    (access?.mode !== "unlocked" && process.env.PRELAUNCH_GATE_ENABLED !== "false");

  let authorized = false;
  const token = request.cookies.get("tgo_founder_device_access")?.value;
  if (locked && token && process.env.JWT_ACCESS_SECRET) {
    try {
      const grant = jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
        algorithms: ["HS256"],
        issuer: "tgo-devstudio",
        audience: "tgo-devstudio-site",
      }) as jwt.JwtPayload;
      authorized = grant.scope === "founder-device" &&
        Number.isInteger(grant.version) &&
        control?.enabled !== false &&
        Number(control?.deviceAccessVersion ?? 1) === grant.version;
    } catch {
      authorized = false;
    }
  }

  return NextResponse.json(
    { locked, authorized: !locked || authorized },
    { headers: { "Cache-Control": "no-store, max-age=0", "Pragma": "no-cache" } },
  );
}
