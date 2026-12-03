import { http } from "@modules/app/modules/http/domain/http";

/** Where tickets open in the installation, unless a workspace or a person chooses otherwise. */
export async function getSystemTicketOpenMode(): Promise<string> {
  const res = await http.get<{ ticketOpenMode: string }>("/admin/interface");
  return res.data.ticketOpenMode;
}

export async function updateSystemTicketOpenMode(ticketOpenMode: string): Promise<string> {
  const res = await http.patch<{ ticketOpenMode: string }>("/admin/interface", { ticketOpenMode });
  return res.data.ticketOpenMode;
}
