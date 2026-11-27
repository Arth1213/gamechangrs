import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireAuthenticatedUser } from "../_shared/auth.ts";
import { getCorsHeaders, handleCors } from "../_shared/cors.ts";

interface SeriesOnboardingRequest {
  requesterName: string;
  requesterEmail: string;
  requesterPhone: string;
  requesterUserId?: string | null;
  organizationName: string;
  sourceSystem: string;
  seriesName: string;
  seriesUrl: string;
  seasonYear: string;
  targetAgeGroup: string;
  notes?: string | null;
}

function normalizeText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));
}

Deno.serve(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) {
    return corsResponse;
  }

  const corsHeaders = getCorsHeaders(req);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const platformAdminEmail = Deno.env.get("PLATFORM_ADMIN_EMAIL") || "helloarth09@gmail.com";
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const authenticatedUser = await requireAuthenticatedUser(req);

    const body = (await req.json()) as SeriesOnboardingRequest;

    const requesterName = authenticatedUser.fullName || normalizeText(body.requesterName);
    const requesterEmail = authenticatedUser.email || normalizeText(body.requesterEmail);
    const requesterPhone = normalizeText(body.requesterPhone);
    const requesterUserId = authenticatedUser.userId;
    const organizationName = normalizeText(body.organizationName);
    const sourceSystem = normalizeText(body.sourceSystem);
    const seriesName = normalizeText(body.seriesName);
    const seriesUrl = normalizeText(body.seriesUrl);
    const seasonYear = normalizeText(body.seasonYear);
    const targetAgeGroup = normalizeText(body.targetAgeGroup);
    const notes = normalizeText(body.notes);

    if (!requesterName || !requesterEmail || !requesterPhone || !organizationName || !sourceSystem || !seriesName || !seriesUrl || !seasonYear || !targetAgeGroup) {
      return new Response(
        JSON.stringify({ error: "Missing required onboarding request fields." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(requesterEmail)) {
      return new Response(
        JSON.stringify({ error: "Invalid requester email." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let validSourceUrl = false;
    try { validSourceUrl = new URL(seriesUrl).protocol === "https:"; } catch { /* invalid URL */ }
    if (!validSourceUrl) {
      return new Response(JSON.stringify({error:"A valid HTTPS series URL is required."}), {
        status:400, headers:{...corsHeaders,"Content-Type":"application/json"},
      });
    }

    const subject = `Analytics new series onboarding request: ${seriesName}`;
    const message = [
      `Requester: ${requesterName}`,
      `Requester Email: ${requesterEmail}`,
      `Requester Phone: ${requesterPhone}`,
      `Requester User ID: ${requesterUserId || "-"}`,
      `Organization / Club: ${organizationName}`,
      `Source System: ${sourceSystem}`,
      `Series Name: ${seriesName}`,
      `Source URL: ${seriesUrl}`,
      `Season Year: ${seasonYear}`,
      `Target Age Group: ${targetAgeGroup}`,
      `Notes: ${notes || "-"}`,
    ].join("\n");

    const { error: insertError } = await supabase
      .from("contact_submissions")
      .insert([
        {
          name: requesterName,
          email: requesterEmail,
          subject,
          message,
          status: "new",
        },
      ]);

    if (insertError) {
      console.error("Failed to write onboarding request to contact_submissions:", insertError);
      throw new Error("The onboarding request could not be saved. Please try again.");
    }

    let notificationSent = false;
    if (resendApiKey) {
      try {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "GameChangrs Analytics <noreply@game-changrs.com>",
          to: [platformAdminEmail],
          reply_to: requesterEmail,
          subject,
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 24px;">
              <h1 style="margin: 0 0 16px; color: #111827;">New Analytics Series Onboarding Request</h1>
              <p style="margin: 0 0 20px; color: #4b5563;">
                A signed-in Game-Changrs user requested onboarding for a new analytics series.
              </p>
              <pre style="white-space: pre-wrap; font-family: inherit;">${escapeHtml(message)}</pre>
            </div>
          `,
          text: message,
        }),
      });

      notificationSent = emailResponse.ok;
      if (!notificationSent) console.error("Onboarding notification failed:", emailResponse.status);
      } catch {
        console.error("Onboarding notification could not be sent; request remains saved.");
      }
    } else {
      console.log("RESEND_API_KEY not configured. Request stored without email send.");
    }

    return new Response(
      JSON.stringify({
        success: true,
        stored: true,
        notificationSent,
        message: notificationSent
          ? "Your onboarding request was saved and its email notification was accepted for delivery."
          : "Your onboarding request was saved, but its email notification was not sent. Contact the platform administrator to follow up; do not resubmit.",
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error("request-series-onboarding failed:", error);
    const status =
      typeof error === "object"
      && error !== null
      && "status" in error
      && typeof (error as { status?: unknown }).status === "number"
        ? (error as { status: number }).status
        : 500;
    return new Response(
      JSON.stringify({
        error: error instanceof Error ? error.message : "Internal server error",
      }),
      {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
