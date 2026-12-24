import { http } from "@modules/app/modules/http/domain/http";

export type MatrixAccountStatus = "pending" | "verified";

export interface MatrixAccountDto {
  matrixUserId: string;
  /** pending: the code was sent; verified: notices go there. */
  status: MatrixAccountStatus;
  codeExpiresAt: string | null;
  /** A new ID being verified; until then the notices go on reaching matrixUserId. */
  pendingMatrixUserId: string | null;
}

/** A bot that may write to the user, in its own chat. */
export interface MatrixChatDto {
  botId: string;
  botUserId: string;
  /** The user's workspaces it writes for, where they are an agent or a customer. */
  workspaces: string[];
  /** The user left or rejected this bot's chat: its notices wait until they reconnect it. */
  paused: boolean;
  /**
   * Where the user stands in this chat, as Matrix says now (null before the account is verified, absent
   * from older servers): joined rings; invited does not ring until the invitation is accepted; left is
   * paused; not-opened means its next notice invites them; unknown, Matrix could not be asked.
   */
  state?: MatrixChatState | null;
}

export type MatrixChatState = "joined" | "invited" | "left" | "not-opened" | "unknown";

/** Where a team member with no bot to write to them could get one. */
export interface MatrixSetupDto {
  /** Their workspaces where they may connect a bot themselves. */
  workspaces: { slug: string; name: string }[];
  /** A system admin may connect the installation's bot. */
  installation: boolean;
}

export interface MyMatrixDto {
  /**
   * Whether the user may connect an account, or another one. False with a verified account once they
   * are a customer everywhere: it goes on, but cannot be changed for another.
   */
  available: boolean;
  /** The bot that sends the code, whose invitation the user is to accept first. */
  botUserId: string | null;
  identity: MatrixAccountDto | null;
  chats: MatrixChatDto[];
  /** With no bot for the user: what is missing. Null when there is one, for a customer, and from older servers. */
  setup?: MatrixSetupDto | null;
  /** For a system admin: whether the installation has its own bot. False for anyone else, and from older servers. */
  installationBot?: boolean;
  /** Their team workspaces no bot writes for: those tickets never reach them on Matrix. Absent from older servers. */
  withoutBot?: { slug: string; name: string; canSetUp: boolean }[];
}

export async function getMyMatrix(): Promise<MyMatrixDto> {
  return (await http.get<MyMatrixDto>("/matrix/me")).data;
}

/** The bot opens a direct chat with that account and sends a six-digit code there. */
export async function sendMatrixCode(matrixUserId: string): Promise<MatrixAccountDto> {
  return (await http.post<MatrixAccountDto>("/matrix/me", { matrixUserId })).data;
}

export async function verifyMatrixCode(code: string): Promise<MatrixAccountDto> {
  return (await http.post<MatrixAccountDto>("/matrix/me/verify", { code })).data;
}

/** After the user left one bot's chat: that bot invites them to a new one. */
export async function reconnectMatrixChat(botId: string): Promise<void> {
  await http.post(`/matrix/me/chats/${encodeURIComponent(botId)}/reconnect`);
}

export type MatrixChatTestResult =
  | { success: true }
  /** paused: the user left the chat; bot-gone: the bot must be connected again; matrix-error: what Matrix answered. */
  | { success: false; reason: "paused" | "bot-gone" | "matrix-error"; error: string | null };

/** A test notice in the user's chat with one bot, sent as real notices are. */
export async function testMatrixChat(botId: string): Promise<MatrixChatTestResult> {
  return (await http.post<MatrixChatTestResult>(`/matrix/me/chats/${encodeURIComponent(botId)}/test`)).data;
}

/** Gives up the new ID being verified; the verified one goes on. */
export async function cancelMatrixChange(): Promise<MatrixAccountDto | null> {
  return (await http.delete<MatrixAccountDto | null>("/matrix/me/pending")).data || null;
}

export async function disconnectMatrix(): Promise<void> {
  await http.delete("/matrix/me");
}
