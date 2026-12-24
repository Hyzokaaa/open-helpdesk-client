import type { ReactNode } from "react";
import useExtensions from "@modules/app/extensions/useExtensions";

/** The form that creates a workspace, unless an extension says why this person cannot create one now. */
export default function WorkspaceOpeningGate({ children }: { children?: ReactNode }) {
  const { WorkspaceOpeningGate: Gate } = useExtensions();
  return Gate ? <Gate>{children}</Gate> : <>{children}</>;
}
