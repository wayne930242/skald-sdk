export const COC_PLAY_PATHS = {
  hpCurrent: "hp.current",
  mpCurrent: "mp.current",
  sanCurrent: "san.current",
  luckCurrent: "luck.current",
  skills: "skills",
  pinnedSkills: "ui.pinned.skills",
  sanLoss: "ui.coc.sanLoss",
  mythosShocks: "ui.coc.mythosShocks",
  indefinite: "ui.coc.indefinite",
  /** A dying investigator First Aid stabilized: CON every hour, not every round. */
  stabilized: "ui.coc.stabilized",
  setupPending: "ui.setupPending",
  /** SIZ changes by training only once. */
  sizTrained: "ui.coc.sizTrained",
} as const;
