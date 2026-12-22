import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTACT_EMAIL, LegalPage, Section } from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Terms of use · WandrAI',
  description: 'The rules for using WandrAI.',
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of use"
      updated="22 December 2026"
      intro={
        <p>
          These terms are the agreement between you and WandrAI when you use the website or app. By creating an
          account you accept them and our{' '}
          <Link href="/privacy" className="font-medium text-signal hover:underline">privacy policy</Link>. If you
          don&apos;t agree, please don&apos;t use WandrAI.
        </p>
      }
    >
      <Section title="Your account">
        <ul>
          <li>You must be 18 or older and give accurate details when you sign up.</li>
          <li>Keep your password private. You&apos;re responsible for what happens in your account; tell us straight away if you think someone else has used it.</li>
          <li>You can delete your account at any time in Settings.</li>
        </ul>
      </Section>

      <Section title="Plans are suggestions, not bookings">
        <p>
          Plans, prices, opening hours, distances, weather and assistant replies are generated automatically, partly
          by AI, from public data. They can be out of date or wrong: a place may be closed, a dish may not suit your
          diet, a price may have changed. Check anything important, such as opening times, dietary needs, visas,
          safety advice and costs, with the venue or an official source before you rely on it.
        </p>
        <p>WandrAI doesn&apos;t book or sell travel. Any booking you make is between you and that provider.</p>
      </Section>

      <Section title="Group expenses">
        <p>
          Expense splitting and currency conversion are a record-keeping aid. Amounts depend on what members enter
          and on exchange rates that change. WandrAI doesn&apos;t move money and isn&apos;t responsible for settling debts
          between members.
        </p>
      </Section>

      <Section title="What you add">
        <p>
          You keep ownership of the trips, files, photos and text you add. You give WandrAI permission to store and
          process them to run the service, and to show them to the people you share a trip with. If you publish a
          trip to Explore, other users may view and copy its plan; you can unpublish it at any time.
        </p>
        <p>Only upload content you have the right to share, and don&apos;t upload other people&apos;s personal documents without their permission.</p>
      </Section>

      <Section title="Fair use">
        <p>Don&apos;t use WandrAI to:</p>
        <ul>
          <li>break the law or infringe anyone&apos;s rights;</li>
          <li>harass people, or publish content that is hateful, sexual, violent or misleading;</li>
          <li>send spam or unwanted invitations;</li>
          <li>access accounts or data that aren&apos;t yours, probe or disrupt the service, or scrape it automatically.</li>
        </ul>
        <p>We may remove content or suspend accounts that break these rules.</p>
      </Section>

      <Section title="Availability and changes">
        <p>
          WandrAI is provided free of charge and as it is. We work to keep it running but can&apos;t promise it will
          always be available or error-free, and we may change, limit or stop features. If we plan to shut the
          service down we&apos;ll give you notice so you can save what you need.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          To the extent the law allows, WandrAI isn&apos;t liable for indirect losses, or for losses from relying on
          generated plans, third-party information or bookings made with other providers. Nothing in these terms
          limits rights you have under consumer protection law that can&apos;t be excluded.
        </p>
      </Section>

      <Section title="Changes to these terms">
        <p>We may update these terms. We&apos;ll change the date above and tell you before a significant change takes effect. Using WandrAI after that means you accept the new terms.</p>
      </Section>

      <Section title="Law and disputes">
        <p>
          These terms are governed by the laws of India. If you have a problem, write to{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-signal hover:underline">{CONTACT_EMAIL}</a>{' '}
          first and we&apos;ll try to resolve it.
        </p>
      </Section>
    </LegalPage>
  );
}
