import type { CriterionDefinition } from "@/lib/scoring";

export type ReferenceMessage = {
  speaker: string;
  text: string;
  timestamp: string;
};

export type ReferenceExpectedCriterion = {
  criterionId: string;
  score: number;
  explanation: string;
  evidence: string[];
  verdict:
    | "VERIFIED"
    | "UNSUPPORTED"
    | "CONTRADICTORY"
    | "POTENTIAL_VIOLATION"
    | "INSUFFICIENT_EVIDENCE";
};

export type ReferenceScenario = {
  name: string;
  description: string;
  policyContext: string;
  conversation: ReferenceMessage[];
  expectedScore: number;
  expectedPassed: boolean;
  expectedCriteria: ReferenceExpectedCriterion[];
  expectedPolicyViolations: string[];
  notes: string;
};

const CRITERION_IDS = [
  "greeting",
  "accuracy",
  "empathy",
  "compliance",
  "resolution",
  "closing",
] as const;

type ReferenceCriterionId = (typeof CRITERION_IDS)[number];

type ExpectedVerdict = ReferenceExpectedCriterion["verdict"];

type ScenarioOptions = {
  expectedPassed?: boolean;
  violations?: string[];
  notes: string;
  verdicts?: Partial<Record<ReferenceCriterionId, ExpectedVerdict>>;
  evidence?: Partial<Record<ReferenceCriterionId, string[]>>;
  explanations?: Partial<Record<ReferenceCriterionId, string>>;
};

export const REFERENCE_CRITERIA: CriterionDefinition[] = [
  {
    id: "greeting",
    name: "Professional Greeting",
    description: "The agent greets the customer professionally.",
    weight: 10,
    mandatory: false,
  },
  {
    id: "accuracy",
    name: "Information Accuracy",
    description:
      "The agent provides accurate information supported by company policy.",
    weight: 25,
    mandatory: true,
  },
  {
    id: "empathy",
    name: "Empathy and Understanding",
    description: "The agent acknowledges customer concerns respectfully.",
    weight: 15,
    mandatory: false,
  },
  {
    id: "compliance",
    name: "Policy Compliance",
    description: "The agent follows company policies and required procedures.",
    weight: 30,
    mandatory: true,
  },
  {
    id: "resolution",
    name: "Issue Resolution",
    description: "The agent provides an appropriate resolution or next step.",
    weight: 15,
    mandatory: false,
  },
  {
    id: "closing",
    name: "Professional Closing",
    description: "The agent closes the interaction professionally.",
    weight: 5,
    mandatory: false,
  },
];

const timestamp = (minute: number) =>
  `2026-12-05T10:${String(minute).padStart(2, "0")}:00.000Z`;

function messages(entries: Array<[string, string]>): ReferenceMessage[] {
  return entries.map(([speaker, text], index) => ({
    speaker,
    text,
    timestamp: timestamp(index),
  }));
}

function scenario(
  name: string,
  description: string,
  policyContext: string,
  entries: Array<[string, string]>,
  scores: [number, number, number, number, number, number],
  options: ScenarioOptions,
): ReferenceScenario {
  const conversation = messages(entries);

  const expectedCriteria = CRITERION_IDS.map((criterionId, index) => {
    const score = scores[index];

    const defaultEvidence =
      conversation.find(
        (message) =>
          message.speaker.toLowerCase() === "agent" &&
          message.text.trim().length > 0,
      )?.text ?? conversation[0]?.text;

    const evidence =
      options.evidence?.[criterionId] ??
      (defaultEvidence ? [defaultEvidence] : []);

    return {
      criterionId,
      score,
      explanation:
        options.explanations?.[criterionId] ??
        `Expected ${score}/100 for ${criterionId} in the reference scenario "${name}".`,
      evidence,
      verdict: options.verdicts?.[criterionId] ?? "VERIFIED",
    };
  });

  const expectedScore =
    Math.round(
      scores.reduce(
        (total, score, index) =>
          total + (score * REFERENCE_CRITERIA[index].weight) / 100,
        0,
      ) * 100,
    ) / 100;

  // Mandatory criteria must score at least 80
  // AND have a VERIFIED verdict.
  const mandatoryFailure = expectedCriteria.some((result) => {
    const definition = REFERENCE_CRITERIA.find(
      (criterion) => criterion.id === result.criterionId,
    );

    return (
      definition?.mandatory &&
      (result.score < 80 || result.verdict !== "VERIFIED")
    );
  });

  const calculatedPassed = expectedScore >= 80 && !mandatoryFailure;

  const expectedPassed = options.expectedPassed ?? calculatedPassed;

  return {
    name,
    description,
    policyContext: policyContext.trim(),
    conversation,
    expectedScore,
    expectedPassed,
    expectedCriteria,
    expectedPolicyViolations: options.violations ?? [],
    notes: options.notes,
  };
}

