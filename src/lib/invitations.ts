export function inviteFromLocation(pathname: string) {
  const match = pathname.match(/^\/invite\/([^/]+)\/?$/);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return "";
  }
}
export function inviteFromInput(input: string) {
  const value = input.trim();
  try {
    const url = new URL(value);
    return inviteFromLocation(url.hash.replace(/^#/, "")) || value;
  } catch {
    return value;
  }
}
export function invitationUrl(code: string) {
  return (
    new URL(import.meta.env.BASE_URL, location.origin).toString() +
    "#/invite/" +
    encodeURIComponent(code.replace(/[\s-]/g, ""))
  );
}
