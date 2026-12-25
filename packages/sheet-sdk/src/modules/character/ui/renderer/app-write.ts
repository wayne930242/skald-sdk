let writing = 0;

/**
 * Runs a write the sheet makes by itself, such as an effect keeping a derived value current. The
 * card stores it as any other, but it is no edit of the player's: it is never sent or asked about
 * for its own sake after the card was out of reach. `write` must write synchronously.
 */
export function appWrite(write: () => void): void {
  writing += 1;
  try {
    write();
  } finally {
    writing -= 1;
  }
}

export const isAppWrite = (): boolean => writing > 0;
