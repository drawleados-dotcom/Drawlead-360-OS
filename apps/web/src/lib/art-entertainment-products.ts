const NAMES: Record<string, string> = {
  artist: 'Artist OS',
  'disc-jockey-dj': 'Disc Jockey (DJ) OS',
  entertainer: 'Entertainer OS',
  musicians: 'Musicians OS',
  other: 'Art & Entertainment OS',
};

export function artEntertainmentProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Art & Entertainment OS';
}