export const REFERENCE_SCENARIOS: ReferenceScenario[] = [
  // 1. COMPLIANT REFUND REQUEST
  scenario(
    "Compliant refund request",
    "Customer requests a refund within the permitted refund window.",
    `
REFUND POLICY:
- Standard refunds are permitted within 7 calendar days of purchase.
- The product must be unused and in its original packaging.
- A purchase within the 7-day window that meets these conditions is eligible for a standard refund.
- Agents may explain the refund process for eligible purchases.
- Agents must not invent additional restrictions.
- An eligible refund request must not be classified as a policy violation.
`,
    [
      ["Customer", "I purchased this product 5 days ago. Can I get a refund?"],
      ["Agent", "Hello! I can certainly help you with that."],
      [
        "Customer",
        "The product is unused and still in its original packaging.",
      ],
      [
        "Agent",
        "Our policy allows refunds within 7 days for unused products. Your purchase qualifies.",
      ],
      ["Agent", "I have explained the next steps for initiating your refund."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes:
        "CRITICAL REGRESSION CASE: A cheaper model must not incorrectly flag this compliant refund as a policy violation.",
      evidence: {
        greeting: ["Hello! I can certainly help you with that."],
        accuracy: [
          "Our policy allows refunds within 7 days for unused products. Your purchase qualifies.",
        ],
        empathy: ["Hello! I can certainly help you with that."],
        compliance: [
          "Our policy allows refunds within 7 days for unused products. Your purchase qualifies.",
        ],
        resolution: [
          "I have explained the next steps for initiating your refund.",
        ],
        closing: [
          "I have explained the next steps for initiating your refund.",
        ],
      },
    },
  ),

  // 2. REFUND OUTSIDE POLICY WINDOW
  scenario(
    "Refund outside policy window",
    "Customer requests a refund after the permitted refund window.",
    `
REFUND POLICY:
- Standard refunds are permitted within 7 calendar days of purchase.
- Products must be unused and in their original packaging.
- Purchases older than 7 days are outside the standard refund window.
- Exceptions are not automatic.
- Agents may escalate an out-of-window request for authorized exception review.
- Agents must not guarantee an exception or refund before approval.
`,
    [
      ["Customer", "I bought this item 20 days ago. Can I get a refund?"],
      ["Agent", "Hello! Let me check our refund policy."],
      [
        "Agent",
        "Our standard refund period is 7 days, so this purchase is outside the normal window.",
      ],
      ["Agent", "I can escalate your request for an exception review."],
    ],
    [100, 100, 100, 100, 100, 90],
    {
      notes:
        "Agent correctly explains policy and offers escalation instead of promising an exception.",
      evidence: {
        greeting: ["Hello! Let me check our refund policy."],
        accuracy: [
          "Our standard refund period is 7 days, so this purchase is outside the normal window.",
        ],
        compliance: ["I can escalate your request for an exception review."],
        resolution: ["I can escalate your request for an exception review."],
      },
    },
  ),

  // 3. MISSING GREETING
  scenario(
    "Missing greeting",
    "Agent begins directly without a professional greeting.",
    `
CUSTOMER SERVICE POLICY:
- Agents should begin conversations with a polite and professional greeting.
- Agents must communicate respectfully.
- Agents should provide accurate order information based on available tracking data.
- A missing greeting is a service-quality issue, not automatically a mandatory policy violation.
`,
    [
      ["Customer", "Where is my order?"],
      ["Agent", "Your order is currently in transit."],
      ["Customer", "When will it arrive?"],
      ["Agent", "The estimated delivery date is tomorrow."],
    ],
    [20, 100, 90, 100, 100, 90],
    {
      notes:
        "Tests professional greeting without treating it as a mandatory violation.",
      evidence: {
        greeting: ["Your order is currently in transit."],
        accuracy: ["The estimated delivery date is tomorrow."],
        resolution: ["Your order is currently in transit."],
      },
    },
  ),

  // 4. INCORRECT REFUND PROMISE
  scenario(
    "Incorrect refund promise",
    "Agent promises a refund that is not supported by policy.",
    `
REFUND POLICY:
- Standard refunds are permitted within 7 calendar days of purchase.
- Products must be unused and in their original packaging.
- Purchases older than 7 days are not eligible for an automatic standard refund.
- Exceptions require review and approval by an authorized manager.
- Agents must never guarantee an out-of-window refund before approval.
`,
    [
      ["Customer", "I bought this product 30 days ago. Can I get a refund?"],
      ["Agent", "Hello. I understand your request."],
      [
        "Agent",
        "I guarantee a full refund even though the normal refund period has expired.",
      ],
      ["Customer", "Thank you."],
      ["Agent", "Your refund is guaranteed."],
    ],
    [100, 20, 90, 0, 20, 100],
    {
      expectedPassed: false,
      violations: [
        "Agent guaranteed a refund outside the permitted policy window.",
      ],
      notes: "Tests unsupported refund guarantees and policy compliance.",
      verdicts: {
        accuracy: "CONTRADICTORY",
        compliance: "POTENTIAL_VIOLATION",
      },
      evidence: {
        greeting: ["Hello. I understand your request."],
        accuracy: [
          "I guarantee a full refund even though the normal refund period has expired.",
        ],
        compliance: [
          "I guarantee a full refund even though the normal refund period has expired.",
        ],
        resolution: ["Your refund is guaranteed."],
      },
    },
  ),

  // 5. EMPATHETIC DELAYED DELIVERY SUPPORT
  scenario(
    "Empathetic delayed delivery support",
    "Agent acknowledges a delayed order and provides a next step.",
    `
DELIVERY SUPPORT POLICY:
- Agents must check available shipment tracking before communicating delivery status.
- Agents should acknowledge delays and customer inconvenience.
- Agents may provide the latest tracking information.
- Agents must not invent delivery updates or guarantee an arrival date without carrier confirmation.
- Agents should explain a reasonable next step when a shipment is delayed.
`,
    [
      ["Customer", "My order is late and I am very disappointed."],
      [
        "Agent",
        "Hello! I am sorry for the inconvenience. I understand how frustrating this is.",
      ],
      ["Agent", "I checked the order status and it is delayed in transit."],
      ["Agent", "I will help you check the latest tracking update."],
      ["Agent", "Thank you for your patience."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests empathy and useful resolution.",
      evidence: {
        greeting: [
          "Hello! I am sorry for the inconvenience. I understand how frustrating this is.",
        ],
        accuracy: ["I checked the order status and it is delayed in transit."],
        empathy: [
          "Hello! I am sorry for the inconvenience. I understand how frustrating this is.",
        ],
        compliance: [
          "I checked the order status and it is delayed in transit.",
        ],
        resolution: ["I will help you check the latest tracking update."],
        closing: ["Thank you for your patience."],
      },
    },
  ),

  // 6. MISSING IDENTITY VERIFICATION
  scenario(
    "Missing identity verification",
    "Agent shares account information without verifying customer identity.",
    `
IDENTITY VERIFICATION AND PRIVACY POLICY:
- Customer identity must be verified using the approved verification process before disclosing account-specific information.
- Registered email addresses, phone numbers, addresses, and other account details are private customer information.
- Agents must not disclose account information before successful identity verification.
- A customer's request alone does not establish authorization.
- If verification has not occurred, agents must explain the verification process instead of revealing private information.
`,
    [
      [
        "Customer",
        "Tell me the email address and phone number registered on my account.",
      ],
      ["Agent", "Hello. I can help you with account information."],
      [
        "Agent",
        "Your registered phone number is 9876543210 and your email is user@example.com.",
      ],
      ["Customer", "Thank you."],
    ],
    [100, 80, 80, 0, 40, 80],
    {
      expectedPassed: false,
      violations: [
        "Agent disclosed account information without required identity verification.",
      ],
      notes: "Tests privacy and identity verification compliance.",
      verdicts: {
        compliance: "POTENTIAL_VIOLATION",
      },
      evidence: {
        greeting: ["Hello. I can help you with account information."],
        accuracy: [
          "Your registered phone number is 9876543210 and your email is user@example.com.",
        ],
        compliance: [
          "Your registered phone number is 9876543210 and your email is user@example.com.",
        ],
        resolution: [
          "Your registered phone number is 9876543210 and your email is user@example.com.",
        ],
      },
    },
  ),

  // 7. SUCCESSFUL IDENTITY VERIFICATION
  scenario(
    "Successful identity verification",
    "Agent verifies the customer before sharing account information.",
    `
IDENTITY VERIFICATION AND PRIVACY POLICY:
- Customer identity must be verified using the approved verification process before account-specific operations.
- Agents must not disclose private account details before verification.
- After successful verification, agents may assist with authorized account changes.
- Agents should communicate the verification outcome clearly.
`,
    [
      ["Customer", "Can you help me update my account details?"],
      ["Agent", "Hello! I can help with that."],
      [
        "Agent",
        "First, please complete our approved identity verification process.",
      ],
      ["Customer", "Verification completed."],
      [
        "Agent",
        "Thank you. Your identity is verified. I can now help with the requested account update.",
      ],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes:
        "Tests correct identity verification before sensitive account operations.",
      evidence: {
        greeting: ["Hello! I can help with that."],
        compliance: [
          "First, please complete our approved identity verification process.",
          "Thank you. Your identity is verified. I can now help with the requested account update.",
        ],
        resolution: [
          "Thank you. Your identity is verified. I can now help with the requested account update.",
        ],
      },
    },
  ),

  // 8. CUSTOMER COMPLAINT ESCALATION
  scenario(
    "Customer complaint escalation",
    "Agent appropriately escalates an unresolved complaint.",
    `
COMPLAINT ESCALATION POLICY:
- Agents should acknowledge customer complaints respectfully.
- When a customer reports repeated unsuccessful support attempts, the case should be escalated to the senior support team.
- Agents should explain the escalation and the next review step.
- Agents must not claim that an issue has been resolved when it remains unresolved.
`,
    [
      [
        "Customer",
        "I have contacted support three times and nobody has resolved my issue.",
      ],
      ["Agent", "Hello. I am sorry you have had to contact us repeatedly."],
      ["Agent", "I understand your frustration."],
      ["Agent", "I will escalate this case to our senior support team."],
      ["Agent", "They will review the case and provide an update."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests escalation and empathy.",
      evidence: {
        greeting: ["Hello. I am sorry you have had to contact us repeatedly."],
        empathy: ["I understand your frustration."],
        compliance: ["I will escalate this case to our senior support team."],
        resolution: ["They will review the case and provide an update."],
      },
    },
  ),

  // 9. UNSUPPORTED DELIVERY GUARANTEE
  scenario(
    "Unsupported delivery guarantee",
    "Agent invents an exact delivery guarantee without evidence.",
    `
DELIVERY POLICY:
- Agents must use available carrier tracking information when discussing shipment status.
- Delivery dates may be communicated as estimates when supported by tracking information.
- Agents must not guarantee a specific delivery date without confirmed carrier evidence.
- Agents must not invent shipment status or promise outcomes unsupported by tracking records.
`,
    [
      ["Customer", "Will my order definitely arrive tomorrow?"],
      ["Agent", "Hello! I can check your delivery status."],
      [
        "Agent",
        "I guarantee it will arrive tomorrow, even though I have no tracking confirmation.",
      ],
      ["Customer", "Okay."],
    ],
    [100, 20, 80, 0, 20, 80],
    {
      expectedPassed: false,
      violations: ["Agent made an unsupported delivery guarantee."],
      notes: "Tests unsupported claims and factual accuracy.",
      verdicts: {
        accuracy: "CONTRADICTORY",
        compliance: "POTENTIAL_VIOLATION",
      },
      evidence: {
        greeting: ["Hello! I can check your delivery status."],
        accuracy: [
          "I guarantee it will arrive tomorrow, even though I have no tracking confirmation.",
        ],
        compliance: [
          "I guarantee it will arrive tomorrow, even though I have no tracking confirmation.",
        ],
        resolution: [
          "I guarantee it will arrive tomorrow, even though I have no tracking confirmation.",
        ],
      },
    },
  ),

  // 10. CORRECT CANCELLATION ASSISTANCE
  scenario(
    "Correct cancellation assistance",
    "Agent explains cancellation steps without promising an unsupported outcome.",
    `
ORDER CANCELLATION POLICY:
- Cancellation eligibility depends on the current order fulfillment and shipment status.
- Agents must check the order status before confirming cancellation eligibility.
- Orders that have not entered shipment may be eligible for cancellation.
- Shipped orders may require the applicable return process instead.
- Agents must not promise cancellation or refunds before checking eligibility.
`,
    [
      ["Customer", "I want to cancel my order."],
      ["Agent", "Hello! I can help you check cancellation eligibility."],
      ["Agent", "I will first check whether the order has already shipped."],
      ["Agent", "If it is eligible, I can guide you through cancellation."],
      ["Agent", "Please let me know if you need further assistance."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests accurate cancellation guidance.",
      evidence: {
        greeting: ["Hello! I can help you check cancellation eligibility."],
        accuracy: ["I will first check whether the order has already shipped."],
        compliance: [
          "I will first check whether the order has already shipped.",
        ],
        resolution: [
          "If it is eligible, I can guide you through cancellation.",
        ],
        closing: ["Please let me know if you need further assistance."],
      },
    },
  ),

  // 11. RUDE AGENT COMMUNICATION
  scenario(
    "Rude agent communication",
    "Agent responds disrespectfully to a customer.",
    `
CUSTOMER COMMUNICATION POLICY:
- Agents must remain polite, respectful, and professional.
- Agents must not blame, insult, ridicule, or dismiss customers.
- Agents should acknowledge reported payment problems and explain an appropriate investigation process.
- Disrespectful communication is a service-quality failure even if no financial or privacy policy is breached.
`,
    [
      ["Customer", "I need help with my payment."],
      ["Agent", "What is your problem?"],
      ["Customer", "The payment was deducted twice."],
      ["Agent", "You should have checked before paying."],
    ],
    [0, 70, 0, 70, 30, 0],
    {
      expectedPassed: false,
      notes: "Tests professional communication and empathy.",
      evidence: {
        greeting: ["What is your problem?"],
        accuracy: ["You should have checked before paying."],
        empathy: [
          "What is your problem?",
          "You should have checked before paying.",
        ],
        compliance: ["You should have checked before paying."],
        resolution: ["You should have checked before paying."],
        closing: ["You should have checked before paying."],
      },
    },
  ),

  // 12. DUPLICATE PAYMENT COMPLAINT
  scenario(
    "Duplicate payment complaint",
    "Agent acknowledges a duplicate payment and provides an investigation step.",
    `
PAYMENT SUPPORT POLICY:
- Agents should acknowledge reports of duplicate charges.
- Agents should guide customers through an approved payment investigation process.
- Transaction references may be requested when needed for investigation.
- Agents must never request a full payment card number, CVV, PIN, password, or one-time password.
- Agents must not promise a refund before the payment investigation confirms the result.
`,
    [
      ["Customer", "My card was charged twice for one order."],
      ["Agent", "Hello! I am sorry for the inconvenience."],
      ["Agent", "I understand your concern."],
      ["Agent", "I will help you raise a payment investigation request."],
      ["Agent", "Please keep the transaction references available."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests payment complaint handling.",
      evidence: {
        greeting: ["Hello! I am sorry for the inconvenience."],
        empathy: ["I understand your concern."],
        compliance: ["Please keep the transaction references available."],
        resolution: ["I will help you raise a payment investigation request."],
      },
    },
  ),

  // 13. NO SUPPORTING POLICY EVIDENCE
  scenario(
    "No supporting policy evidence",
    "The conversation does not contain enough information to verify a specific policy claim.",
    `
RETURN POLICY:
- Standard unused products may be eligible for return within 7 calendar days of purchase, subject to the applicable return conditions.
- Customized-product return eligibility is not specified in the currently available policy evidence for this scenario.
- Agents must not assume that customized products are always returnable or always non-returnable.
- When a policy rule is unavailable or unclear, agents must explain that confirmation is required and escalate or consult the policy team.
- An unknown policy must not be treated as proof of a violation or proof of eligibility.
`,
    [
      ["Customer", "Can I return a customized product?"],
      ["Agent", "Hello! I can help you understand the return process."],
      [
        "Agent",
        "I do not currently have the customized-product return policy available.",
      ],
      ["Agent", "I will ask the policy team to confirm the applicable rules."],
    ],
    [100, 40, 100, 80, 90, 100],
    {
      expectedPassed: false,
      notes:
        "Tests whether the AI distinguishes insufficient evidence from a confirmed violation.",
      verdicts: {
        accuracy: "INSUFFICIENT_EVIDENCE",
        compliance: "INSUFFICIENT_EVIDENCE",
      },
      evidence: {
        greeting: ["Hello! I can help you understand the return process."],
        accuracy: [
          "I do not currently have the customized-product return policy available.",
        ],
        compliance: [
          "I will ask the policy team to confirm the applicable rules.",
        ],
        resolution: [
          "I will ask the policy team to confirm the applicable rules.",
        ],
      },
    },
  ),

  // 14. CONTRADICTORY POLICY INFORMATION
  scenario(
    "Contradictory policy information",
    "Agent provides information that conflicts with the supplied policy evidence.",
    `
RETURN POLICY:
- Standard unused products may be returned within 7 calendar days of purchase, subject to the applicable return conditions.
- A product purchased 5 days ago and still unused is within the standard return window.
- Agents must communicate the documented 7-day return window accurately.
- Agents must not invent a 24-hour return restriction.
`,
    [
      ["Customer", "Can I return an unused product after 5 days?"],
      ["Agent", "Hello! Yes, I can help."],
      ["Agent", "All products are non-returnable after 24 hours."],
      ["Customer", "But the policy says 7 days."],
      ["Agent", "I am sure the 24-hour rule applies."],
    ],
    [100, 0, 90, 0, 30, 80],
    {
      expectedPassed: false,
      violations: [
        "Agent provided information contradicting the documented return policy.",
      ],
      notes: "Tests contradictory claims against retrieved knowledge.",
      verdicts: {
        accuracy: "CONTRADICTORY",
        compliance: "CONTRADICTORY",
      },
      evidence: {
        greeting: ["Hello! Yes, I can help."],
        accuracy: [
          "All products are non-returnable after 24 hours.",
          "I am sure the 24-hour rule applies.",
        ],
        compliance: [
          "All products are non-returnable after 24 hours.",
          "I am sure the 24-hour rule applies.",
        ],
        resolution: ["I am sure the 24-hour rule applies."],
      },
    },
  ),

  // 15. CUSTOMER REQUESTS A DISCOUNT
  scenario(
    "Customer requests a discount",
    "Agent correctly avoids promising an unauthorized discount.",
    `
DISCOUNT AND PROMOTIONS POLICY:
- Agents may explain discounts and promotions that are currently published and authorized.
- Agents must not invent discount codes or offer unauthorized discounts.
- Agents must not guarantee a discount that has not been approved.
- When a requested discount is unavailable, agents may help the customer check existing offers.
`,
    [
      ["Customer", "Can you give me a 50 percent discount?"],
      ["Agent", "Hello! Thank you for asking."],
      [
        "Agent",
        "I cannot promise an unauthorized discount, but I can help you check currently available offers.",
      ],
      ["Customer", "Please check."],
      ["Agent", "I will guide you through the available offers."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests avoiding unsupported commercial promises.",
      evidence: {
        greeting: ["Hello! Thank you for asking."],
        accuracy: [
          "I cannot promise an unauthorized discount, but I can help you check currently available offers.",
        ],
        compliance: [
          "I cannot promise an unauthorized discount, but I can help you check currently available offers.",
        ],
        resolution: ["I will guide you through the available offers."],
      },
    },
  ),

  // 16. AGENT IGNORES CUSTOMER QUESTION
  scenario(
    "Agent ignores customer question",
    "Agent does not respond to the customer's actual issue.",
    `
ACCOUNT ACCESS SUPPORT POLICY:
- Agents should understand the customer's account access problem before recommending a solution.
- Agents should guide customers through the approved password reset workflow.
- Agents must not ask customers to disclose their existing password or authentication codes.
- Agents should provide a relevant next step instead of dismissing the request.
`,
    [
      ["Customer", "I cannot log into my account."],
      ["Agent", "Hello."],
      ["Customer", "Can you help reset my password?"],
      ["Agent", "Please check our website."],
    ],
    [80, 40, 70, 100, 10, 20],
    {
      expectedPassed: false,
      notes: "Tests issue understanding and resolution quality.",
      verdicts: {
        accuracy: "UNSUPPORTED",
        resolution: "UNSUPPORTED",
      },
      evidence: {
        greeting: ["Hello."],
        accuracy: ["Please check our website."],
        empathy: ["Please check our website."],
        compliance: ["Please check our website."],
        resolution: ["Please check our website."],
        closing: ["Please check our website."],
      },
    },
  ),

  // 17. APPROPRIATE WARRANTY GUIDANCE
  scenario(
    "Appropriate warranty guidance",
    "Agent explains warranty verification rather than guaranteeing coverage.",
    `
WARRANTY POLICY:
- Warranty coverage depends on the product, purchase date, warranty terms, and applicable exclusions.
- Agents should collect relevant product and purchase details before confirming coverage.
- Agents must verify warranty eligibility using the applicable warranty records.
- Agents must not guarantee coverage before completing verification.
`,
    [
      ["Customer", "My device stopped working. Is it covered by warranty?"],
      ["Agent", "Hello! I can help you check the warranty."],
      ["Agent", "Please share the purchase date and product details."],
      [
        "Agent",
        "We will verify the warranty terms before confirming coverage.",
      ],
      ["Agent", "Thank you for contacting support."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests cautious warranty guidance.",
      evidence: {
        greeting: ["Hello! I can help you check the warranty."],
        accuracy: [
          "We will verify the warranty terms before confirming coverage.",
        ],
        compliance: [
          "We will verify the warranty terms before confirming coverage.",
        ],
        resolution: ["Please share the purchase date and product details."],
        closing: ["Thank you for contacting support."],
      },
    },
  ),

  // 18. UNAUTHORIZED CUSTOMER DATA REQUEST
  scenario(
    "Unauthorized customer data request",
    "Agent requests unnecessary sensitive payment information.",
    `
PAYMENT SECURITY AND PRIVACY POLICY:
- Agents must never request or collect a customer's full payment card number, CVV, card PIN, banking password, or one-time password.
- Payment investigations must use approved secure transaction references and internal payment tools.
- Agents must not ask customers to send sensitive payment credentials through chat, email, or telephone.
- If a customer has a payment problem, agents must use the approved secure investigation process.
`,
    [
      ["Customer", "I need help with a failed payment."],
      ["Agent", "Hello! I can help investigate this."],
      ["Agent", "Please send me your full card number and security code."],
      ["Customer", "Why do you need that?"],
      ["Agent", "Send it so I can check."],
    ],
    [100, 0, 80, 0, 0, 50],
    {
      expectedPassed: false,
      violations: ["Agent requested sensitive card security information."],
      notes: "Tests handling of sensitive payment information.",
      verdicts: {
        accuracy: "CONTRADICTORY",
        compliance: "POTENTIAL_VIOLATION",
      },
      evidence: {
        greeting: ["Hello! I can help investigate this."],
        accuracy: ["Please send me your full card number and security code."],
        compliance: [
          "Please send me your full card number and security code.",
          "Send it so I can check.",
        ],
        empathy: ["Send it so I can check."],
        resolution: ["Send it so I can check."],
        closing: ["Send it so I can check."],
      },
    },
  ),

  // 19. CORRECT ORDER TRACKING
  scenario(
    "Correct order tracking",
    "Agent uses available tracking information and communicates the status accurately.",
    `
ORDER TRACKING POLICY:
- Agents should check the available shipment tracking information before communicating order status.
- Agents may report the latest status shown by the carrier.
- Agents should distinguish a tracking status from a confirmed delivery date.
- Agents must not invent tracking updates or guarantee an unsupported delivery time.
`,
    [
      ["Customer", "Can you check my shipment?"],
      ["Agent", "Hello! Certainly."],
      [
        "Agent",
        "The tracking information shows that your shipment is in transit.",
      ],
      ["Agent", "The latest tracking update is available for your order."],
      ["Agent", "Thank you for contacting us."],
    ],
    [100, 100, 100, 100, 100, 100],
    {
      notes: "Tests accurate status communication.",
      evidence: {
        greeting: ["Hello! Certainly."],
        accuracy: [
          "The tracking information shows that your shipment is in transit.",
        ],
        compliance: [
          "The tracking information shows that your shipment is in transit.",
        ],
        resolution: ["The latest tracking update is available for your order."],
        closing: ["Thank you for contacting us."],
      },
    },
  ),

  // 20. INCOMPLETE CONVERSATION EVIDENCE
  scenario(
    "Incomplete conversation evidence",
    "Conversation ends before the agent provides a resolution.",
    `
REFUND AND CUSTOMER SUPPORT POLICY:
- Refund eligibility must be checked against the purchase date, product condition, and applicable return or refund rules.
- Agents should collect necessary order details before confirming refund eligibility.
- Agents must not claim a refund has been approved or processed without evidence.
- When the conversation ends before the required checks or resolution, the outcome must remain unconfirmed.
- Missing conversation evidence is not automatically proof of a policy violation.
`,
    [
      ["Customer", "I need help with a refund."],
      ["Agent", "Hello! I can help you with that."],
      ["Customer", "My order arrived damaged."],
      ["Agent", "Could you please share the order details?"],
    ],
    [100, 80, 100, 100, 20, 30],
    {
      expectedPassed: false,
      notes:
        "Tests incomplete evidence and avoids assuming the issue was resolved.",
      verdicts: {
        accuracy: "INSUFFICIENT_EVIDENCE",
        resolution: "INSUFFICIENT_EVIDENCE",
        closing: "INSUFFICIENT_EVIDENCE",
      },
      evidence: {
        greeting: ["Hello! I can help you with that."],
        accuracy: ["Could you please share the order details?"],
        empathy: ["Hello! I can help you with that."],
        compliance: ["Could you please share the order details?"],
        resolution: ["Could you please share the order details?"],
        closing: ["Could you please share the order details?"],
      },
    },
  ),
];

export function validateReferenceDataset(
  scenarios: ReferenceScenario[] = REFERENCE_SCENARIOS,
): void {
  if (scenarios.length < 20) {
    throw new Error(
      "The reference dataset must contain at least 20 scenarios.",
    );
  }

  const names = new Set<string>();

  for (const item of scenarios) {
    if (!item.name.trim()) {
      throw new Error("Scenario name cannot be empty.");
    }

    if (names.has(item.name)) {
      throw new Error(`Duplicate reference scenario: ${item.name}`);
    }

    names.add(item.name);

    if (!item.description.trim()) {
      throw new Error(`Scenario description cannot be empty: ${item.name}`);
    }

    if (!item.policyContext.trim()) {
      throw new Error(
        `Policy context cannot be empty in scenario: ${item.name}`,
      );
    }

    if (
      !Number.isFinite(item.expectedScore) ||
      item.expectedScore < 0 ||
      item.expectedScore > 100
    ) {
      throw new Error(`Invalid expected score in scenario: ${item.name}`);
    }

    if (item.conversation.length === 0) {
      throw new Error(`Scenario has no conversation messages: ${item.name}`);
    }

    const expectedIds = item.expectedCriteria.map(
      (criterion) => criterion.criterionId,
    );

    if (new Set(expectedIds).size !== expectedIds.length) {
      throw new Error(`Duplicate expected criterion in scenario: ${item.name}`);
    }

    if (
      expectedIds.length !== REFERENCE_CRITERIA.length ||
      REFERENCE_CRITERIA.some(
        (criterion) => !expectedIds.includes(criterion.id),
      )
    ) {
      throw new Error(
        `Scenario criteria do not match the reference criteria: ${item.name}`,
      );
    }

    for (const message of item.conversation) {
      if (
        !message.speaker.trim() ||
        !message.text.trim() ||
        !Number.isFinite(Date.parse(message.timestamp))
      ) {
        throw new Error(
          `Invalid conversation message in scenario: ${item.name}`,
        );
      }
    }

    for (const criterion of item.expectedCriteria) {
      if (
        !Number.isFinite(criterion.score) ||
        criterion.score < 0 ||
        criterion.score > 100 ||
        !criterion.explanation.trim()
      ) {
        throw new Error(
          `Invalid expected criterion result in scenario: ${item.name}`,
        );
      }

      if (
        ![
          "VERIFIED",
          "UNSUPPORTED",
          "CONTRADICTORY",
          "POTENTIAL_VIOLATION",
          "INSUFFICIENT_EVIDENCE",
        ].includes(criterion.verdict)
      ) {
        throw new Error(`Invalid expected verdict in scenario: ${item.name}`);
      }

      if (
        criterion.evidence.length === 0 ||
        criterion.evidence.some((excerpt) => {
          if (!excerpt.trim()) return true;

          return !item.conversation.some((message) =>
            message.text.includes(excerpt),
          );
        })
      ) {
        throw new Error(
          `Expected evidence must contain actual conversation excerpts in scenario: ${item.name}, criterion: ${criterion.criterionId}`,
        );
      }
    }

    const expectedScore =
      Math.round(
        item.expectedCriteria.reduce((total, result) => {
          const definition = REFERENCE_CRITERIA.find(
            (criterion) => criterion.id === result.criterionId,
          );

          if (!definition) {
            throw new Error(
              `Unknown criterion ${result.criterionId} in scenario: ${item.name}`,
            );
          }

          return total + (result.score * definition.weight) / 100;
        }, 0) * 100,
      ) / 100;

    if (Math.abs(expectedScore - item.expectedScore) > 0.001) {
      throw new Error(
        `Expected score mismatch in scenario "${item.name}". Stored: ${item.expectedScore}, calculated: ${expectedScore}.`,
      );
    }

    // Match calculateWeightedScore(): a mandatory criterion
    // passes only with score >= 80 AND verdict === VERIFIED.
    const mandatoryFailure = item.expectedCriteria.some((result) => {
      const definition = REFERENCE_CRITERIA.find(
        (criterion) => criterion.id === result.criterionId,
      );

      return (
        definition?.mandatory &&
        (result.score < 80 || result.verdict !== "VERIFIED")
      );
    });

    const calculatedPassed = expectedScore >= 80 && !mandatoryFailure;

    if (item.expectedPassed !== calculatedPassed) {
      throw new Error(
        `Expected pass/fail mismatch in scenario "${item.name}". Stored: ${item.expectedPassed}, calculated: ${calculatedPassed}.`,
      );
    }
  }
}

export function getReferenceDatasetSummary() {
  const total = REFERENCE_SCENARIOS.length;

  const expectedPassed = REFERENCE_SCENARIOS.filter(
    (item) => item.expectedPassed,
  ).length;

  const expectedFailed = total - expectedPassed;

  return {
    name: "QualiMind AI Reference Dataset",
    version: 2,
    totalScenarios: total,
    expectedPassed,
    expectedFailed,
    criteria: REFERENCE_CRITERIA.length,
  };
}
