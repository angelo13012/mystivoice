import type { DemoMatch } from "./voiceDemoData";
export type State = {
  premium: boolean;
  annual: boolean;
  index: number;
  matches: DemoMatch[];
  passed: string[];
  likes: string[];
  blocked: string[];
  reports: string[];
  comeback: number;
  calls: number;
  voiceHearts: number;
  name: string;
  birth: string;
  city: string;
  intent: string;
  interests: string;
  invisible: boolean;
  readReceipts: boolean;
  notifications: boolean;
  acceptHearts: boolean;
  boost: boolean;
  tonight: boolean;
  day: string;
  profileComplete: boolean;
  profileFields: Record<string, string>;
  profilePhoto: string;
  profileVoice: string;
  voiceSeconds: number;
  radius: number;
  genderFilter: string;
  heartWeek: string;
  receivedHeart: boolean;
  handledHeart: boolean;
  voicePrompts: Record<string, string>;
};
export const KEY = "meetvoice-demo-v5";
export const day = () => new Date().toLocaleDateString("fr-FR");
export const week = () => {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toLocaleDateString("fr-FR");
};
export const fresh = (): State => ({
  premium: false,
  annual: false,
  index: 0,
  matches: [],
  passed: [],
  likes: [],
  blocked: [],
  reports: [],
  comeback: 0,
  calls: 0,
  voiceHearts: 0,
  name: "Bobby",
  birth: "",
  city: "Marseille",
  intent: "Relation sérieuse",
  interests: "Voyages, musique",
  invisible: false,
  readReceipts: true,
  notifications: true,
  acceptHearts: true,
  boost: false,
  tonight: false,
  day: day(),
  profileComplete: false,
  profileFields: {},
  profilePhoto: "",
  profileVoice: "",
  voiceSeconds: 0,
  radius: 50,
  genderFilter: "Tous",
  heartWeek: week(),
  receivedHeart: false,
  handledHeart: false,
  voicePrompts: {},
});
export function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? ({ ...fresh(), ...JSON.parse(raw) } as State) : fresh();
    const w =
      s.heartWeek === week()
        ? s
        : { ...s, heartWeek: week(), voiceHearts: 0, boost: false };
    return w.day === day()
      ? w
      : { ...w, day: day(), index: 0, comeback: 0, calls: 0 };
  } catch {
    return fresh();
  }
}
