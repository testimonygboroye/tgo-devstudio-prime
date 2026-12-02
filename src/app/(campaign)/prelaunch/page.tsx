import type { Metadata } from "next";
import Image from "next/image";
import { ArrowDown, ArrowRight, ArrowUpRight, BrainCircuit, Cloud, Code2, Layers3, LockKeyhole, MessageCircle, MoveUpRight, Sparkles, Workflow } from "lucide-react";
import NewsletterForm from "@/components/public/NewsletterForm";
import InstallPortalApp from "@/components/shared/InstallPortalApp";
import HomepageMediaExperience from "@/components/public/HomepageMediaExperience";
import styles from "./prelaunch.module.css";
import { getPublicSiteSettings } from "@/lib/publicSite/getPublicSiteSettings";
import { connectToDatabase } from "@/lib/db";
import PrelaunchControl from "@/models/PrelaunchControl";
import LaunchSettings from "@/models/LaunchSettings";
import { PRELAUNCH_DEFAULTS } from "@/lib/prelaunch/defaults";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Global Prelaunch | Engineer What's Next",
  description: "Meet TGO DevStudio — an international digital engineering company headquartered in Nigeria. Discover what we build and follow our official launch on 1 January 2027.",
  alternates: { canonical: "/prelaunch" },
  openGraph: {
    type: "website",
    title: "TGO DevStudio | Engineer What's Next",
    description: "Purposeful digital engineering for businesses, organizations and ambitious ideas. Official launch: 1 January 2027.",
    url: "/prelaunch",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "TGO DevStudio — Engineer What's Next" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "TGO DevStudio | Engineer What's Next",
    description: "Purposeful digital engineering. Official launch: 1 January 2027.",
  },
};

const capabilities = [
  { icon: Code2, number: "01", title: "Websites & digital experiences", text: "Thoughtful, responsive websites and web experiences designed around people, purpose and business goals." },
  { icon: Layers3, number: "02", title: "Software & SaaS products", text: "Custom applications, connected platforms and product foundations shaped for real operational needs." },
  { icon: BrainCircuit, number: "03", title: "AI & intelligent workflows", text: "Practical AI-enabled systems and automation that help teams work with greater clarity and less friction." },
  { icon: Cloud, number: "04", title: "Cloud & digital infrastructure", text: "APIs, cloud foundations and dependable infrastructure for modern digital products." },
  { icon: LockKeyhole, number: "05", title: "Security-minded engineering", text: "Security-aware design and engineering practices built into the way digital systems are planned and delivered." },
  { icon: Workflow, number: "06", title: "Mobile & connected systems", text: "Mobile applications, integrations and joined-up workflows that bring digital experiences together." },
];

const steps = [
  ["01", "Discover", "Understand the people, problem and desired outcome."],
  ["02", "Define", "Agree the scope, priorities and practical direction."],
  ["03", "Design", "Shape the experience and system before engineering."],
  ["04", "Engineer", "Build with care, discipline and clear communication."],
  ["05", "Validate", "Test the details, edge cases and real-world flow."],
  ["06", "Launch", "Release thoughtfully with a clear handover."],
  ["07", "Support & improve", "Monitor, maintain and evolve the solution as needs change."],
];

