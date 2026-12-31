import type { Metadata } from "next";
import { GlobalNav } from "@/components/GlobalNav";
import { Footer } from "@/components/Footer";
import { ProfileSubmissionForm } from "@/components/ProfileSubmissionForm";
import { EditorialReveal } from "@/components/motion/EditorialReveal";
import { getNavigationShellData } from "@/lib/queries";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Submit Your Artist Profile | Bongo Charts",
  description:
    "Are you a new or untracked Tanzanian artist? Submit your official social media and streaming profiles so Bongo Charts can verify and track your music.",
};

export default function SubmitProfilePage() {
  const nav = getNavigationShellData();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <GlobalNav enabledDsps={nav.enabledDsps} />

      <main
        className="page-shell"
        style={{ flex: 1, maxWidth: 820, margin: "0 auto", paddingTop: 36, paddingBottom: 64 }}
      >
        <EditorialReveal>
          <h1 data-editorial-item className="tt-charts-heading" style={{ marginBottom: 8 }}>
            Submit Your Profile
          </h1>
          <p data-editorial-item style={{ margin: "0 0 28px", color: "#b3b3b3", fontSize: "0.95rem", lineHeight: 1.6 }}>
            New artist or not yet appearing on Bongo Charts? Share your verified details and
            streaming profile links below so our editorial team can review and add you to our
            tracking roster.
          </p>

          <div data-editorial-item>
            <ProfileSubmissionForm />
          </div>

          <section
            data-editorial-item
            style={{
              marginTop: 36,
              paddingTop: 24,
              borderTop: "1px solid rgba(255, 255, 255, 0.12)",
              color: "#b3b3b3",
              fontSize: "0.9rem",
              lineHeight: 1.7,
            }}
          >
            <p style={{ margin: "0 0 4px", color: "#ffffff", fontWeight: 700 }}>
              Need help with an existing profile?
            </p>
            <p style={{ margin: 0 }}>
              Email{" "}
              <a
                href="mailto:charts@bongo-chart.com"
                style={{ color: "#ffffff", textDecoration: "underline" }}
              >
                charts@bongo-chart.com
              </a>{" "}
              or visit our{" "}
              <a href="/contact" style={{ color: "#f1920c", textDecoration: "underline" }}>
                Contact page
              </a>
              .
            </p>
          </section>
        </EditorialReveal>
      </main>

      <Footer enabledDsps={nav.enabledDsps} />
    </div>
  );
}
