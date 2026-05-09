import React, { useState, useEffect } from "react";
import "./styles.css";

export function HomePage({ onNavigate }) {
  const [scrollY, setScrollY] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <div className="homePage">
      <header className={`homeNav ${scrollY > 50 ? "scrolled" : ""}`}>
        <div className="homeNavInner">
          <div className="logoSection">
            <span className="logoGradient">BVAI</span>
            <span className="logoSub">Bangla Voice AI</span>
          </div>
          <nav className={`homeLinks ${mobileMenuOpen ? "open" : ""}`}>
            <a href="#features">Features</a>
            <a href="#usecases">Use Cases</a>
            <a href="#pricing">Pricing</a>
            <a href="#docs">Docs</a>
          </nav>
          <div className="homeNavActions">
            <button className="btnGhost" onClick={() => onNavigate("login")}>
              Dashboard
            </button>
            <button className="btnPrimary homeCta" onClick={() => onNavigate("login")}>
              Get Started
            </button>
          </div>
          <button className="mobileMenuBtn" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
            {mobileMenuOpen ? "✕" : "☰"}
          </button>
        </div>
      </header>

      <section className="heroSection">
        <div className="heroBg">
          <div className="heroGlow" />
          <div className="heroGrid" />
        </div>
        <div className="heroContent">
          <div className="heroBadge">
            <span className="pulse" />
            Built for Bangladesh
          </div>
          <h1 className="heroTitle">
            Voice AI Agents
            <br />
            <span className="gradientText">for Developers</span>
          </h1>
          <p className="heroDescription">
            Build, deploy, and scale voice AI agents that speak fluent Bangla.
            Inbound calls, outbound campaigns, intelligent tool calling, and real-time orchestration.
          </p>
          <div className="heroActions">
            <button className="btnPrimary btnLg" onClick={() => onNavigate("login")}>
              Start Building Free →
            </button>
            <button className="btnGhost btnLg">
              Talk to Demo
            </button>
          </div>
          <div className="heroStats">
            <div className="heroStat">
              <span className="heroStatValue">10+</span>
              <span className="heroStatLabel">AI Providers</span>
            </div>
            <div className="heroStat">
              <span className="heroStatValue">&lt;500ms</span>
              <span className="heroStatLabel">Latency</span>
            </div>
            <div className="heroStat">
              <span className="heroStatValue">24/7</span>
              <span className="heroStatLabel">Availability</span>
            </div>
            <div className="heroStat">
              <span className="heroStatValue">100%</span>
              <span className="heroStatLabel">Bangla Support</span>
            </div>
          </div>
        </div>
        <div className="heroWave">
          {Array.from({ length: 40 }).map((_, i) => {
            const h = 12 + Math.sin(i * 0.3) * 30 + Math.random() * 20;
            return (
              <span
                key={i}
                className="heroWaveBar"
                style={{ height: `${h}px`, "--i": i, animationDelay: `${i * 0.05}s` }}
              />
            );
          })}
        </div>
      </section>

      <section className="logosSection">
        <p className="logosLabel">Trusted by teams building the future of voice AI</p>
        <div className="logosGrid">
          {["E-Commerce", "Courier", "Healthcare", "Education", "Banking", "Government"].map(name => (
            <div key={name} className="logoItem">{name}</div>
          ))}
        </div>
      </section>

      <section id="features" className="featuresSection">
        <div className="sectionHeader">
          <span className="sectionBadge">Features</span>
          <h2>Everything you need to build voice AI</h2>
          <p>From STT/LLM/TTS pipelines to phone numbers, tools, knowledge bases, and monitoring.</p>
        </div>
        <div className="featuresGrid">
          <FeatureCard
            icon="🎙"
            title="STT Pipeline"
            description="Deepgram, Gladia speech-to-text with Bangla language support and real-time transcription."
          />
          <FeatureCard
            icon="🧠"
            title="LLM Intelligence"
            description="OpenAI, Anthropic, Google models with tool calling, structured outputs, and conversation memory."
          />
          <FeatureCard
            icon="🗣"
            title="TTS Voices"
            description="ElevenLabs, PlayHT, Cartesia text-to-speech with natural multilingual voices."
          />
          <FeatureCard
            icon="📞"
            title="Phone Integration"
            description="Buy phone numbers via Twilio, handle inbound and outbound calls with AI agents."
          />
          <FeatureCard
            icon="⚙"
            title="Tool Calling"
            description="Connect your APIs as tools. Transfer calls, send SMS, DTMF, knowledge search."
          />
          <FeatureCard
            icon="📚"
            title="Knowledge Bases"
            description="Upload documents, build RAG pipelines, let agents answer from your data."
          />
          <FeatureCard
            icon="🧪"
            title="Simulations"
            description="Test agents with AI-powered callers. Define scenarios, evaluate outcomes."
          />
          <FeatureCard
            icon="📊"
            title="Monitoring"
            description="Set up monitors, notifiers, track issues. Automated alerts via email, Slack, webhook."
          />
          <FeatureCard
            icon="💰"
            title="Billing & Metering"
            description="Track usage by STT chars, LLM tokens, TTS chars, telephony minutes."
          />
        </div>
      </section>

      <section className="flowSection">
        <div className="sectionHeader">
          <span className="sectionBadge">How It Works</span>
          <h2>Three steps to your first voice agent</h2>
        </div>
        <div className="flowSteps">
          <FlowStep num="1" title="Configure Agent" desc="Choose your STT/LLM/TTS providers, set the system prompt, assign tools and knowledge bases." />
          <FlowStep num="2" title="Connect Phone" desc="Buy a phone number, assign it to your agent. Inbound calls connect automatically." />
          <FlowStep num="3" title="Go Live" desc="Make outbound calls, monitor transcripts, track usage, and iterate from the dashboard." />
        </div>
      </section>

      <section id="usecases" className="useCasesSection">
        <div className="sectionHeader">
          <span className="sectionBadge">Use Cases</span>
          <h2>Built for Bangladesh</h2>
          <p>Real-world voice AI applications for local businesses and services.</p>
        </div>
        <div className="useCasesGrid">
          <UseCaseCard
            title="E-Commerce Confirmation"
            desc="Automated order confirmation and delivery updates in Bangla."
            tags={["Inbound", "Outbound", "Bangla"]}
          />
          <UseCaseCard
            title="Courier Delivery"
            desc="Coordinate delivery schedules, confirm addresses, handle rescheduling."
            tags={["Outbound", "Tool Calling"]}
          />
          <UseCaseCard
            title="Clinic Reminders"
            desc="Appointment reminders, patient follow-ups, prescription notifications."
            tags={["Healthcare", "SMS"]}
          />
          <UseCaseCard
            title="Lead Qualification"
            desc="Qualify inbound leads, collect information, route to sales team."
            tags={["Inbound", "CRM"]}
          />
        </div>
      </section>

      <section id="pricing" className="pricingSection">
        <div className="sectionHeader">
          <span className="sectionBadge">Pricing</span>
          <h2>Simple, transparent pricing</h2>
          <p>Pay only for what you use. No hidden fees.</p>
        </div>
        <div className="pricingGrid">
          <PricingCard
            name="Free"
            price="৳0"
            period="/month"
            features={["100 calls/month", "1 agent", "Basic analytics", "Community support"]}
            cta="Start Free"
          />
          <PricingCard
            name="Pro"
            price="৳5,000"
            period="/month"
            features={["10,000 calls/month", "10 agents", "Full analytics", "Priority support", "Knowledge bases", "Simulations"]}
            cta="Upgrade"
            highlighted
          />
          <PricingCard
            name="Enterprise"
            price="Custom"
            period=""
            features={["Unlimited calls", "Unlimited agents", "Custom providers", "Dedicated support", "SLA guarantee", "On-premise option"]}
            cta="Contact Sales"
          />
        </div>
      </section>

      <section className="ctaSection">
        <h2>Ready to build your first voice agent?</h2>
        <p>Get started in minutes. No credit card required.</p>
        <button className="btnPrimary btnLg" onClick={() => onNavigate("login")}>
          Launch Dashboard →
        </button>
      </section>

      <footer className="homeFooter">
        <div className="footerGrid">
          <div>
            <h4>BVAI</h4>
            <p>Bangla Voice AI Platform</p>
          </div>
          <div>
            <h4>Product</h4>
            <p>Features</p>
            <p>Pricing</p>
            <p>Docs</p>
          </div>
          <div>
            <h4>Company</h4>
            <p>About</p>
            <p>Blog</p>
            <p>Contact</p>
          </div>
          <div>
            <h4>Legal</h4>
            <p>Privacy</p>
            <p>Terms</p>
          </div>
        </div>
        <div className="footerBottom">
          <p>© 2026 Bangla Voice AI. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, description }) {
  return (
    <div className="featureCard">
      <div className="featureIcon">{icon}</div>
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  );
}

function FlowStep({ num, title, desc }) {
  return (
    <div className="flowStep">
      <div className="flowStepNum">{num}</div>
      <h3>{title}</h3>
      <p>{desc}</p>
    </div>
  );
}

function UseCaseCard({ title, desc, tags }) {
  return (
    <div className="useCaseCard">
      <h3>{title}</h3>
      <p>{desc}</p>
      <div className="useCaseTags">
        {tags.map(t => <span key={t} className="tag">{t}</span>)}
      </div>
    </div>
  );
}

function PricingCard({ name, price, period, features, cta, highlighted }) {
  return (
    <div className={`pricingCard ${highlighted ? "highlighted" : ""}`}>
      <h3>{name}</h3>
      <div className="pricingPrice">
        <span>{price}</span>
        <span className="pricingPeriod">{period}</span>
      </div>
      <ul className="pricingFeatures">
        {features.map(f => <li key={f}>✓ {f}</li>)}
      </ul>
      <button className={`btn ${highlighted ? "btnPrimary" : "btnGhost"}`}>{cta}</button>
    </div>
  );
}
