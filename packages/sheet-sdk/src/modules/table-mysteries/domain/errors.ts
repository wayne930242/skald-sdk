export type MysteryError =
  "forbidden" | "not_found" | "conflict" | "invalid" | "limit" | "unknown";
export function mysteryError(message: string): MysteryError {
  switch (message) {
    case "table_mysteries:forbidden":
      return "forbidden";
    case "table_mysteries:not_found":
      return "not_found";
    case "table_mysteries:conflict":
      return "conflict";
    case "table_mysteries:invalid":
      return "invalid";
    case "table_mysteries:limit":
      return "limit";
    default:
      return "unknown";
  }
}
