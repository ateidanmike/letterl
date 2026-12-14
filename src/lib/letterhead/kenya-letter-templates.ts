/**
 * Ready-made letters for Kenyan businesses and schools. Text in [square brackets]
 * is a placeholder for the user to replace. Bodies use the rich text editor's
 * HTML subset (see rich-text.ts).
 */

export type LetterStarterCategory = "Business" | "School";

export type LetterStarter = {
  id: string;
  category: LetterStarterCategory;
  name: string;
  description: string;
  title: string;
  folder: string;
  recipient: string;
  subject: string;
  body: string;
  signature_title: string;
};

const p = (...paragraphs: string[]) => paragraphs.map((text) => `<p>${text}</p>`).join("");
const ul = (...items: string[]) => `<ul>${items.map((item) => `<li>${item}</li>`).join("")}</ul>`;

export const KENYA_LETTER_STARTERS: LetterStarter[] = [
  {
    id: "ke-offer-letter",
    category: "Business",
    name: "Offer of employment",
    description: "Salary in KES, probation, leave and statutory deductions",
    title: "Offer letter - [Candidate name]",
    folder: "HR",
    recipient: "[Candidate full name]\nP.O. Box [00000]-[00100]\n[Town]",
    subject: "Offer of Employment as [Job title]",
    body:
      p(
        "Dear [Candidate first name],",
        "Following your recent interview, we are pleased to offer you employment as <strong>[Job title]</strong> in the [Department] department, on the terms set out below.",
      ) +
      ul(
        "<strong>Start date:</strong> [Day Month Year]",
        "<strong>Place of work:</strong> [Town / office]",
        "<strong>Reporting to:</strong> [Manager's name and title]",
        "<strong>Gross salary:</strong> KES [amount] per month, paid by the last working day of each month",
        "<strong>Probation:</strong> [three] months, during which either party may end the contract with seven days' notice",
        "<strong>Working hours:</strong> [Monday to Friday, 8.00 a.m. to 5.00 p.m.]",
        "<strong>Annual leave:</strong> [21] working days for each completed year of service",
        "<strong>Notice after probation:</strong> [one month] in writing, or pay in lieu of notice",
      ) +
      p(
        "Your salary is subject to the statutory deductions required by Kenyan law, including PAYE, NSSF, SHIF and the Affordable Housing Levy. Your employment will be governed by the Employment Act, 2007 and the company's policies, and a full contract of service will be issued on your first day.",
        "Please bring your national ID, KRA PIN certificate, NSSF and SHA numbers, academic certificates and a certificate of good conduct on your first day.",
        "To accept this offer, please sign and return a copy of this letter by [Day Month Year]. We look forward to welcoming you to the team.",
        "Yours sincerely,",
      ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-school-admission",
    category: "School",
    name: "School admission letter",
    description: "Admission to a grade or form, reporting date and requirements",
    title: "Admission letter - [Learner name]",
    folder: "School",
    recipient: "The Parent / Guardian of [Learner full name]\nP.O. Box [00000]-[00100]\n[Town]",
    subject: "Admission of [Learner full name] to [Grade / Form]",
    body:
      p(
        "Dear Parent / Guardian,",
        "We are pleased to inform you that <strong>[Learner full name]</strong> has been admitted to <strong>[Grade / Form]</strong> at [School name] for the [Year] academic year. Admission number: <strong>[Adm. No.]</strong>.",
        "The learner should report on <strong>[Day, Day Month Year] at [8.00 a.m.]</strong> with the following:",
      ) +
      ul(
        "This admission letter and a copy of the birth certificate",
        "The learner's UPI / NEMIS number and previous school leaving certificate",
        "Two recent passport-size photographs",
        "Full school uniform as listed in the attached requirements",
        "Proof of payment of first-term fees",
      ) +
      p(
        "Fees for Term One are <strong>KES [amount]</strong>, payable to [Bank name], [Branch], Account No. [number], or via M-Pesa Paybill <strong>[number]</strong> using the learner's admission number as the account number. Cash is not accepted at the school.",
        "Congratulations, and welcome to the [School name] family.",
        "Yours faithfully,",
      ),
    signature_title: "Principal",
  },
  {
    id: "ke-school-fee-reminder",
    category: "School",
    name: "Fee balance reminder",
    description: "Polite reminder to parents about an outstanding fee balance",
    title: "Fee reminder - [Learner name]",
    folder: "School",
    recipient: "The Parent / Guardian of [Learner full name]\n[Grade / Form], Adm. No. [number]",
    subject: "Outstanding School Fees for Term [One], [Year]",
    body:
      p(
        "Dear Parent / Guardian,",
        "Our records show an outstanding fee balance of <strong>KES [amount]</strong> for [Learner full name] for Term [One], [Year].",
        "Kindly clear the balance by <strong>[Day Month Year]</strong> through any of the following:",
      ) +
      ul(
        "M-Pesa Paybill <strong>[number]</strong>, Account: [Adm. No.]",
        "[Bank name], [Branch], Account No. [number]",
      ) +
      p(
        "If you have already paid, please share the M-Pesa or bank slip with the accounts office so we can update our records. If you would like to agree on a payment plan, please contact the bursar on [phone number].",
        "Thank you for your continued support.",
        "Yours faithfully,",
      ),
    signature_title: "Bursar",
  },
  {
    id: "ke-school-parents-meeting",
    category: "School",
    name: "Parents' meeting notice",
    description: "Invites parents to an academic day or AGM",
    title: "Parents' meeting - [Date]",
    folder: "School",
    recipient: "All Parents and Guardians\n[Grade / Form]",
    subject: "Invitation to the [Term One] Parents' Meeting and Academic Day",
    body:
      p(
        "Dear Parent / Guardian,",
        "You are invited to the [Term One] parents' meeting and academic day, to be held on <strong>[Day, Day Month Year]</strong> from <strong>[9.00 a.m.]</strong> at the school [hall / grounds].",
        "The agenda will be:",
      ) +
      ul(
        "Opening prayer and welcome remarks",
        "Report on academic performance and CBC / national examinations",
        "Financial report and fees update",
        "Development projects",
        "Any other business",
      ) +
      p(
        "You will also have time to meet your child's class teacher and collect the report form. Kindly confirm your attendance with the class teacher by [Day Month Year].",
        "We look forward to seeing you.",
        "Yours faithfully,",
      ),
    signature_title: "Principal",
  },
];
