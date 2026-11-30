import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";

const COOKIE_NAME = "tgo_prelaunch_preview";
// Persistent owner access: the signed token itself has no expiry. The browser
// cookie is kept for ten years so the founder is not repeatedly interrupted.
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 10;

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export async function POST(request: NextRequest) {
  const accessKey = process.env.PRELAUNCH_ACCESS_KEY;
  const secret = process.env.PRELAUNCH_ACCESS_SECRET;
  if (!accessKey || !secret) {
    return NextResponse.json({ error: "Private preview access has not been configured yet." }, { status: 503 });
  }

  let submittedKey = "";
  try {
    const body = await request.json();
    submittedKey = typeof body.accessKey === "string" ? body.accessKey : "";
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (!safeEqual(submittedKey, accessKey)) {
    return NextResponse.json({ error: "That access key is not correct." }, { status: 401 });
  }

  const token = jwt.sign(
    { scope: "full-site-preview" },
    secret,
    { algorithm: "HS256", issuer: "tgo-devstudio", audience: "tgo-devstudio-preview" },
  );

  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ success: true });
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
