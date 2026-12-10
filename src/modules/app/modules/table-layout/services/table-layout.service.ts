import { http } from "@modules/app/modules/http/domain/http";
import type { TableLayout } from "../domain/table-layout";

export interface SavedTableLayout extends TableLayout {
  tableKey: string;
}

/** Every table the signed-in person arranged. */
export async function fetchTableLayouts(): Promise<SavedTableLayout[]> {
  const res = await http.get<SavedTableLayout[]>("/users/me/table-layouts");
  return res.data;
}

export async function saveTableLayout(tableKey: string, layout: TableLayout): Promise<void> {
  await http.put(`/users/me/table-layouts/${encodeURIComponent(tableKey)}`, layout);
}

export async function resetTableLayout(tableKey: string): Promise<void> {
  await http.delete(`/users/me/table-layouts/${encodeURIComponent(tableKey)}`);
}
