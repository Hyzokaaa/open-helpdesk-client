/** Name of someone involved in a ticket, as the API sends it to members who cannot list the workspace members. */
export interface PersonSummary {
  id: string;
  firstName: string;
  lastName: string;
}

/** Someone a response mentions who is still in the workspace, as their card shows them; email only for the team. */
export interface PersonCard {
  userId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  role: string;
  avatarUrl: string | null;
  /** A contact's organization; missing on older servers. */
  organizationName?: string | null;
}
