/**
 * Query string the "My account" Matrix card adds to the bot settings it links to: once the bot is
 * connected there, the page offers the way back so the person can connect their own account.
 */
export const MATRIX_SETUP_FROM_ACCOUNT = "from=account";

export const MY_MATRIX_PATH = "/dashboard/settings/notifications";

export function cameFromAccount(search: string): boolean {
  return new URLSearchParams(search).get("from") === "account";
}
