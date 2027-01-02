import { pilotAuth } from "./firebase";
export type Person = {
  id: string;
  name: string;
  age: number;
  city: string;
  gender: string;
  intent: string;
  interests: string;
  hasPhoto: boolean;
  hasVoice: boolean;
  updatedAt: number;
};
export type Me = Person & {
  birth: string;
  preference: string;
  ready: boolean;
  readReceipts: boolean;
};
export type Progress = {
  fraction: number;
  stage: number;
  revealed: boolean;
  eligible: boolean;
  remaining: number;
  messages: number;
  seconds: number;
  bothPremium: boolean;
};
export type Entry = {
  id: string;
  sender: string;
  type: "text" | "audio";
  text: string;
  at: number;
};
export type Match = {
  profile: Person;
  progress: Progress;
  lastMessage: string;
  accepted: boolean;
};
export type ChatData = {
  profile: Person;
  progress: Progress;
  messages: Entry[];
  accepted: boolean;
  typing: boolean;
  lastRead: number | null;
  cursor: string | null;
};
export async function request<T>(
  path: string,
  method = "GET",
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const token = await pilotAuth.currentUser?.getIdToken();
  const binary = data instanceof Blob;
  const response = await fetch("/pilot-api" + path, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(data
        ? { "Content-Type": binary ? data.type : "application/json" }
        : {}),
    },
    body: data ? (binary ? data : JSON.stringify(data)) : undefined,
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: "Connexion interrompue." }));
    throw Object.assign(new Error(error.error || "Erreur du pilote"), {
      status: response.status,
    });
  }
  return response.json() as Promise<T>;
}
export async function secureMedia(path: string, signal: AbortSignal) {
  const token = await pilotAuth.currentUser?.getIdToken();
  const r = await fetch("/pilot-api" + path, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    signal,
  });
  if (!r.ok) throw new Error("Média non autorisé");
  return URL.createObjectURL(await r.blob());
}
export const personPath = (id: string) => "/people/" + encodeURIComponent(id);
