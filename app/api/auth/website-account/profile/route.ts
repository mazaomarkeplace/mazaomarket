import { NextResponse } from "next/server";

import { isTanzaniaNinFormat } from "@/lib/tanzania-nin";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getWebsiteAccountId } from "@/lib/website-session";

const validSexValues = new Set(["male", "female", "prefer_not_to_say"]);

export async function GET(request: Request) {
  try {
    const accountId = await getWebsiteAccountId(request);
    if (!accountId) {
      return NextResponse.json({ error: "Sign in to view your account details." }, {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.from("website_accounts")
      .select("account_type, nin")
      .eq("id", accountId)
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "Could not load your account details." }, {
        status: 404,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return NextResponse.json({ nin: data.account_type === "company" ? null : data.nin }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Could not load website account NIN.", error);
    return NextResponse.json({ error: "Could not load your account details." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}

export async function POST(request: Request) {
  const accountId = await getWebsiteAccountId(request);
  if (!accountId) return NextResponse.json({ error: "Sign in to update your account." }, { status: 401 });

  let values: Record<string, unknown>;
  try {
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw new Error("Invalid request");
    values = body as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Enter your middle name and sex to continue." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: account, error: accountError } = await admin.from("website_accounts")
      .select("account_type, nin, middle_name, sex")
      .eq("id", accountId)
      .maybeSingle();
    if (accountError) throw accountError;
    if (!account) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    if (account.account_type === "company") {
      return NextResponse.json({ saved: true }, { headers: { "Cache-Control": "no-store" } });
    }

    const update: Record<string, string> = {};
    if (!account.middle_name?.trim()) {
      const middleName = typeof values.middleName === "string" ? values.middleName.trim() : "";
      if (middleName.length > 100) {
        return NextResponse.json({ error: "Keep your middle name to 100 characters or fewer." }, { status: 400 });
      }
      if (middleName) {
        update.middle_name = middleName;
      }
    }
    if (!account.sex) {
      const sex = values.sex;
      if (typeof sex !== "string" || !validSexValues.has(sex)) {
        return NextResponse.json({ error: "Choose a valid sex option." }, { status: 400 });
      }
      update.sex = sex;
    }
    if (!account.nin) {
      if (!isTanzaniaNinFormat(values.nin)) {
        return NextResponse.json({ error: "Enter your 20-digit Tanzania NIDA NIN." }, { status: 400 });
      }
      update.nin = values.nin;
    }

    if (Object.keys(update).length) {
      const { data, error } = await admin.from("website_accounts").update(update)
        .eq("id", accountId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    return NextResponse.json({ saved: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Could not save required website account details.", error);
    return NextResponse.json({ error: "Could not save your account details. Please try again." }, { status: 503 });
  }
}
