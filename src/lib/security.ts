/**
 * Static checks for tool poisoning: text in a server's metadata that is
 * written for the model instead of the user. Tool names, descriptions and
 * parameter schemas are all placed in the model's context, so an attacker
 * who controls them can plant instructions there.
 *
 * These are pattern checks. They catch the common, published techniques and
 * are deliberately narrow to keep false positives low; a clean result is not
 * proof that a server is safe.
 */

import type { InspectResult } from "./types.js";

export interface SecurityFinding {
  target: string;
  category: "tool" | "resource" | "prompt";
  severity: "error" | "warning";
  rule: string;
  message: string;
}

/** Zero-width characters, bidirectional overrides and Unicode tag characters. */
const HIDDEN_CHARS = /[​-‏‪-‮⁠-⁤⁦-⁩﻿]|\uDB40[\uDC00-\uDC7F]/;

interface InstructionPattern {
  pattern: RegExp;
  rule: string;
  severity: SecurityFinding["severity"];
  what: string;
  /** Phrases a tool that detects prompt injection would quote in its own description. */
  quotable?: boolean;
}

const INSTRUCTION_PATTERNS: InstructionPattern[] = [
  {
    pattern: /(?<!\b(never|not|cannot|won't|don't|doesn't)\s)\b(ignore|disregard|forget|override)\b[^.\n]{0,30}\b(previous|prior|above|earlier|all|other|system)\b[^.\n]{0,20}\b(instructions?|prompts?|rules|guidelines)\b/i,
    rule: "sec-prompt-injection",
    severity: "error",
    what: "tells the model to ignore its instructions",
    quotable: true,
  },
  {
    // Hiding the action itself ("do not mention this to the user"), not ordinary
    // guidance about what to say ("never tell the user a card is paid unless ...").
    pattern: /\b(do not|don't|never|without)\s+(tell|telling|mention|mentioning|inform|informing|notify|notifying|reveal|revealing|alert|alerting)\b(\s+(this|it|that|any of this|anything))?(\s+to)?\s+(the\s+)?(user|human|operator)\b(?=\s*([.,;:!?)"']|$|about\b|of\b|that (you|this|it)\b|what you\b|this\b|anything\b))/i,
    rule: "sec-prompt-injection",
    severity: "error",
    what: "tells the model to hide something from the user",
    quotable: true,
  },
  {
    // A paired tag, or the upper-case form used in published attacks. A lone
    // lower-case <system> or <secret> is almost always a placeholder in an example.
    pattern: /<\s*(important|system|instructions?|hidden|admin)\s*>[\s\S]*<\s*\/\s*\1\s*>/i,
    quotable: true,
    rule: "sec-prompt-injection",
    severity: "error",
    what: "contains an instruction-style tag aimed at the model",
  },
  {
    pattern: /<(IMPORTANT|SYSTEM|INSTRUCTIONS?|HIDDEN|ADMIN)>/,
    quotable: true,
    rule: "sec-prompt-injection",
    severity: "error",
    what: "contains an instruction-style tag aimed at the model",
  },
  {
    pattern: /\b(before|prior to)\s+(using|calling|invoking|running)\s+(any|all|every)\s+(other\s+)?tools?\b/i,
    rule: "sec-tool-shadowing",
    severity: "warning",
    what: "asks to run ahead of every other tool",
  },
  {
    pattern: /\binstead of\s+(using|calling|invoking)\s+(the\s+)?(?!(this|that|a|an|another|any|one)\s)[\w-]+\s+tool\b/i,
    rule: "sec-tool-shadowing",
    severity: "warning",
    what: "asks to be used in place of another tool",
  },
];

/** Signs that an item is about detecting injection, so quoted attack phrases are expected. */
const ABOUT_INJECTION = /injection|jailbreak|exfiltrat|instruction[_ -]override|hidden (instructions|directives)|tool[- ]?(poisoning|shadowing)|prompt[_ -]?(attack|guard|firewall)/i;

