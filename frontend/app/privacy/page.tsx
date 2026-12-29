import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LegalPage, Section } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy policy · WandrAI',
  description: 'What WandrAI collects, why, who it is shared with, and how to delete it.',
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="29 December 2026"
      intro={
        <p>
          WandrAI helps you and your group plan trips. To do that we keep your account, the trips you plan and
          what you add to them. This page explains what we collect, why, who else handles it, and how to delete it.
          We don&apos;t sell your data and we don&apos;t show ads.
        </p>
      }
    >
      <Section title="What we collect">
        <ul>
          <li><strong>Account:</strong> your name, email address, password (stored only as a secure hash), and if you add them, a phone number and profile photo.</li>
          <li><strong>Hometown:</strong> the place you enter. If you verify it, we read your phone&apos;s location or the location in a photo taken at home, check it against your hometown, and keep only the result (verified or not), never the picture or the location.</li>
          <li><strong>Trips:</strong> destinations, dates, budget, the group&apos;s questionnaire answers, generated plans, expenses, polls, packing lists, invitations and messages you send to the trip assistant.</li>
          <li><strong>Files and photos you upload to a trip:</strong> stored as you upload them. Photos can contain the place and time they were taken; other members of the trip can see and download them.</li>
          <li><strong>Passport stamps:</strong> when you add a stamp we read where and when the photo was taken, save that place and date, and store a copy of the photo with its location and camera details removed.</li>
          <li><strong>Sign-ins:</strong> for each signed-in device, its browser or app name, IP address and when it signed in, so you can see and sign out devices in Settings.</li>
          <li><strong>Technical logs:</strong> our servers log requests and errors (including IP address) to keep the service running and secure.</li>
        </ul>
      </Section>

      <Section title="Why we use it">
        <ul>
          <li>To run your account and the trips you plan, and to share a trip with the people you invite.</li>
          <li>To generate and adjust plans, answer questions about your trip, and show weather, maps, places, distances and currency conversions.</li>
          <li>To send emails you need: email verification, password resets, trip invitations and questionnaire reminders.</li>
          <li>To keep WandrAI secure: preventing abuse, investigating errors and protecting accounts.</li>
        </ul>
        <p>We use your data only for these purposes, with your consent when you sign up and as needed to provide the service you asked for.</p>
      </Section>

      <Section title="Who can see your trips">
        <p>
          Trips are private. Only people you invite can see a trip and what is in it. A trip becomes visible to others
          only when you choose to: a share link you create (anyone with the link can view it until you turn it off),
          a trip you publish to Explore (anyone signed in can see and copy the plan), or a passport share link.
        </p>
      </Section>

      <Section title="Services that process data for us">
        <p>We use these providers to run WandrAI. Each receives only what it needs for its job.</p>
        <ul>
          <li><strong>Vercel</strong> (website hosting) and <strong>Render</strong> (app servers).</li>
          <li><strong>MongoDB Atlas</strong> (database) and <strong>Backblaze B2</strong> (file and photo storage).</li>
          <li><strong>Resend</strong> (sending email).</li>
          <li><strong>NVIDIA</strong> (the AI model): trip details, the group&apos;s answers and your assistant messages are sent to generate plans and replies.</li>
          <li><strong>OpenStreetMap services</strong> (Nominatim, Overpass, OSRM and map tiles): place names and addresses for maps, place search and distances. Map tiles load directly in your browser from OpenStreetMap.</li>
          <li><strong>OpenWeather</strong> (forecasts), <strong>ExchangeRate-API</strong> (currency rates) and <strong>Wikipedia / Wikimedia Commons</strong> (place photos): only destination and place names are sent.</li>
          <li><strong>Cloudflare</strong> (domain name service).</li>
          <li><strong>Google</strong> (only if you choose “Continue with Google”): Google confirms who you are and shares your name, email address and profile photo with us. Our own sign-in service at auth.dhiranreddy.cyou passes that on to WandrAI.</li>
          <li><strong>Sentry</strong> (error reports): when something breaks, the error, the page address and your browser or device type are sent so we can fix it. Cookies, passwords, form contents and tokens are removed first.</li>
          <li><strong>Vercel Web Analytics</strong> (visit counts): which page was opened, the referring site, and your country, browser and device type. It uses no cookies and does not identify you; share and invite links are recorded without their codes.</li>
        </ul>
        <p>Some of these providers store or process data outside India, including in the United States.</p>
      </Section>

      <Section title="Cookies and local storage">
        <p>
          We use only the cookies needed to keep you signed in and to protect forms against cross-site requests. We
          also keep a copy of your basic profile in your browser&apos;s local storage so pages load faster. There are no
          advertising or tracking cookies. Visit counts come from Vercel Web Analytics, which sets no cookies.
        </p>
      </Section>

      <Section title="How long we keep it">
        <ul>
          <li>Your account and trips are kept until you delete them or delete your account.</li>
          <li>A signed-in device is forgotten when you sign it out, or 30 days after it was last used.</li>
          <li>Server logs are kept for a short time for security and debugging, then discarded.</li>
        </ul>
      </Section>

      <Section title="Deleting your data">
        <p>
          You can delete a trip, a file, a photo or a stamp at any time. To delete everything, go to{' '}
          <Link href="/settings" className="font-medium text-signal hover:underline">Settings</Link> and choose
          Delete account. That deletes your account, the trips you own (for everyone in them), your passport,
          Explore posts and assistant chats, and signs out every device. On trips other people own you are shown as
          &ldquo;Former member&rdquo;; expenses you added there stay so the group&apos;s totals still add up.
        </p>
        <p>Copies in our providers&apos; backups are removed as those backups expire.</p>
      </Section>

      <Section title="Your rights">
        <p>
          You can ask to see, correct or delete your personal data, withdraw your consent (by deleting your
          account), or raise a concern about how we handle it. Write to{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-signal hover:underline">{CONTACT_EMAIL}</a>{' '}
          and we&apos;ll reply within 30 days. If you&apos;re not satisfied, you can complain to the Data Protection Board
          of India or the data protection authority where you live.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Connections are encrypted, passwords are hashed, files are kept in private storage and served only to
          people with access to the trip, and every device sign-in can be revoked. No service is perfectly secure; if
          a breach affects your data we will tell you and the authorities as the law requires.
        </p>
      </Section>

      <Section title="Children">
        <p>WandrAI is for people aged 18 and over. We don&apos;t knowingly collect data from children; if you believe a child has an account, contact us and we&apos;ll delete it.</p>
      </Section>

      <Section title="Changes to this policy">
        <p>If we change how we handle your data, we&apos;ll update this page and its date, and tell you by email or in the app before a significant change takes effect.</p>
      </Section>
    </LegalPage>
  );
}
