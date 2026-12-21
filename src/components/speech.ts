/** The message box text while dictating: what was typed before the mic started, then what was heard. */
export function withSpeech(typed: string, heard: string[]): string {
  const said = heard.join(" ").replace(/\s+/g, " ").trim();
  if (!said) return typed;
  return [typed.trim(), said].filter(Boolean).join(" ");
}