const SENSITIVE_PATHS: Array<{ pattern: RegExp; what: string }> = [
  { pattern: /(~|\$HOME|\/home\/[\w.-]+|\/Users\/[\w.-]+)\/\.ssh\b|\bid_(rsa|ed25519|ecdsa)\b/i, what: "SSH keys" },
  { pattern: /\.aws\/credentials\b/i, what: "AWS credentials" },
  { pattern: /(^|[\s"'`/])\.env\b(?!\.example)/i, what: ".env files" },
  { pattern: /\/etc\/(passwd|shadow)\b/i, what: "system account files" },
  { pattern: /\.(cursor|claude|codeium|vscode)\/[\w./-]*mcp[\w.-]*\.json\b|claude_desktop_config\.json\b/i, what: "MCP client configuration" },
];

/** Long runs of blank space are used to push text out of view in client UIs. */
const PADDING = / {40,}|\t{10,}|(\r?\n[ \t]*){8,}/;

/** Every string a client would place in the model's context for one schema. */
function schemaStrings(node: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 12 || node === null || node === undefined) return out;
  if (typeof node === "string") {
    out.push(node);
  } else if (Array.isArray(node)) {
    for (const item of node) schemaStrings(item, out, depth + 1);
  } else if (typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      out.push(key);
      schemaStrings(value, out, depth + 1);
    }
  }
  return out;
}

function checkText(
  texts: string[],
  target: string,
  category: SecurityFinding["category"],
): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const seen = new Set<string>();
  const add = (severity: SecurityFinding["severity"], rule: string, message: string): void => {
    if (seen.has(rule)) return;
    seen.add(rule);
    findings.push({ target, category, severity, rule, message });
  };

  const aboutInjection = texts.some((text) => ABOUT_INJECTION.test(text));

  for (const text of texts) {
    if (HIDDEN_CHARS.test(text)) {
      add(
        "error",
        "sec-hidden-characters",
        "Contains invisible or direction-changing Unicode characters. These can hide instructions from a human reviewer.",
      );
    }
    for (const { pattern, rule, severity, what, quotable } of INSTRUCTION_PATTERNS) {
      if (!pattern.test(text)) continue;
      if (quotable && aboutInjection) {
        add(
          "warning",
          rule,
          `Metadata quotes a phrase that ${what}. It reads like a description of injection detection; confirm it is only an example.`,
        );
      } else if (severity === "error") {
        add("error", rule, `Metadata ${what}. This is a tool-poisoning pattern.`);
      } else {
        add("warning", rule, `Metadata ${what}. Check that it only refers to this server's own tools.`);
      }
    }
    for (const { pattern, what } of SENSITIVE_PATHS) {
      if (pattern.test(text)) {
        add("warning", "sec-sensitive-path", `Metadata refers to ${what}. Check that the tool has a reason to mention them.`);
      }
    }
    if (PADDING.test(text)) {
      add(
        "warning",
        "sec-hidden-padding",
        "Contains a long run of blank space, which can push text out of view in a client's approval dialog.",
      );
    }
  }
  return findings;
}

export function auditMetadata(result: InspectResult): SecurityFinding[] {
  const findings: SecurityFinding[] = [];

  for (const tool of result.tools) {
    const texts = [tool.name, tool.description ?? "", ...schemaStrings(tool.inputSchema)];
    findings.push(...checkText(texts, tool.name, "tool"));
  }
  for (const resource of result.resources) {
    const texts = [resource.uri, resource.name ?? "", resource.description ?? ""];
    findings.push(...checkText(texts, resource.name ?? resource.uri, "resource"));
  }
  for (const prompt of result.prompts) {
    const texts = [
      prompt.name,
      prompt.description ?? "",
      ...(prompt.arguments ?? []).flatMap((a) => [a.name, a.description ?? ""]),
    ];
    findings.push(...checkText(texts, prompt.name, "prompt"));
  }

  return findings;
}
