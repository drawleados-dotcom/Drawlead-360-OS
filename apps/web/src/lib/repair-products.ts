const NAMES: Record<string, string> = {
  'appliance-repair': 'Appliance Repair OS',
  'computer-repair': 'Computer Repair OS',
  'furniture-repair-upholstery': 'Furniture Repair & Upholstery OS',
  'machinery-and-equipment-repair': 'Machinery & Equipment Repair OS',
  other: 'Repair Services OS',
};

export function repairProductName(industryKey: string): string {
  return NAMES[industryKey.split('.').slice(1).join('.')] ?? 'Repair OS';
}
