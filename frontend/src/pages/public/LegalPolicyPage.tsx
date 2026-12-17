import { Link } from 'react-router-dom';
import MarketingFooter from './MarketingFooter';
import PublicHeader from './PublicHeader';
import './marketing-pages.css';

type PolicyId = 'privacy' | 'terms' | 'refund' | 'disclaimer';
type PolicySection = { heading: string; paragraphs?: string[]; bullets?: string[] };
type Policy = { title: string; intro: string; sections: PolicySection[] };

const policies: Record<PolicyId, Policy> = {
  privacy: {
    title: 'Privacy Policy',
    intro: 'This policy explains how Renttrust handles information when you browse the website or use a tenant or landlord account.',
    sections: [
      { heading: 'Information we handle', paragraphs: ['Depending on the features you use, this may include account and contact details, profile and identity-verification submissions, property and tenancy records, documents you upload, payment and transaction references, and messages or support requests.', 'The service may also receive basic technical information such as browser, device, log and usage data needed to operate, secure and troubleshoot the platform.'] },
      { heading: 'How information is used', bullets: ['Create and manage accounts, listings, tenancies and portal features.', 'Support identity checks, security, payment records, customer support and service notifications.', 'Maintain, protect and improve Renttrust and meet applicable legal obligations.'] },
      { heading: 'When information is shared', paragraphs: ['Information may be shown to the landlord or tenant involved in a rental relationship where needed to provide the service. Renttrust may also use service providers for hosting, authentication, payment processing, communication and support. Those providers receive information needed for their service. Information may be disclosed where required by law or to protect users and the platform. Renttrust does not sell personal information as a business model.'] },
      { heading: 'Retention and your choices', paragraphs: ['Information is retained for as long as needed to provide the service, maintain records, resolve disputes and meet legal requirements. You can contact Renttrust to request access, correction or deletion of account information. Some records may need to be retained where required for legal, security or financial recordkeeping purposes.'] },
      { heading: 'Security and external services', paragraphs: ['Renttrust uses reasonable safeguards to protect information, but no internet service can guarantee absolute security. External payment, login and communication services may be governed by their own privacy notices and terms.'] },
      { heading: 'Contact', paragraphs: ['For privacy questions or requests, use the contact details in the website footer.'] },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    intro: 'These terms apply when you access Renttrust or use its tenant, landlord or public website features.',
    sections: [
      { heading: 'Accounts and responsibilities', bullets: ['Provide accurate account and listing information and keep your sign-in details secure.', 'Use only accounts and information you are authorized to access.', 'Tell Renttrust promptly if you suspect unauthorized access or incorrect account activity.'] },
      { heading: 'Listings and rental arrangements', paragraphs: ['Property details, room availability, rent and other listing information may be supplied or updated by landlords. Users should confirm important details with the other party before making a decision or payment. Any rental agreement is between the parties who enter it; Renttrust provides tools to support the rental relationship and does not replace that agreement.'] },
      { heading: 'Payments and refunds', paragraphs: ['Payment options, charges and any applicable conditions are shown in the relevant portal or at checkout. Keep payment confirmations and transaction references. Refund requests are reviewed under the Refund Policy; submitting a request does not guarantee approval or an immediate transfer.'] },
      { heading: 'Acceptable use', bullets: ['Do not submit misleading, unlawful or infringing content.', 'Do not interfere with platform security, availability or another user’s account.', 'Do not misuse documents, contact details or other information made available through a rental relationship.'] },
      { heading: 'Service availability and changes', paragraphs: ['Features may change, be temporarily unavailable or require maintenance. Renttrust may restrict access when needed to protect users, comply with law or address misuse. These terms may be updated; the latest version will be posted on this page.'] },
      { heading: 'Contact', paragraphs: ['Questions about these terms can be sent using the contact details in the website footer.'] },
    ],
  },
  refund: {
    title: 'Refund Policy',
    intro: 'This policy describes how refund requests are reviewed in Renttrust. A request is reviewed individually and is not automatically approved.',
    sections: [
      { heading: 'What this policy covers', paragraphs: ['This process applies to payments collected through Renttrust where a refund can be reviewed by the platform. Rent, deposits or other amounts paid directly to a landlord are generally handled between the tenant and landlord under their rental agreement; contact the landlord for those requests.'] },
      { heading: 'How to request a refund', bullets: ['Contact Renttrust using the details in the website footer and include the account email, transaction or payment reference, amount and reason for the request.', 'Keep the payment confirmation and any relevant cancellation or duplicate-payment evidence available.', 'Renttrust may ask for additional details needed to verify the payment and the request.'] },
      { heading: 'Review and decision', paragraphs: ['Once received and verified, a request may be recorded as pending for review by an authorized Renttrust administrator. The request can be approved or rejected after review. Renttrust may decline a request where the payment cannot be verified or the circumstances do not support a refund. The decision and any next steps will be communicated through the available support channel.'] },
      { heading: 'If approved', paragraphs: ['Approval in the portal records the decision; it does not itself transfer money. Where a refund is due, Renttrust or its payment provider will advise how it will be issued. Processing time depends on the payment provider and receiving bank. Any rights that cannot be limited under applicable law remain unaffected.'] },
    ],
  },
  disclaimer: {
    title: 'Disclaimer',
    intro: 'Renttrust provides online tools for rental discovery, property management and communication. Please read this information before relying on content or platform records.',
    sections: [
      { heading: 'Listings and information', paragraphs: ['Listings, photos, availability, pricing, ratings and other property or profile details may be provided by users and can change. Renttrust does not guarantee that every listing is complete, current or suitable for a particular person. Confirm important information directly with the relevant landlord or tenant before acting.'] },
      { heading: 'No guarantee of outcome', paragraphs: ['Verification, trust scores, reviews and platform records are informational signals only. They are not guarantees of identity, conduct, payment, property condition or future performance.'] },
      { heading: 'External services', paragraphs: ['Payment, messaging, map, login and other external services may be subject to separate terms and availability. Renttrust is not responsible for the operation of third-party services.'] },
      { heading: 'Use your judgment', paragraphs: ['Nothing on this website is legal, financial or professional advice. Users are responsible for reviewing agreements, checking property details and making decisions appropriate to their circumstances.'] },
      { heading: 'Contact', paragraphs: ['If you find an issue with information on the platform, please contact Renttrust using the website footer details.'] },
    ],
  },
};

export default function LegalPolicyPage({ policyId }: { policyId: PolicyId }) {
  const policy = policies[policyId];
  return <main className="landing-shell marketing-page legal-page">
    <PublicHeader />
    <section className="legal-hero"><div className="landing-container"><div className="marketing-eyebrow dark-eyebrow"><span /> RENTTRUST INFORMATION</div><h1>{policy.title}</h1><p>{policy.intro}</p><small>Last updated: 17 December 2026</small></div></section>
    <article className="landing-container legal-content">
      {policy.sections.map((section) => <section key={section.heading}><h2>{section.heading}</h2>{section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}{section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}</section>)}
      {policyId === 'refund' && <aside className="legal-contact-card"><div><h2>Need help with a refund?</h2><p>Contact the support team and include your payment reference so the request can be checked.</p></div><Link className="landing-button" to="/#contact">Contact Renttrust <span>↗</span></Link></aside>}
      <p className="legal-note">These website policies are general information and do not replace advice from a qualified legal professional. Please have them reviewed for your business and applicable local requirements.</p>
    </article>
    <MarketingFooter />
  </main>;
}
