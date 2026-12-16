/**
 * Ready-made letters for Kenyan businesses and schools. Text in [square brackets]
 * is a placeholder for the user to replace. Bodies use the rich text editor's
 * HTML subset (see rich-text.ts).
 */

export type LetterStarterCategory = "HR" | "Business" | "School";

export const LETTER_STARTER_CATEGORIES: LetterStarterCategory[] = ["HR", "Business", "School"];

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
    category: "HR",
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
  {
    id: "ke-confirmation-letter",
    category: "HR",
    name: "Confirmation after probation",
    description: "Confirms an employee as permanent after probation",
    title: "Confirmation - [Employee name]",
    folder: "HR",
    recipient: "[Employee full name]\n[Job title], Staff No. [number]",
    subject: "Confirmation of Employment",
    body: p(
      "Dear [Employee first name],",
      "We are pleased to inform you that you have successfully completed your probation period, and your employment as <strong>[Job title]</strong> is confirmed with effect from <strong>[Day Month Year]</strong>.",
      "All other terms of your contract remain the same. Your notice period is now [one month], as set out in your contract of service.",
      "Thank you for your contribution so far. We look forward to your continued growth with the company.",
      "Yours sincerely,",
    ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-salary-increment",
    category: "HR",
    name: "Salary increase",
    description: "New gross pay in KES and the date it starts",
    title: "Salary review - [Employee name]",
    folder: "HR",
    recipient: "[Employee full name]\n[Job title], Staff No. [number]",
    subject: "Salary Review",
    body: p(
      "Dear [Employee first name],",
      "Following the annual performance review, we are pleased to inform you that your gross monthly salary has been increased from KES [old amount] to <strong>KES [new amount]</strong>, with effect from <strong>[Day Month Year]</strong>.",
      "The new salary will be reflected in your [Month] payslip and remains subject to the usual statutory deductions. All other terms of your employment remain unchanged.",
      "Congratulations, and thank you for your hard work.",
      "Yours sincerely,",
    ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-promotion-letter",
    category: "HR",
    name: "Promotion letter",
    description: "New role, reporting line and pay",
    title: "Promotion - [Employee name]",
    folder: "HR",
    recipient: "[Employee full name]\n[Current job title], Staff No. [number]",
    subject: "Promotion to [New job title]",
    body:
      p(
        "Dear [Employee first name],",
        "We are delighted to inform you that you have been promoted to the position of <strong>[New job title]</strong> with effect from <strong>[Day Month Year]</strong>.",
      ) +
      ul(
        "<strong>Reporting to:</strong> [Manager's name and title]",
        "<strong>New gross salary:</strong> KES [amount] per month",
        "<strong>Other benefits:</strong> [e.g. airtime allowance, medical cover]",
      ) +
      p(
        "Your job description for the new role is attached. All other terms of your contract remain unchanged.",
        "Congratulations on this well-deserved promotion.",
        "Yours sincerely,",
      ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-leave-approval",
    category: "HR",
    name: "Leave approval",
    description: "Approves annual, sick, maternity or paternity leave",
    title: "Leave approval - [Employee name]",
    folder: "HR",
    recipient: "[Employee full name]\n[Job title], Staff No. [number]",
    subject: "Approval of [Annual] Leave",
    body: p(
      "Dear [Employee first name],",
      "Your application for <strong>[annual / maternity / paternity / sick] leave</strong> has been approved for <strong>[number] working days</strong>, from [Day Month Year] to [Day Month Year]. You are expected to resume duty on <strong>[Day Month Year]</strong>.",
      "After this leave, your remaining annual leave balance for [Year] will be [number] days. Please hand over your pending work to [colleague's name] before you leave.",
      "We wish you a restful break.",
      "Yours sincerely,",
    ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-warning-letter",
    category: "HR",
    name: "Warning letter",
    description: "Written warning that records the issue and next steps",
    title: "Warning - [Employee name]",
    folder: "HR",
    recipient: "[Employee full name]\n[Job title], Staff No. [number]",
    subject: "[First] Written Warning",
    body: p(
      "Dear [Employee first name],",
      "This letter is a <strong>[first] written warning</strong> about [describe the conduct, e.g. repeated lateness], which happened on [dates]. This was discussed with you at a meeting on [Day Month Year], where you were given a chance to explain.",
      "This conduct goes against [the company policy / clause __ of your contract]. You are expected to [describe the expected improvement] from now on.",
      "This warning will remain on your personnel file for [six] months. Any further breach during that time may lead to further disciplinary action under the Employment Act, 2007, up to and including termination.",
      "If you disagree with this warning, you may appeal in writing to [name / title] within [seven] days. Please sign the copy of this letter to confirm that you have received it.",
      "Yours sincerely,",
    ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-certificate-of-service",
    category: "HR",
    name: "Certificate of service",
    description: "The certificate every leaving employee is owed",
    title: "Certificate of service - [Employee name]",
    folder: "HR",
    recipient: "To Whom It May Concern",
    subject: "Certificate of Service: [Employee full name], ID No. [number]",
    body: p(
      "This is to certify that <strong>[Employee full name]</strong>, ID No. [number], was employed by [Company name] from <strong>[Day Month Year]</strong> to <strong>[Day Month Year]</strong>.",
      "During this period [he / she / they] worked as [Job title] in the [Department] department. [His / Her / Their] main duties were [brief list of duties].",
      "This certificate is issued in line with section 51 of the Employment Act, 2007.",
      "Yours faithfully,",
    ),
    signature_title: "Human Resources Manager",
  },
  {
    id: "ke-intro-letter",
    category: "Business",
    name: "Introduction letter",
    description: "Introduces your company and services to a new client",
    title: "Introduction - [Client name]",
    folder: "Business",
    recipient: "The [Procurement Manager]\n[Client company name]\nP.O. Box [00000]-[00100]\n[Town]",
    subject: "Introduction of [Your company name]",
    body:
      p(
        "Dear Sir / Madam,",
        "We would like to introduce [Your company name], a [type of business] based in [Town] that has served clients across Kenya since [year].",
        "We offer:",
      ) +
      ul("[Service or product one]", "[Service or product two]", "[Service or product three]") +
      p(
        "Our clients include [one or two well-known clients]. We are registered with KRA (PIN [P000000000X]) and [any relevant body, e.g. NCA / AGPO].",
        "We would welcome a chance to meet and discuss how we can support [Client company name]. Please find our company profile attached.",
        "Yours faithfully,",
      ),
    signature_title: "Managing Director",
  },
  {
    id: "ke-payment-demand",
    category: "Business",
    name: "Overdue payment reminder",
    description: "Firm but polite reminder for an unpaid invoice",
    title: "Payment reminder - [Client name]",
    folder: "Business",
    recipient: "The Accounts Department\n[Client company name]\nP.O. Box [00000]-[00100]\n[Town]",
    subject: "Overdue Payment: Invoice No. [number]",
    body: p(
      "Dear Sir / Madam,",
      "Our records show that invoice no. <strong>[number]</strong> dated [Day Month Year], for <strong>KES [amount]</strong>, was due for payment on [Day Month Year] and is still unpaid.",
      "Kindly settle the outstanding amount by <strong>[Day Month Year]</strong> via M-Pesa Paybill [number], Account [invoice number], or to [Bank name], Account No. [number].",
      "If you have already paid, please send us the payment details so we can update our records. If there is a problem with the invoice, please contact us on [phone number].",
      "Yours faithfully,",
    ),
    signature_title: "Accounts Manager",
  },
  {
    id: "ke-rfq-letter",
    category: "Business",
    name: "Request for quotation",
    description: "Asks suppliers to quote for goods or services",
    title: "Request for quotation - [Item]",
    folder: "Business",
    recipient: "[Supplier company name]\nP.O. Box [00000]-[00100]\n[Town]",
    subject: "Request for Quotation: [Goods / services]",
    body:
      p(
        "Dear Sir / Madam,",
        "[Company name] invites you to submit a quotation for the supply of the following:",
      ) +
      ul("[Item / service], quantity [number]", "[Item / service], quantity [number]") +
      p(
        "Prices should be in Kenya Shillings and show VAT separately. Please include delivery to [location], delivery time and payment terms, and attach a copy of your KRA PIN and tax compliance certificate.",
        "Quotations should reach us by <strong>[Day Month Year] at [time]</strong> by email to [email address] or in a sealed envelope at our office.",
        "Yours faithfully,",
      ),
    signature_title: "Procurement Officer",
  },
  {
    id: "ke-authority-letter",
    category: "Business",
    name: "Letter of authority",
    description: "Authorises someone to collect or act for the company",
    title: "Letter of authority - [Name]",
    folder: "Business",
    recipient: "[The Manager]\n[Organisation name]\n[Town]",
    subject: "Authority to [Collect Goods / Documents] on Our Behalf",
    body: p(
      "Dear Sir / Madam,",
      "This is to confirm that <strong>[Full name]</strong>, ID No. <strong>[number]</strong>, is authorised to [collect / sign for / submit] [describe the goods or documents] on behalf of [Company name].",
      "This authority is valid from [Day Month Year] to [Day Month Year]. Kindly give [him / her / them] the assistance needed.",
      "Yours faithfully,",
    ),
    signature_title: "Director",
  },
  {
    id: "ke-school-term-dates",
    category: "School",
    name: "Term dates circular",
    description: "Opening, half term and closing dates for parents",
    title: "Term dates - [Term] [Year]",
    folder: "School",
    recipient: "All Parents and Guardians",
    subject: "[Term One] [Year] Calendar",
    body:
      p("Dear Parent / Guardian,", "Please note the key dates for [Term One] [Year]:") +
      ul(
        "<strong>Opening day:</strong> [Day, Day Month Year], learners to report by [8.00 a.m.]",
        "<strong>Half term break:</strong> [Day Month] to [Day Month]",
        "<strong>Academic / prize-giving day:</strong> [Day Month Year]",
        "<strong>Closing day:</strong> [Day, Day Month Year] at [12.00 noon]",
      ) +
      p(
        "Fees for the term should be paid in full before opening day. Learners should report in full school uniform.",
        "Yours faithfully,",
      ),
    signature_title: "Principal",
  },
  {
    id: "ke-school-recommendation",
    category: "School",
    name: "Learner recommendation",
    description: "Recommends a learner for a school, college or scholarship",
    title: "Recommendation - [Learner name]",
    folder: "School",
    recipient: "To Whom It May Concern",
    subject: "Recommendation for [Learner full name]",
    body: p(
      "Dear Sir / Madam,",
      "I am pleased to recommend <strong>[Learner full name]</strong>, Adm. No. [number], who was a learner at [School name] from [Year] to [Year].",
      "[He / She / They] consistently performed well, particularly in [subjects], and served as [role, e.g. class prefect / club leader]. [Add one specific example of character or achievement.]",
      "I have no doubt that [he / she / they] will be an asset to your institution. Please contact me on [phone number] if you need more information.",
      "Yours faithfully,",
    ),
    signature_title: "Principal",
  },
  {
    id: "ke-school-clearance",
    category: "School",
    name: "Leaving / clearance letter",
    description: "Confirms a learner has cleared and left the school",
    title: "Clearance - [Learner name]",
    folder: "School",
    recipient: "To Whom It May Concern",
    subject: "Clearance of [Learner full name], Adm. No. [number]",
    body: p(
      "This is to confirm that <strong>[Learner full name]</strong>, UPI No. [number], was a learner at [School name] from [Year] to [Year], and left the school in [Grade / Form] on [Day Month Year].",
      "[He / She / They] has cleared with the school, with no fees balance and no school property outstanding. The learner's records have been released to the parent / guardian.",
      "We wish [him / her / them] well in [his / her / their] future studies.",
      "Yours faithfully,",
    ),
    signature_title: "Principal",
  },
];
