import { C, H1, H2, Lead, P, UL } from "../components/prose";
import type { GuideProps } from "./guide-types";

export default function TicketNumbersGuide({ lang }: GuideProps) {
  if (lang === "es") {
    return (
      <>
        <H1>Referencias de ticket</H1>
        <Lead>
          Cada ticket tiene un <C>id</C> ULID, que se usa en las URLs, y un <C>ticketNumber</C> para las personas. Trata{" "}
          <C>ticketNumber</C> como un texto opaco: sirve para mostrarlo y para buscar, no para interpretarlo.
        </Lead>
        <P>Cada espacio de trabajo elige el formato de sus referencias y su prefijo (por defecto <C>TK</C>):</P>
        <UL>
          <li>
            <strong>Secuencial</strong> (el de siempre): <C>TK-000042</C>, el prefijo y un contador de al menos seis dígitos.
            A partir de 999999 crece (<C>TK-1000000</C>), así que no lo trates como un valor de ancho fijo.
          </li>
          <li>
            <strong>Aleatoria</strong>: <C>TK-7QX4M2K</C>, siete caracteres que no revelan cuántos tickets hay ni su orden.
            El último es un carácter de control que detecta errores al escribirla.
          </li>
          <li>
            Si el espacio de trabajo lo activa, la referencia de la organización del ticket va tras el prefijo
            (<C>TK-ACME-000042</C>, <C>TK-ACME-7QX4M2K</C>). Los tickets sin organización, o cuya organización no tiene
            referencia, mantienen la forma de siempre, así que en un mismo espacio de trabajo conviven las dos.
          </li>
          <li>
            Cada ticket conserva la referencia con la que se creó: un cambio de formato, de prefijo o de la referencia de su
            organización solo afecta a los tickets nuevos. Aun así, el espacio de trabajo puede convertir los existentes, y entonces cambian: no guardes la referencia
            como identificador, guarda el <C>id</C>.
          </li>
          <li>Los endpoints que reciben un ticket por la ruta esperan el <C>id</C>, no la referencia.</li>
        </UL>

        <H2>Buscar por referencia</H2>
        <P>
          El filtro <C>search</C> de <C>GET /api/v1/tickets</C> acepta la referencia de un ticket tal como se muestra, con o
          sin el prefijo actual y sin distinguir mayúsculas, con o sin la organización, también la secuencial (<C>TK-000042</C>,{" "}
          <C>TK-ACME-000042</C>, <C>42</C>). Úsalo para
          pasar de una referencia que te da una persona al <C>id</C> del ticket.
        </P>

        <H2>Organizaciones</H2>
        <P>
          Con el permiso <C>organizations:read</C>, <C>GET /api/v1/organizations?reference=ACME</C> devuelve la organización
          con esa referencia (y <C>GET /api/v1/organizations/{"{id}"}</C>, una por su <C>id</C>). Para listar sus tickets,
          usa <C>GET /api/v1/tickets?organizationReference=ACME</C> o <C>organizationId</C>.
        </P>
      </>
    );
  }

  return (
    <>
      <H1>Ticket references</H1>
      <Lead>
        Every ticket has a ULID <C>id</C>, used in URLs, and a <C>ticketNumber</C> shown to people. Treat{" "}
        <C>ticketNumber</C> as opaque text: it is for showing and searching, not for parsing.
      </Lead>
      <P>Each workspace chooses the format of its references and their prefix (<C>TK</C> by default):</P>
      <UL>
        <li>
          <strong>Sequential</strong> (the default): <C>TK-000042</C>, the prefix and a counter of at least six digits.
          Past 999999 it grows (<C>TK-1000000</C>), so do not parse it as fixed width.
        </li>
        <li>
          <strong>Random</strong>: <C>TK-7QX4M2K</C>, seven characters that reveal neither how many tickets there are nor
          their order. The last one is a check character that catches typing mistakes.
        </li>
        <li>
          When the workspace turns it on, the reference of the ticket's organization goes after the prefix
          (<C>TK-ACME-000042</C>, <C>TK-ACME-7QX4M2K</C>). Tickets without an organization, or whose organization has no
          reference, keep the usual form, so both live side by side in one workspace.
        </li>
        <li>
          Each ticket keeps the reference it was created with: a change of format, prefix or its organization's reference
          only affects new tickets. The
          workspace can still convert the existing ones, and then they change: do not store the reference as an identifier,
          store the <C>id</C>.
        </li>
        <li>Endpoints that take a ticket in the path expect the <C>id</C>, not the reference.</li>
      </UL>

      <H2>Finding a ticket by reference</H2>
      <P>
        The <C>search</C> filter of <C>GET /api/v1/tickets</C> accepts a ticket's reference as shown, with or without the
        current prefix and in any case, with or without the organization, and also the sequential one (<C>TK-000042</C>,{" "}
        <C>TK-ACME-000042</C>, <C>42</C>). Use it to go from a
        reference a person gives you to the ticket's <C>id</C>.
      </P>

      <H2>Organizations</H2>
      <P>
        With the <C>organizations:read</C> scope, <C>GET /api/v1/organizations?reference=ACME</C> returns the organization with
        that reference (and <C>GET /api/v1/organizations/{"{id}"}</C> one by its <C>id</C>). To list its tickets, use{" "}
        <C>GET /api/v1/tickets?organizationReference=ACME</C> or <C>organizationId</C>.
      </P>
    </>
  );
}
