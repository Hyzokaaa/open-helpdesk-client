import type { TranslationKey } from "@modules/app/i18n/translations";

/** Where a refusal of the server shows: next to the field it is about, or for the whole action. */
export type TicketStatusErrorField = "name" | "behaviour" | "color" | "form";

/** The server's reasons, by code, in the reader's language. */
export const TICKET_STATUS_ERRORS: Record<string, { field: TicketStatusErrorField; key: TranslationKey }> = {
  "ticket-status-name-invalid": { field: "name", key: "ticketStatuses.error.nameInvalid" },
  "ticket-status-name-taken": { field: "name", key: "ticketStatuses.error.nameTaken" },
  "ticket-status-behaviour-invalid": { field: "behaviour", key: "ticketStatuses.error.behaviourInvalid" },
  "ticket-status-color-invalid": { field: "color", key: "ticketStatuses.error.colorInvalid" },
  "ticket-status-limit-reached": { field: "form", key: "ticketStatuses.error.limitReached" },
  "ticket-status-default-inactive": { field: "form", key: "ticketStatuses.error.defaultInactive" },
  "ticket-status-default-required": { field: "form", key: "ticketStatuses.cannotDeactivateDefault" },
  "ticket-status-is-default": { field: "form", key: "ticketStatuses.error.isDefault" },
  "ticket-status-last-active": { field: "form", key: "ticketStatuses.cannotDeactivateLast" },
  "ticket-status-system": { field: "form", key: "ticketStatuses.cannotDeleteSystem" },
  "ticket-status-move-required": { field: "form", key: "ticketStatuses.error.moveInvalid" },
  "ticket-status-move-invalid": { field: "form", key: "ticketStatuses.error.moveInvalid" },
  "ticket-status-move-unavailable": { field: "form", key: "ticketStatuses.error.moveUnavailable" },
  "ticket-status-in-use": { field: "form", key: "ticketStatuses.error.inUse" },
  "ticket-status-order-invalid": { field: "form", key: "ticketStatuses.error.orderInvalid" },
};
