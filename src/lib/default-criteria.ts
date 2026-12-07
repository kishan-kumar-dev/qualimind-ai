import type { CriterionDefinition } from "@/lib/scoring";

export const DEFAULT_CRITERIA: CriterionDefinition[] = [
  {
    id: "empathy",
    name: "Empathy",
    description:
      "Did the agent acknowledge the customer's feelings, demonstrate understanding, and respond with appropriate care?",
    weight: 20,
    mandatory: false,
  },
  {
    id: "accuracy",
    name: "Accuracy",
    description:
      "Was the information provided by the agent factually correct and supported by the conversation or approved knowledge base?",
    weight: 25,
    mandatory: false,
  },
  {
    id: "resolution",
    name: "Issue Resolution",
    description:
      "Did the agent resolve the customer's issue or provide a clear, appropriate next step?",
    weight: 20,
    mandatory: false,
  },
  {
    id: "communication",
    name: "Communication",
    description:
      "Was the agent's communication clear, professional, respectful, and easy to understand?",
    weight: 15,
    mandatory: false,
  },
  {
    id: "policy_compliance",
    name: "Policy Compliance",
    description:
      "Did the agent follow all applicable documented organizational policies, including refund, cancellation, privacy, and escalation requirements when relevant?",
    weight: 20,
    mandatory: true,
  },
];
