/** What a broker typed as their website or social page. Only a plain web address becomes a link. */
export function ReferenceLink({ value }: { value: string }) {
  const address = value.trim();
  if (!/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(address)) return <>{address}</>;
  const href = /^https?:\/\//i.test(address) ? address : `https://${address}`;
  return <a href={href} target="_blank" rel="noopener noreferrer nofollow">{address}</a>;
}
