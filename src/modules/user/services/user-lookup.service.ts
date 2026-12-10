import { http } from "@modules/app/modules/http/domain/http";

/** A person found by a picker's search. */
export interface UserLookupItem {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  isActive: boolean;
}

/** People whose name or email holds what was typed, the closest first (system administrators only). */
export async function lookupUsers(q: string, limit = 10): Promise<UserLookupItem[]> {
  const res = await http.get<UserLookupItem[]>("/users/lookup", { params: { q, limit } });
  return res.data;
}
