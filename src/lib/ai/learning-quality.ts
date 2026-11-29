export function sanitizeLearningExample(value: string): string {
  return value
    // Redact credential patterns before numeric patterns so keys cannot be misclassified as phone numbers.
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|Bearer\s+\S+)\b/gi, "[secret redacted]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email redacted]")
    .replace(/https?:\/\/\S+/gi, "[link redacted]")
    .replace(/\b(?:Mr|Mrs|Ms|Miss|Dr)\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g, "[name redacted]")
    .replace(/\b(hi|hello|dear|good morning|good afternoon|good evening)[,:\s]+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/gi, "$1 [name redacted]")
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, "[phone redacted]")
    .replace(/\b(?:\d[ -]*?){13,19}\b/g, "[number redacted]")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function isHighQualityLearningExample(value: string): boolean {
  const words = value.split(/\s+/).filter(Boolean);
  if (value.length < 70 || words.length < 12 || value.length > 5000) return false;
  if (/(.)\1{7,}/.test(value) || (value.match(/[A-Z]/g)?.length || 0) > value.length * 0.7) return false;
  const abusive = /\b(fuck|fucking|shit|bitch|bastard|idiot|stupid|moron|asshole)\b/i;
  if (abusive.test(value)) return false;
  if (/\b(password|one[- ]time code|otp|secret key|api key|card number|cvv)\b/i.test(value)) return false;
  return true;
}
