import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import LeadCaptureForm from "@/components/LeadCaptureForm";
import LandingAccountLinks from "@/components/LandingAccountLinks";
import LandingNavigation from "@/components/LandingNavigation";
import { BrandIcon, BrandLogo } from "@/components/BrandAsset";
import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";

const homeTitle = "Learn Chinese Online | Xuevia – Your Path to Real-Life Chinese";
const homeDescription =
  "Learn Chinese with structured HSK vocabulary, practical dialogues, flashcards, quizzes and personalized learning tools. Start learning with Xuevia.";

export const metadata: Metadata = {
  ...createPageMetadata({
    title: homeTitle,
    description: homeDescription,
    path: "/",
  }),
  title: { absolute: homeTitle },
};

export default function Home() {
  const leadCaptureEnabled = process.env.XUEVIA_MARKETING_CAPTURE_ENABLED === "true";
  return (
    <div className="marketing-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="landing-header">
        <BrandLogo href="/" label="Xuevia home" />
        <LandingNavigation />
        <div className="landing-actions">
          <ThemeToggle
            lightLabel="Light"
            darkLabel="Dark"
            switchToLightLabel="Switch to light theme"
            switchToDarkLabel="Switch to dark theme"
            errorLabel="Could not save the theme preference."
          />
          <LandingAccountLinks
            signInLabel="Sign in"
            accountLabel="My account"
            startLearningLabel="Start learning"
            statusUnavailableLabel="Account status unavailable"
          />
        </div>
      </header>

      <main className="landing-main" id="main-content">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="eyebrow">A clearer path to real-life Chinese.</p>
            <div className="landing-heading-row">
              <h1>Learn Chinese for the moments that matter.</h1>
              <BrandIcon className="landing-dark-heading-icon" />
            </div>
            <p className="landing-lede">
              Build practical vocabulary, practise everyday conversations, and know what to study next.
            </p>
            <div className="hero-actions">
              <Link className="btn on" href="/login">Create a free account</Link>
              <a className="btn" href="#starter-pack">Get the Starter Pack</a>
              <Link className="btn" href="/dialogues">Explore dialogues</Link>
            </div>
            <p className="landing-philosophy">Less searching. More learning.</p>
          </div>
          <div className="landing-hero-mark" aria-hidden="true">
            <BrandIcon className="landing-hero-brand-icon" />
            <span className="landing-hero-original-mark">学</span>
          </div>
        </section>

        <section className="landing-section" id="about">
          <p className="eyebrow">About Xuevia</p>
          <h2>One connected learning journey.</h2>
          <p className="landing-section-intro">
            Xuevia is for international learners preparing to study, work, travel, or live in China.
            It brings progressive HSK vocabulary, practice, review, and visible progress into one place.
          </p>
          <div className="landing-value-grid">
            <article className="landing-info-card">
              <span className="landing-card-mark" aria-hidden="true">学</span>
              <h3>Learn with direction</h3>
              <p>Follow short vocabulary lessons arranged into units instead of choosing from an unstructured list.</p>
            </article>
            <article className="landing-info-card">
              <span className="landing-card-mark" aria-hidden="true">说</span>
              <h3>Practise in context</h3>
              <p>Read starter dialogues for common situations, with pinyin, translations, and short exercises.</p>
            </article>
            <article className="landing-info-card">
              <span className="landing-card-mark" aria-hidden="true">记</span>
              <h3>Return and review</h3>
              <p>Use spaced reviews and progress tracking to keep learning moving across sessions.</p>
            </article>
          </div>
        </section>

        <section className="landing-section landing-plans" id="plans">
          <p className="eyebrow">Plans</p>
          <h2>Start with the essentials.</h2>
          <p className="landing-section-intro">
            Core HSK 1–3 learning is intended to remain free. No subscription or payment is currently active.
          </p>
          <div className="landing-plan-grid">
            <article className="landing-plan-card">
              <span className="plan-status">Available</span>
              <h3>Core learning</h3>
              <p className="plan-audience">Free learning foundations</p>
              <ul>
                <li>HSK 1–3 vocabulary learning</li>
                <li>Flashcards, quizzes, and spaced review</li>
                <li>Learning progress and daily sessions</li>
              </ul>
              <Link className="btn on" href="/login">Get started</Link>
            </article>
            <article className="landing-plan-card future-plan">
              <span className="plan-status">Not launched</span>
              <h3>Future options</h3>
              <p className="plan-audience">Possible additions, not an offer</p>
              <ul>
                <li>More advanced HSK content</li>
                <li>Expanded AI conversation practice</li>
                <li>Additional learning tools</li>
              </ul>
              <p className="plan-note">
                No prices or paid access rules have been set. HSK 4 vocabulary is currently available in the app.
              </p>
            </article>
          </div>
        </section>

        <section className="landing-section" id="roadmap">
          <p className="eyebrow">Learning roadmap</p>
          <h2>A clear next step, from first words to review.</h2>
          <p className="landing-section-intro">
            The current course path is built from the vocabulary already in Xuevia. Numbered units are a
            progression structure, not a claim that every chapter has curated themes.
          </p>
          <ol className="landing-roadmap">
            <li>
              <span>01</span>
              <div><h3>Choose an HSK starting level</h3><p>Begin with HSK 1 or choose a level with available vocabulary.</p></div>
            </li>
            <li>
              <span>02</span>
              <div><h3>Learn in short lessons</h3><p>Move through vocabulary lessons and unlock the next step as you complete them.</p></div>
            </li>
            <li>
              <span>03</span>
              <div><h3>Practise useful Chinese</h3><p>Use quizzes and starter dialogues with Chinese, pinyin, and translations.</p></div>
            </li>
            <li>
              <span>04</span>
              <div><h3>Review and see your progress</h3><p>Return to words as they become due and track course and vocabulary progress.</p></div>
            </li>
          </ol>
          <Link className="btn" href="/dialogues">Read practical dialogues</Link>
        </section>

        <section className="landing-section" id="starter-pack">
          <p className="eyebrow">Free learning resource</p>
          <h2>Get the Xuevia Starter Pack.</h2>
          <p className="landing-section-intro">
            Download the Starter Pack PDF directly without creating an account. If you also request an email copy,
            marketing updates remain a separate, optional choice.
          </p>
          <div className="starter-pack-actions">
            <a className="btn on" href="/assets/pdf/Starter_Pack.pdf" download="Xuevia-Starter-Pack.pdf">
              Download the Starter Pack (PDF)
            </a>
            <a className="text-button" href="/assets/pdf/Starter_Pack.pdf" target="_blank" rel="noreferrer">
              Preview PDF
            </a>
          </div>
          <p className="muted small-text">
            {leadCaptureEnabled
              ? "Email delivery is not active yet. The Starter Pack URL and email provider must be configured first."
              : "Lead requests are not being accepted yet. The Starter Pack, provider, privacy notice, and retention settings must be configured first."}
          </p>
          <LeadCaptureForm enabled={leadCaptureEnabled} />
        </section>

        <section className="landing-contact" id="contact">
          <div>
            <p className="eyebrow">Contact</p>
            <h2>Questions or feedback?</h2>
            <p className="muted">Share a note about your learning experience or what you would like to see next.</p>
          </div>
          <a className="btn on" href="mailto:ijalali626@gmail.com">Email Xuevia</a>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-footer-brand">
          <BrandLogo href="/" label="Xuevia home" />
          <span>A clearer path to real-life Chinese.</span>
        </div>
        <nav className="landing-footer-links" aria-label="Footer links">
          <a href="#about">About</a>
          <a href="#plans">Plans</a>
          <a href="#roadmap">Learning roadmap</a>
          <Link href="/dialogues">Dialogues</Link>
          <a href="#contact">Contact</a>
        </nav>
        <small className="landing-copyright">
          &copy; {new Date().getFullYear()} Xuevia. All rights reserved.
        </small>
      </footer>
    </div>
  );
}
