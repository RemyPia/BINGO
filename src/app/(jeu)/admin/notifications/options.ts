export const MESSAGE_MAX = 200;
export const AUDIENCES = ["all", "not_submitted", "player"] as const;
export type Audience = (typeof AUDIENCES)[number];
