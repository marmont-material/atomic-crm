// Labels for warmth, email trust and contact status.
export const WARMTH_LABELS: Record<string, string> = {
  close: "Close",
  warm: "Warm",
  blind: "Blind",
};

export const TRUST_LABELS: Record<string, string> = {
  confirmed: "Confirmed email",
  unconfirmed: "Unconfirmed email",
  guessed: "Guessed email",
  none: "No email",
};

export const STATUS_LABELS: Record<string, string> = {
  active: "Active",
  left: "Left",
  bounced: "Bounced",
  held_freemail: "Personal email (held)",
  do_not_email: "Do not email",
};
