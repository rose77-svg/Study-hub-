import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const now = new Date();
    const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);
    const twoHoursLater = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    // Find sessions starting within the next 1-2 hours that haven't had reminders sent
    const { data: sessions } = await supabase
      .from("study_sessions")
      .select(`
        id, title, description, scheduled_at, duration_min, meeting_url,
        group_id, study_groups(name)
      `)
      .gte("scheduled_at", oneHourLater.toISOString())
      .lte("scheduled_at", twoHoursLater.toISOString());

    if (!sessions || sessions.length === 0) {
      return new Response(JSON.stringify({ sent: 0, message: "No sessions needing reminders" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let sentCount = 0;
    const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

    for (const session of sessions) {
      // Check if we already sent a reminder for this session
      const { data: existing } = await supabase
        .from("activity_feed")
        .select("id")
        .eq("type", "reminder_sent")
        .eq("entity_id", session.id)
        .limit(1);

      if (existing && existing.length > 0) continue;

      // Get all group members who RSVP'd "going" or "maybe"
      const { data: rsvps } = await supabase
        .from("session_rsvps")
        .select("user_id, profiles(email, full_name)")
        .eq("session_id", session.id)
        .in("status", ["going", "maybe"]);

      if (!rsvps || rsvps.length === 0) {
        // Fall back to all group members
        const { data: members } = await supabase
          .from("group_members")
          .select("user_id, profiles(email, full_name)")
          .eq("group_id", session.group_id)
          .eq("status", "active");
        rsvps_for_session = members || [];
      }

      var rsvps_for_session: any[] = rsvps || [];

      for (const rsvp of rsvps_for_session) {
        const profile = (rsvp as any).profiles;
        if (!profile?.email) continue;

        if (RESEND_API_KEY) {
          const sessionTime = new Date(session.scheduled_at).toLocaleString("en-US", {
            weekday: "long", month: "long", day: "numeric",
            hour: "numeric", minute: "2-digit", hour12: true,
          });

          await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${RESEND_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: "StudyHub <noreply@studyhub.app>",
              to: profile.email,
              subject: `Reminder: ${session.title} starts soon`,
              html: `
                <h2>Study Session Reminder</h2>
                <p>Hi ${profile.full_name || "there"},</p>
                <p>Your study session <strong>${session.title}</strong> for <strong>${session.study_groups?.name || "your group"}</strong> starts soon.</p>
                <p><strong>When:</strong> ${sessionTime}</p>
                <p><strong>Duration:</strong> ${session.duration_min} minutes</p>
                ${session.meeting_url ? `<p><a href="${session.meeting_url}">Join the session here</a></p>` : ""}
                ${session.description ? `<p>${session.description}</p>` : ""}
                <p>See you there!<br />— StudyHub</p>
              `,
            }),
          });
          sentCount++;
        }
      }

      // Mark reminder as sent
      await supabase.from("activity_feed").insert({
        group_id: session.group_id,
        type: "reminder_sent",
        entity_id: session.id,
        metadata: { sent_to: sentCount },
      });
    }

    return new Response(JSON.stringify({ sent: sentCount, checked: sessions.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
