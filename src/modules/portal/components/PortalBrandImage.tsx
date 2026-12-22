/**
 * The workspace's image above its name in the portal: its logo, or its square icon when it has no
 * logo, or nothing.
 */
export default function PortalBrandImage({ logo, icon }: { logo?: string | null; icon?: string | null }) {
  if (logo) return <img src={logo} alt="" className="mx-auto mb-3 h-12 max-w-[240px] object-contain" />;
  if (icon) return <img src={icon} alt="" className="mx-auto mb-3 h-12 w-12 rounded-lg object-cover" />;
  return null;
}
