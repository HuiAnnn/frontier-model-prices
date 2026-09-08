import { ArrowUpRight } from 'lucide-react';
import { catalog, channels, modelById } from '@/lib/catalog';
import type { Offer } from '@/lib/catalog';
import { channelDestination } from '@/lib/comparison';

export function ChannelLink({ offer }: { offer: Offer }) {
  const destination = channelDestination(offer, catalog.sources);
  if (!destination) return null;
  const label = `${modelById.get(offer.modelId)?.name ?? offer.modelId} · ${channels[offer.channel]} · ${destination.label}（新标签页）`;
  return (
    <a
      className="channel-direct-link"
      href={destination.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
    >
      <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  );
}