export default async function PrelaunchPage() {
  const siteSettings = await getPublicSiteSettings();
  const logoUrl = siteSettings?.logoUrl || "/logo.png";
  const logoAlt = siteSettings?.logoAlt || "TGO DevStudio logo";
  const rawPhone = (siteSettings?.contactPhone || "08132429504").replace(/\D/g, "");
  const whatsappNumber = rawPhone.startsWith("0") ? "234" + rawPhone.slice(1) : rawPhone.startsWith("234") ? rawPhone : "234" + rawPhone;
  await connectToDatabase();
  const [savedCampaign, launchSettings] = await Promise.all([PrelaunchControl.findOne().lean(), LaunchSettings.findOne().lean()]);
  const campaign: Record<string, any> = { ...PRELAUNCH_DEFAULTS.content, ...((savedCampaign?.content as Record<string, unknown>) || {}) };
  const campaignWhatsappDigits = String(campaign.whatsappNumber || whatsappNumber).replace(/\D/g, "");
  const campaignWhatsappNumber = !campaignWhatsappDigits ? whatsappNumber : campaignWhatsappDigits.startsWith("0") ? "234" + campaignWhatsappDigits.slice(1) : campaignWhatsappDigits.startsWith("234") ? campaignWhatsappDigits : "234" + campaignWhatsappDigits;
  const socialLinks = Array.isArray(campaign.socialLinks) ? campaign.socialLinks : (siteSettings?.socialLinks || []);
  const capabilityCards = capabilities.map((item, index) => ({ ...item, title: campaign[`capability${index + 1}Title`] || item.title, text: campaign[`capability${index + 1}Body`] || item.text }));
  const processSteps = steps.map(([number, title, text], index) => ({ number, title: campaign[`step${index + 1}Title`] || title, text: campaign[`step${index + 1}Body`] || text }));
  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <div className={styles.heroTexture} aria-hidden="true" />
        <div className={styles.heroInner}>
          <div className={styles.heroTopline}><span className={styles.liveDot} /> {campaign.heroTopline || "GLOBAL PRELAUNCH · DECEMBER 2026"}</div>
          <div className={styles.heroGrid}>
            <div className={styles.heroCopy}>
              <div className={styles.brandLockup}>
                <Image src={String(campaign.logoUrl || logoUrl)} alt={String(campaign.logoAlt || logoAlt)} width={48} height={55} priority unoptimized />
                <span><b>TGO</b><strong>DEVSTUDIO</strong></span>
              </div>
              <p className={styles.eyebrow}>{campaign.prelaunchEyebrow || "DIGITAL ENGINEERING, WITH PURPOSE."}</p>
              <h1>{campaign.prelaunchHeadline || <>Engineer<br /><em>what’s next.</em></>}</h1>
              <p className={styles.heroLead}>{campaign.prelaunchLead || "Ideas deserve more than a quick build. They deserve thoughtful strategy, refined experiences and engineering that solves the right problems."}</p>
              <p className={styles.heroBody}>{campaign.prelaunchDescription || "TGO DevStudio is an international digital engineering company headquartered in Nigeria, helping businesses, organizations and ambitious founders move forward through purposeful technology."}</p>
              <div className={styles.heroActions}>
                <a href={String(campaign.primaryButtonHref || "#launch-list")} className={styles.primaryButton}>{campaign.primaryButtonLabel || "Join the launch list"} <ArrowUpRight size={17} /></a>
                <a href={campaign.secondaryButtonHref || "#capabilities"} className={styles.secondaryButton}>{campaign.secondaryButtonLabel || "Explore what we build"} <ArrowRight size={17} /></a>
                <InstallPortalApp label="Install TGO app"/>
              </div>
              <div className={styles.launchDate} aria-label="Official launch date"><span>OFFICIAL LAUNCH DATE</span><b>{campaign.launchDateLabel || "01 JANUARY 2027"}</b><i>·</i><span>GLOBAL</span></div>
            </div>
            <div className={styles.heroVisual} aria-label="Abstract visual representing connected digital engineering">
              <div className={styles.visualHalo} />
              <div className={styles.visualOrbit} />
              <div className={styles.visualCore}>
                <div className={styles.coreMark}><span /><span /><span /></div>
                <small>THOUGHTFUL BY DESIGN</small>
                <b>Ideas into<br />intelligent systems.</b>
                <div className={styles.coreLine} />
                <span className={styles.coreFoot}>STRATEGY · DESIGN · ENGINEERING</span>
              </div>
              <div className={styles.visualTag + " " + styles.tagOne}><Code2 size={15} /> DIGITAL PRODUCTS</div>
              <div className={styles.visualTag + " " + styles.tagTwo}><BrainCircuit size={15} /> INTELLIGENT SYSTEMS</div>
              <div className={styles.visualTag + " " + styles.tagThree}><Cloud size={15} /> CLOUD FOUNDATIONS</div>
              <div className={styles.visualIndex}>TGO / 001</div>
            </div>
          </div>
          <a href="#introduction" className={styles.scrollCue}><span>DISCOVER TGO DEVSTUDIO</span><ArrowDown size={15} /></a>
        </div>
      </section>

      <HomepageMediaExperience settings={launchSettings || { enabled: false }} />

      <section id="introduction" className={styles.intro}>
        <div className={styles.sectionLabel}>01 / THE COMPANY</div>
        <div className={styles.introGrid}>
          <h2>{campaign.sectionIntroduction || <>Technology should move meaningful ideas <em>forward.</em></>}</h2>
          <div><p>{campaign.sectionIntroductionBody || "TGO DevStudio brings product thinking, design and engineering together to help turn digital needs into useful technology. We work across the journey — from understanding the challenge to shaping, building and improving the solution."}</p><p>{campaign.sectionIntroductionSecondBody || "Our outlook is global. Our roots are Nigerian. Our focus is clear: build with purpose, communicate with clarity and make technology work beautifully for the people who rely on it."}</p><a href="#how-we-work" className={styles.textLink}>Discover our approach <MoveUpRight size={16} /></a></div>
        </div>
      </section>

      <section id="capabilities" className={styles.capabilities}>
        <div className={styles.sectionHeader}><div><div className={styles.sectionLabel}>02 / WHAT WE ENGINEER</div><h2>{campaign.capabilitiesHeading || <>Capability across<br /><em>the digital journey.</em></>}</h2></div><p>{campaign.capabilitiesDescription || "Different challenges call for different solutions. We bring connected capabilities together around the need — not technology for its own sake."}</p></div>
        <div className={styles.capabilityGrid}>{capabilityCards.map(({icon:Icon,number,title,text})=><article className={styles.capabilityCard} key={number}><div className={styles.cardTop}><span>{number}</span><Icon size={22} strokeWidth={1.6}/></div><h3>{title}</h3><p>{text}</p><a href="#launch-list" aria-label={"Ask about "+title}><ArrowUpRight size={17}/></a></article>)}</div>
        <div className={styles.capabilityFoot}><Sparkles size={16}/> {campaign.capabilityFoot || "Scope, availability and delivery approach are confirmed around each project’s requirements."}</div>
      </section>

      <section id="how-we-work" className={styles.method}>
        <div className={styles.sectionLabel}>03 / HOW WE WORK</div>
        <div className={styles.methodHeader}><h2>{campaign.processHeading || <>Good engineering<br />starts <em>before code.</em></>}</h2><p>{campaign.processDescription || "Clear thinking creates a stronger foundation. Our approach puts the problem, the people and the intended outcome first."}</p></div>
        <div className={styles.steps}>{processSteps.map(({number,title,text})=><div className={styles.step} key={number}><span>{number}</span><div><b>{title}</b><p>{text}</p></div></div>)}</div>
      </section>

      <section className={styles.principles}>
        <div className={styles.principleHeading}><span className={styles.sectionLabel}>{campaign.principlesSectionLabel || "04 / WHAT GUIDES US"}</span><h2>{campaign.principlesHeading || <>Built around clarity.<br /><em>Measured by usefulness.</em></>}</h2></div>
        <div className={styles.principleList}><div><b>{campaign.principle1Title || "Purpose before features"}</b><p>{campaign.principle1Body || "Start with the real need and define what a useful outcome looks like."}</p></div><div><b>{campaign.principle2Title || "Quality in the details"}</b><p>{campaign.principle2Body || "Care about the experience, the architecture and the small decisions that make a product dependable."}</p></div><div><b>{campaign.principle3Title || "Clarity throughout"}</b><p>{campaign.principle3Body || "Keep scope, expectations and communication understandable at every stage."}</p></div><div><b>{campaign.principle4Title || "Responsible delivery"}</b><p>{campaign.principle4Body || "Choose appropriate technology and build with maintainability and trust in mind."}</p></div></div>
      </section>

      <section id="launch-list" className={styles.signup}>
        <div className={styles.signupGlow} aria-hidden="true" />
        <div className={styles.signupInner}>
          <span className={styles.sectionLabel}>{campaign.signupSectionLabel || "05 / FOLLOW THE JOURNEY"}</span>
          <h2>{campaign.signupHeading || <>The next chapter<br /><em>starts soon.</em></>}</h2>
          <p>{campaign.signupDescription || "Be among the first to hear the official announcement, explore what’s new and receive considered updates from TGO DevStudio."}</p>
          <div className={styles.signupForm}><NewsletterForm /></div>
          <div className={styles.signupNote}>{campaign.signupNote || "A considered update when it matters. You can unsubscribe at any time."}</div>
          <div id="privacy-note" className={styles.privacyNote}><b>{campaign.privacyHeading || "Privacy, clearly stated."}</b><p>{campaign.privacyParagraphOne || "Your email is requested only so TGO DevStudio can send the launch announcement and occasional company updates you have agreed to receive. Marketing consent is optional, and you can withdraw it using the unsubscribe option in any email. We do not add you to WhatsApp broadcasts through this form."}</p><p>{campaign.privacyParagraphTwo || "The full Privacy Policy will be available with the public website at official launch. You can contact us through the WhatsApp Business link below with a privacy question."}</p></div>
          <div className={styles.signupDivider}><span>{campaign.signupDividerLabel || "OR START A CONVERSATION"}</span></div>
          <div className={styles.contactActions}><a href={String(campaign.primaryButtonHref || "#launch-list")}>{campaign.primaryButtonLabel || "Join the launch list"} <ArrowUpRight size={16}/></a><a href={`https://wa.me/${campaignWhatsappNumber}?text=${encodeURIComponent(String(campaign.whatsappMessage || "Hello TGO DevStudio"))}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={16}/> {campaign.whatsappLabel || "WhatsApp Business"}</a></div>
          {socialLinks.length > 0 && <div className={styles.socialLinks} aria-label="TGO DevStudio social profiles">{socialLinks.map((item: any) => <a key={`${item.platform || item.label}-${item.href}`} href={item.href} target="_blank" rel="noopener noreferrer">{item.label}</a>)}</div>}
        </div>
        <div className={styles.signupDate}><span>01</span><b>JAN</b><small>2027</small><i>{campaign.signupDateLabel || "OFFICIAL LAUNCH"}</i></div>
      </section>


      <section className={styles.faq}>
        <div className={styles.sectionLabel}>{campaign.faqSectionLabel || "06 / GOOD TO KNOW"}</div>
        <div className={styles.faqHeader}>
          <h2>{campaign.faqHeading || <>Before we<br /><em>officially launch.</em></>}</h2>
          <p>{campaign.faqDescription || "A few useful answers as you get to know TGO DevStudio and follow the journey."}</p>
        </div>
        <div className={styles.faqGrid}>
          <article><h3>{campaign.faq1Question || "What does TGO DevStudio do?"}</h3><p>{campaign.faq1Answer || "We help plan, design, build and improve digital products and technology systems — from websites and software to mobile applications, AI-enabled workflows and digital infrastructure."}</p></article>
          <article><h3>{campaign.faq2Question || "Who do you work with?"}</h3><p>{campaign.faq2Answer || "Businesses, organizations, entrepreneurs, founders and individuals with a clear digital need or an idea worth exploring."}</p></article>
          <article><h3>{campaign.faq3Question || "Can I discuss a project before launch?"}</h3><p>{campaign.faq3Answer || "Yes. You can use the contact route to start a conversation. Scope, availability, timelines and commercial terms are confirmed after understanding the requirements."}</p></article>
          <article><h3>{campaign.faq4Question || "What happens when I join the launch list?"}</h3><p>{campaign.faq4Answer || "You may receive the official launch announcement and occasional company updates. Joining is optional, does not commit you to a purchase and you can unsubscribe at any time."}</p></article>
          <article><h3>{campaign.faq5Question || "When is the official launch?"}</h3><p>{campaign.faq5Answer || "TGO DevStudio’s official launch is scheduled for 1 January 2027. The prelaunch page will remain the public campaign destination throughout December."}</p></article>
          <article><h3>{campaign.faq6Question || "Where is TGO DevStudio based?"}</h3><p>{campaign.faq6Answer || "TGO DevStudio is headquartered in Nigeria and has a global outlook, serving businesses and ambitious ideas beyond its home market."}</p></article>
        </div>
      </section>

      <section className={styles.finalNote}><span>{campaign.faqFinalTagline || "TGO DEVSTUDIO · HEADQUARTERED IN NIGERIA · SERVING THE WORLD"}</span><h2>{campaign.finalHeading || <>Let’s engineer<br /><em>what’s next.</em></>}</h2><a href={String(campaign.finalButtonHref || "#launch-list")} className={styles.primaryButton}>{campaign.finalButtonLabel || "Join the launch list"} <ArrowUpRight size={17}/></a></section>
    </main>
  );
}
