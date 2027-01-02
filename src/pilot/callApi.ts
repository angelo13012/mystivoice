import { personPath, request } from "./api";
export type CallStatus = "ringing" | "connecting" | "active" | "ended";
export type CallState = {
  id: string;
  from: string;
  to: string;
  status: CallStatus;
  createdAt: number;
  acceptedAt: number;
  endedAt: number;
  reason: string;
  creditedSeconds: number;
  offer: RTCSessionDescriptionInit | null;
  answer: RTCSessionDescriptionInit | null;
  offerStored: boolean;
  answerStored: boolean;
};
export type IncomingCall = {
  other: string;
  name: string;
  id: string;
  status: CallStatus;
  from: string;
  to: string;
};
async function timed<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const control = new AbortController();
  const timer = setTimeout(() => control.abort(), 5000);
  try {
    return await request<T>(path, method, body, control.signal);
  } finally {
    clearTimeout(timer);
  }
}
export const callRead = (other: string) =>
  timed<CallState | null>(personPath(other) + "/call");
export const callCommand = (
  other: string,
  action: string,
  body: Record<string, unknown>,
) => timed<CallState>(personPath(other) + "/call/" + action, "POST", body);
export const incomingCall = () =>
  timed<{ call: IncomingCall | null }>("/calls/incoming");
