import { lineEndings, type Binding, type LineEnding } from "./projects";

export const speechLanguages = {
  "en-US": { label: "English (US)", sample: "status" },
  "fr-FR": { label: "Français (France)", sample: "état" },
  "ar-MA": { label: "العربية (المغرب)", sample: "الحالة" },
  "ar-SA": { label: "العربية (السعودية)", sample: "الحالة" },
};

export type SpeechLocale = keyof typeof speechLanguages;
export const offlineSpeechModels = [
  { id: "whisper-tiny", title: "Whisper Tiny", language: "multilingual", sizeBytes: 77691713, detail: "English, French and Arabic · lighter Whisper model" },
  { id: "whisper-base", title: "Whisper Base", language: "multilingual", sizeBytes: 147951465, detail: "English, French and Arabic · uses more memory and time" },
  { id: "vosk-en", title: "Vosk English", language: "en", sizeBytes: 41205931, detail: "English only · compact offline recognition" },
  { id: "vosk-fr", title: "Vosk French", language: "fr", sizeBytes: 42233323, detail: "French only · compact offline recognition" },
] as const;
export type OfflineSpeechModelId = typeof offlineSpeechModels[number]["id"];
export type SpeechProvider = "system" | "offline" | OfflineSpeechModelId;
export type OfflineSpeechModel = {
  id: OfflineSpeechModelId;
  title: string;
  engine: "whisper" | "vosk";
  language: string;
  sizeBytes: number;
  status: "not-installed" | "downloading" | "installing" | "installed" | "error";
  downloadedBytes: number;
  supported: boolean;
  inUse: boolean;
  error?: string;
};
export function isSpeechProvider(value: string | null): value is SpeechProvider {
  return value === "system" || value === "offline" || offlineSpeechModels.some(model => model.id === value);
}
export type VoiceModelStatus = "installed" | "pending" | "downloadable" | "unsupported" | "unavailable" | "unknown" | "settings" | "requested";

const aliasKey = (text: string) => text.trim().normalize("NFD")
  .replace(/\p{M}/gu, "").toLowerCase().replace(/[.!?؟]+$/, "").replace(/\s+/g, " ").trim();

export function previewVoiceCommand(transcript: string, bindings: readonly Binding[], ending: LineEnding) {
  const text = transcript.trim();
  if (!text || text.length > 512 || /[\r\n\0]/.test(text)) return undefined;
  const key = aliasKey(text);
  const matches = [...new Set(bindings.filter(({ label, command }) => key && command && aliasKey(label) === key)
    .map(({ command }) => command))];
  if (matches.length > 1) return { kind: "ambiguous" as const };
  const command = matches[0] ?? text;
  const payload = command + lineEndings[ending];
  return {
    kind: "packet" as const,
    command,
    mapped: matches.length === 1,
    literal: JSON.stringify(payload),
    bytes: new TextEncoder().encode(payload).length,
  };
}
